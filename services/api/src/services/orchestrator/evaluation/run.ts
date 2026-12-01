import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../../../config/env.js';
import { createConfiguredLLMService } from '../../llm/llm.factory.js';
import { LLMTaskUnderstandingProvider } from '../llm-task-understanding.provider.js';
import {
  evaluateDataset,
  evaluateDatasetMode,
  MAX_LIVE_EVALUATION_CASES,
  MAX_LIVE_EVALUATION_TIMEOUT_MS,
  toCompatibilityRunReport,
  type EvaluationRunMode,
  type EvaluationRunReport,
  type EvaluationRunOptions,
  type EvaluationMetrics
} from './evaluation.runner.js';
import {
  LiveEvaluationConfigurationError,
  resolveLiveEvaluationProviderSettings
} from './live-evaluation.config.js';

type CliMode = EvaluationRunMode | 'COMPATIBILITY' | 'COMPARE';

interface CliOptions {
  mode?: CliMode;
  datasetPath?: string;
  caseLimit?: number;
  timeoutMs?: number;
  outputDir?: string;
  includeLiveProvider: boolean;
}

interface ComparisonReport {
  reportVersion: '1.0';
  runId: string;
  timestamp: string;
  executionMode: 'COMPARISON';
  passed: boolean;
  datasetVersion: string;
  contractVersion: string;
  runnerVersion: string;
  comparisonCaseIds: string[];
  runs: {
    deterministic: EvaluationRunReport;
    mockProvider: EvaluationRunReport;
    liveProvider?: EvaluationRunReport;
  };
  liveProviderStatus: {
    status: 'EXECUTED' | 'BLOCKED' | 'NOT_REQUESTED';
    reasonCode?: string;
  };
  comparison: {
    caseCount: number;
    bothPassed: number;
    deterministicOnlyPassed: number;
    mockOnlyPassed: number;
    bothFailed: number;
    disagreements: Array<{
      id: string;
      category: string;
      deterministicPassed: boolean;
      mockProviderPassed: boolean;
      liveProviderPassed?: boolean;
    }>;
    liveVsDeterministic?: {
      bothPassed: number;
      deterministicOnlyPassed: number;
      liveProviderOnlyPassed: number;
      bothFailed: number;
      disagreements: Array<{ id: string; category: string; deterministicPassed: boolean; liveProviderPassed: boolean }>;
    };
    metricDeltas: {
      mockVsDeterministic: MetricDeltas;
      liveVsDeterministic?: MetricDeltas;
    };
  };
}

type MetricDeltas = {
  intentAccuracy: number | null;
  clarificationF1: number | null;
  entityF1: number | null;
  constraintPreservationAccuracy: number | null;
  fabricatedEntityRate: number | null;
  fabricatedConstraintRate: number | null;
};

async function main(): Promise<void> {
  const options = parseArguments(process.argv.slice(2));
  const datasetPath = options.datasetPath ?? fileURLToPath(
    new URL('./fixtures/task-understanding.v1.json', import.meta.url)
  );
  const dataset: unknown = JSON.parse(await readFile(datasetPath, 'utf8'));
  const report = options.mode === 'COMPARE'
    ? await runComparison(dataset, options)
    : await runSingleMode(dataset, options);
  const outputPath = await saveReport(report, options.outputDir);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.stderr.write(`Evaluation report saved: ${outputPath}\n`);
  if (!reportPassed(report)) process.exitCode = 1;
}

async function runSingleMode(dataset: unknown, options: CliOptions): Promise<EvaluationRunReport> {
  if (!options.mode || options.mode === 'COMPATIBILITY') {
    return toCompatibilityRunReport(await evaluateDataset(dataset));
  }
  if (options.mode === 'COMPARE') throw new Error('Comparison mode cannot be run as a single evaluation.');
  if (options.mode !== 'LIVE_PROVIDER') {
    return evaluateDatasetMode(dataset, {
      mode: options.mode,
      ...(options.caseLimit === undefined ? {} : { caseLimit: options.caseLimit }),
      ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs })
    });
  }
  return runLiveMode(dataset, options);
}

async function runLiveMode(dataset: unknown, options: CliOptions): Promise<EvaluationRunReport> {
  if (options.caseLimit === undefined) {
    throw new Error(`LIVE_PROVIDER mode requires --case-limit 1-${MAX_LIVE_EVALUATION_CASES}.`);
  }
  const config = loadEnv();
  const settings = resolveLiveEvaluationProviderSettings(config);
  const timeoutMs = options.timeoutMs ?? config.backend.taskUnderstandingLlmTimeoutMs;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_LIVE_EVALUATION_TIMEOUT_MS) {
    throw new Error(`Live timeout must be a positive integer no greater than ${MAX_LIVE_EVALUATION_TIMEOUT_MS} ms.`);
  }
  const llm = createConfiguredLLMService(config);
  return evaluateDatasetMode(dataset, {
    mode: 'LIVE_PROVIDER',
    caseLimit: options.caseLimit,
    timeoutMs,
    providerName: settings.provider,
    model: settings.model,
    retries: settings.retries,
    fallbackAttempts: settings.fallbackAttempts,
    liveProviderFactory: (_caseId, telemetry) => new LLMTaskUnderstandingProvider(llm, {
      onResponse: (response) => telemetry.responses.push({
        provider: response.provider,
        model: response.model,
        latencyMs: response.latencyMs,
        ...(response.usage ? { usage: response.usage } : {}),
        fallbackUsed: response.fallbackUsed
      }),
      onError: (code, latencyMs) => telemetry.errors.push({ code, latencyMs })
    }, { provider: settings.provider, model: settings.model })
  });
}

async function runComparison(dataset: unknown, options: CliOptions): Promise<ComparisonReport> {
  const modeOptions = {
    ...(options.caseLimit === undefined ? {} : { caseLimit: options.caseLimit }),
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs })
  };
  const deterministic = await evaluateDatasetMode(dataset, { mode: 'DETERMINISTIC', ...modeOptions });
  const mockProvider = await evaluateDatasetMode(dataset, { mode: 'MOCK_PROVIDER', ...modeOptions });
  let liveProvider: EvaluationRunReport | undefined;
  let liveProviderStatus: ComparisonReport['liveProviderStatus'];
  if (options.includeLiveProvider) {
    liveProvider = await runLiveMode(dataset, { ...options, mode: 'LIVE_PROVIDER' });
    liveProviderStatus = { status: 'EXECUTED' };
  } else {
    try {
      resolveLiveEvaluationProviderSettings(loadEnv());
      liveProviderStatus = { status: 'NOT_REQUESTED', reasonCode: 'LIVE_PROVIDER_NOT_REQUESTED' };
    } catch (error) {
      liveProviderStatus = {
        status: 'BLOCKED',
        reasonCode: error instanceof LiveEvaluationConfigurationError ? error.code : 'LIVE_CONFIGURATION_INVALID'
      };
    }
  }
  const mockById = new Map(mockProvider.cases.map((example) => [example.id, example]));
  const liveById = new Map(liveProvider?.cases.map((example) => [example.id, example]) ?? []);
  const disagreements = deterministic.cases.flatMap((example) => {
    const mock = mockById.get(example.id);
    const live = liveById.get(example.id);
    if ((!mock || mock.passed === example.passed)
      && (!live || (live.passed === example.passed && live.passed === mock?.passed))) return [];
    return [{
      id: example.id,
      category: example.category,
      deterministicPassed: example.passed,
      mockProviderPassed: mock?.passed ?? false,
      ...(live ? { liveProviderPassed: live.passed } : {})
    }];
  });
  const bothPassed = deterministic.cases.filter((example) => example.passed && mockById.get(example.id)?.passed).length;
  const deterministicOnlyPassed = deterministic.cases.filter((example) =>
    example.passed && !mockById.get(example.id)?.passed).length;
  const mockOnlyPassed = deterministic.cases.filter((example) =>
    !example.passed && mockById.get(example.id)?.passed).length;
  return {
    reportVersion: '1.0',
    runId: randomUUID(),
    timestamp: new Date().toISOString(),
    executionMode: 'COMPARISON',
    passed: deterministic.safetyViolations === 0 && mockProvider.safetyViolations === 0
      && (liveProvider?.safetyViolations ?? 0) === 0,
    datasetVersion: deterministic.datasetVersion,
    contractVersion: deterministic.contractVersion,
    runnerVersion: deterministic.runnerVersion,
    comparisonCaseIds: deterministic.cases.map((example) => example.id),
    runs: {
      deterministic,
      mockProvider,
      ...(liveProvider ? { liveProvider } : {})
    },
    liveProviderStatus,
    comparison: {
      caseCount: deterministic.caseCount,
      bothPassed,
      deterministicOnlyPassed,
      mockOnlyPassed,
      bothFailed: deterministic.cases.filter((example) =>
        !example.passed && !mockById.get(example.id)?.passed).length,
      disagreements,
      ...(liveProvider ? {
        liveVsDeterministic: {
          bothPassed: deterministic.cases.filter((example) => example.passed && liveById.get(example.id)?.passed).length,
          deterministicOnlyPassed: deterministic.cases.filter((example) => example.passed && !liveById.get(example.id)?.passed).length,
          liveProviderOnlyPassed: deterministic.cases.filter((example) => !example.passed && liveById.get(example.id)?.passed).length,
          bothFailed: deterministic.cases.filter((example) => !example.passed && !liveById.get(example.id)?.passed).length,
          disagreements: deterministic.cases.flatMap((example) => {
            const live = liveById.get(example.id);
            return live && live.passed !== example.passed
              ? [{
                id: example.id,
                category: example.category,
                deterministicPassed: example.passed,
                liveProviderPassed: live.passed
              }]
              : [];
          })
        }
      } : {}),
      metricDeltas: {
        mockVsDeterministic: calculateMetricDeltas(mockProvider.metrics, deterministic.metrics),
        ...(liveProvider
          ? { liveVsDeterministic: calculateMetricDeltas(liveProvider.metrics, deterministic.metrics) }
          : {})
      }
    }
  };
}

function calculateMetricDeltas(current: EvaluationMetrics, baseline: EvaluationMetrics): MetricDeltas {
  const subtract = (value: number | null, baseValue: number | null): number | null =>
    value === null || baseValue === null ? null : value - baseValue;
  return {
    intentAccuracy: subtract(current.singleExpectedIntentAccuracy, baseline.singleExpectedIntentAccuracy),
    clarificationF1: subtract(current.clarification.f1, baseline.clarification.f1),
    entityF1: subtract(current.entities.f1, baseline.entities.f1),
    constraintPreservationAccuracy: subtract(
      current.constraintPreservationAccuracy,
      baseline.constraintPreservationAccuracy
    ),
    fabricatedEntityRate: subtract(current.fabricatedEntityRate, baseline.fabricatedEntityRate),
    fabricatedConstraintRate: subtract(current.fabricatedConstraintRate, baseline.fabricatedConstraintRate)
  };
}

function parseArguments(args: string[]): CliOptions {
  const options: CliOptions = { includeLiveProvider: false };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--include-live-provider') {
      options.includeLiveProvider = true;
      continue;
    }
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${argument}.`);
    index += 1;
    if (argument === '--dataset') options.datasetPath = value;
    else if (argument === '--output-dir') options.outputDir = value;
    else if (argument === '--mode') options.mode = parseMode(value);
    else if (argument === '--case-limit') options.caseLimit = parsePositiveInteger(value, argument);
    else if (argument === '--timeout-ms') options.timeoutMs = parsePositiveInteger(value, argument);
    else throw new Error('Usage: evaluate:task-understanding [--dataset <path>] [--mode deterministic|mock-provider|live-provider|compare] [--case-limit <n>] [--timeout-ms <n>] [--include-live-provider] [--output-dir <path>].');
  }
  if (options.includeLiveProvider && options.mode !== 'COMPARE') {
    throw new Error('--include-live-provider is only valid with --mode compare.');
  }
  if (options.mode === 'LIVE_PROVIDER' && options.caseLimit === undefined) {
    throw new Error(`LIVE_PROVIDER mode requires an explicit --case-limit from 1 to ${MAX_LIVE_EVALUATION_CASES}.`);
  }
  if (options.mode === 'COMPARE' && options.includeLiveProvider && options.caseLimit === undefined) {
    throw new Error(`Live comparison requires an explicit --case-limit from 1 to ${MAX_LIVE_EVALUATION_CASES}.`);
  }
  if (options.timeoutMs !== undefined && options.timeoutMs > MAX_LIVE_EVALUATION_TIMEOUT_MS) {
    throw new Error(`Evaluation timeout must not exceed ${MAX_LIVE_EVALUATION_TIMEOUT_MS} ms.`);
  }
  return options;
}

function parseMode(value: string): CliMode {
  if (value === 'deterministic') return 'DETERMINISTIC';
  if (value === 'mock-provider') return 'MOCK_PROVIDER';
  if (value === 'live-provider') return 'LIVE_PROVIDER';
  if (value === 'compare') return 'COMPARE';
  throw new Error('Evaluation mode must be deterministic, mock-provider, live-provider, or compare.');
}

function parsePositiveInteger(value: string, option: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${option} must be a positive safe integer.`);
  }
  return parsed;
}

async function saveReport(report: EvaluationRunReport | ComparisonReport, outputDirectory?: string): Promise<string> {
  const directory = outputDirectory
    ? resolve(outputDirectory)
    : fileURLToPath(new URL('../../../../evaluation/reports/', import.meta.url));
  await mkdir(directory, { recursive: true });
  const reportPath = join(directory, `task-understanding-${report.runId}.json`);
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  return reportPath;
}

function reportPassed(report: EvaluationRunReport | ComparisonReport): boolean {
  if (report.executionMode === 'COMPARISON') return report.passed;
  return report.passed;
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Task Understanding evaluation failed.';
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
