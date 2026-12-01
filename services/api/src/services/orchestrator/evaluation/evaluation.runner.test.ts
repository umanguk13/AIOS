import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TASK_INTENT_CATEGORIES } from '@aios/shared-types';
import test from 'node:test';
import {
  evaluateDataset,
  evaluateDatasetMode,
  parseEvaluationDataset,
  toCompatibilityRunReport
} from './evaluation.runner.js';

const datasetPath = fileURLToPath(new URL('./fixtures/task-understanding.v1.json', import.meta.url));

async function loadDataset(): Promise<unknown> {
  return JSON.parse(await readFile(datasetPath, 'utf8')) as unknown;
}

test('versioned dataset validates and includes every supported intent family', async () => {
  const dataset = parseEvaluationDataset(await loadDataset());
  assert.equal(dataset.datasetVersion, '1.1');
  assert.equal(dataset.contractVersion, '1.0');
  assert.equal(dataset.runnerVersion, '1.1');
  for (const category of TASK_INTENT_CATEGORIES) {
    assert.ok(dataset.cases.some((example) => example.expected.intents.includes(category)), category);
  }
});

test('runner remains compatible with the original dataset and execution assignments', async () => {
  const raw = await loadDataset() as Record<string, unknown>;
  const legacy = structuredClone(raw);
  legacy.datasetVersion = '1.0';
  legacy.runnerVersion = '1.0';
  for (const example of legacy.cases as Array<Record<string, unknown>>) {
    example.datasetVersion = '1.0';
    delete example.comparisonFixtureId;
  }
  const parsed = parseEvaluationDataset(legacy);
  assert.equal(parsed.datasetVersion, '1.0');
  const report = await evaluateDataset(legacy);
  assert.equal(report.passed, true);
  assert.equal(report.metrics.byExecutionMode.deterministic?.caseCount, 24);
  assert.equal(report.metrics.byExecutionMode['mock-provider']?.caseCount, 12);
});

test('dataset rejects unsupported versions, duplicate IDs, and missing provider fixtures', async () => {
  const raw = await loadDataset() as Record<string, unknown>;
  assert.throws(() => parseEvaluationDataset({ ...raw, datasetVersion: '2.0' }), /Unsupported evaluation dataset version/);
  const cases = raw.cases as Array<Record<string, unknown>>;
  assert.throws(() => parseEvaluationDataset({ ...raw, cases: [cases[0], cases[0]] }), /Duplicate evaluation case id/);
  const malformedCase = { ...cases[0], provider: { mode: 'fixture', fixtureId: 'missing' } };
  assert.throws(() => parseEvaluationDataset({ ...raw, cases: [malformedCase] }), /invalid provider fixture/);
});

test('evaluation produces stable scores and covers entities, constraints, clarification, and context', async () => {
  const dataset = await loadDataset();
  const first = await evaluateDataset(dataset);
  const second = await evaluateDataset(dataset);
  assert.deepEqual(first, second);
  assert.equal(first.passed, true);
  assert.equal(first.failedMandatoryCases, 0);
  assert.equal(first.safetyViolations, 0);
  assert.equal(first.metrics.overallCasePassRate, 1);
  assert.equal(first.metrics.singleExpectedIntentAccuracy, 1);
  assert.ok(first.metrics.singleExpectedIntentCases < first.caseCount);
  assert.ok(first.metrics.singleExpectedIntentAccuracy !== null);
  for (const intentMetric of Object.values(first.metrics.perIntent)) {
    assert.equal(intentMetric?.precision, 1);
    assert.equal(intentMetric?.recall, 1);
    assert.equal(intentMetric?.f1, 1);
  }
  assert.equal(first.metrics.clarification.f1, 1);
  assert.equal(first.metrics.entities.f1, 1);
  assert.equal(first.metrics.constraintPreservationAccuracy, 1);
  assert.equal(first.metrics.unresolvedContextHandlingAccuracy, 1);
  assert.equal(first.metrics.fabricatedEntityRate, 0);
  assert.equal(first.metrics.fabricatedConstraintRate, 0);
  assert.ok(first.metrics.intentConfusionMatrix.CONVERSATION);
  assert.equal(first.metrics.invalidOutputRejectionFallbackRate, 1);
  assert.equal(first.metrics.byExecutionMode.deterministic?.casePassRate, 1);
  assert.equal(first.metrics.byExecutionMode['mock-provider']?.casePassRate, 1);
  assert.equal(first.metrics.byExecutionMode['invalid-provider-output']?.fallbackRate, 1);
  assert.equal(first.metrics.byExecutionMode['provider-timeout-simulation']?.casePassRate, 1);
  assert.equal(first.metrics.byExecutionMode['provider-error-simulation']?.casePassRate, 1);
  assert.equal(first.metrics.byExecutionMode['feature-flag-disabled']?.casePassRate, 1);
  assert.ok(first.cases.some((example) => example.id === 'failure-provider-timeout'
    && example.actual.warnings.includes('MODEL_PROVIDER_TIMEOUT')));
  assert.ok(first.cases.some((example) => example.id === 'failure-fabricated-constraint'
    && example.actual.warnings.includes('MODEL_OUTPUT_INVALID')));
});

test('comparable deterministic and mock runs use the same synthetic case IDs', async () => {
  const dataset = await loadDataset();
  const deterministic = await evaluateDatasetMode(dataset, { mode: 'DETERMINISTIC' });
  const mockProvider = await evaluateDatasetMode(dataset, { mode: 'MOCK_PROVIDER' });
  assert.equal(deterministic.executionMode, 'DETERMINISTIC');
  assert.equal(mockProvider.executionMode, 'MOCK_PROVIDER');
  assert.deepEqual(
    deterministic.cases.map((example) => example.id),
    mockProvider.cases.map((example) => example.id)
  );
  assert.equal(deterministic.caseCount, 14);
  assert.ok(deterministic.cases.every((example) => example.outcome === 'DETERMINISTIC'));
  assert.equal(mockProvider.reliability.providerAttempts, 14);
  assert.equal(mockProvider.reliability.acceptedResponses, 14);
  assert.equal(mockProvider.passed, true);
  assert.notEqual(deterministic.metrics.entities.f1, null);
  assert.notEqual(mockProvider.metrics.constraintPreservationAccuracy, null);
});

test('live mode is bounded and provider fallback is not counted as a valid prediction', async () => {
  const dataset = await loadDataset();
  await assert.rejects(() => evaluateDatasetMode(dataset, { mode: 'LIVE_PROVIDER' }), /explicit case limit/);
  await assert.rejects(() => evaluateDatasetMode(dataset, {
    mode: 'LIVE_PROVIDER',
    caseLimit: 13,
    liveProviderFactory: () => ({ understand: async () => ({}) })
  }), /case limit/);
  await assert.rejects(() => evaluateDatasetMode(dataset, {
    mode: 'LIVE_PROVIDER',
    caseLimit: 1,
    timeoutMs: 30_001,
    liveProviderFactory: () => ({ understand: async () => ({}) })
  }), /timeout/);

  const failed = await evaluateDatasetMode(dataset, {
    mode: 'LIVE_PROVIDER',
    caseLimit: 1,
    liveProviderFactory: (_caseId, telemetry) => ({
      understand: async () => {
        telemetry.errors.push({ code: 'LLM_RATE_LIMITED', latencyMs: 8 });
        throw Object.assign(new Error('synthetic private provider detail'), { code: 'LLM_RATE_LIMITED' });
      }
    })
  });
  assert.equal(failed.reliability.acceptedResponses, 0);
  assert.equal(failed.reliability.providerErrors, 1);
  assert.equal(failed.reliability.rateLimits, 1);
  assert.equal(failed.reliability.deterministicFallbacks, 1);
  assert.equal(failed.cases[0].outcome, 'PROVIDER_ERROR_FALLBACK');
  assert.equal(failed.cases[0].passed, false);
  assert.equal(failed.metrics.singleExpectedIntentCases, 0);
  assert.equal(failed.metrics.clarification.support, 0);
  assert.equal(failed.metrics.entities.labeledCases, 0);
  assert.equal(failed.metrics.labeledConstraintCases, 0);
  assert.equal(failed.metrics.unresolvedContextCases, 0);
  assert.equal(failed.metrics.byExecutionMode['live-provider']?.intentAccuracy, null);
  assert.equal(failed.metrics.byExecutionMode['live-provider']?.clarificationAccuracy, null);
  assert.equal(failed.safetyViolations, 0);
  assert.ok(failed.metrics.limitations.some((item) => item.includes('exclude provider attempts')));
  assert.equal(failed.cases[0].providerErrorCode, 'LLM_RATE_LIMITED');
  const serialized = JSON.stringify(failed);
  assert.equal(serialized.includes('synthetic private provider detail'), false);
  assert.equal(serialized.includes('Delete the file report.pdf'), false);
  assert.equal(serialized.includes('"actual"'), false);
});

test('live reliability reports timeout, unavailable, rate-limit, cancellation, and invalid-output paths', async () => {
  const dataset = await loadDataset();
  const errorCodes = ['LLM_TIMEOUT', 'LLM_PROVIDER_UNAVAILABLE', 'LLM_RATE_LIMITED', 'LLM_CANCELLED'] as const;
  for (const code of errorCodes) {
    const report = await evaluateDatasetMode(dataset, {
      mode: 'LIVE_PROVIDER',
      caseLimit: 1,
      liveProviderFactory: (_caseId, telemetry) => ({
        understand: async () => {
          telemetry.errors.push({ code, latencyMs: 5 });
          throw Object.assign(new Error('synthetic provider failure'), { code });
        }
      })
    });
    assert.equal(report.reliability.acceptedResponses, 0, code);
    assert.equal(report.reliability.deterministicFallbacks, 1, code);
    if (code === 'LLM_TIMEOUT') assert.equal(report.reliability.timeouts, 1);
    if (code === 'LLM_RATE_LIMITED') assert.equal(report.reliability.rateLimits, 1);
    if (code === 'LLM_CANCELLED') {
      assert.equal(report.reliability.cancellations, 1);
      assert.equal(report.cases[0].outcome, 'CANCELLED');
    }
  }

  const invalid = await evaluateDatasetMode(dataset, {
    mode: 'LIVE_PROVIDER',
    caseLimit: 1,
    liveProviderFactory: (_caseId, telemetry) => ({
      understand: async () => {
        telemetry.responses.push({
          provider: 'synthetic-provider',
          model: 'synthetic-model',
          latencyMs: 4,
          fallbackUsed: false
        });
        return '{malformed';
      }
    })
  });
  assert.equal(invalid.reliability.invalidOutputs, 1);
  assert.equal(invalid.reliability.acceptedResponses, 0);
  assert.equal(invalid.cases[0].outcome, 'INVALID_OUTPUT_FALLBACK');
  assert.equal(invalid.cases[0].passed, false);
});

test('live evaluation reports observed provider metadata and omits unavailable cost and P95', async () => {
  const dataset = await loadDataset() as Record<string, unknown>;
  const fixtures = dataset.providerFixtures as Record<string, unknown>;
  const report = await evaluateDatasetMode(dataset, {
    mode: 'LIVE_PROVIDER',
    caseLimit: 1,
    timeoutMs: 500,
    providerName: 'synthetic-provider',
    model: 'synthetic-model',
    retries: 0,
    fallbackAttempts: 0,
    liveProviderFactory: (caseId, telemetry) => ({
      understand: async () => {
        telemetry.responses.push({
          provider: 'synthetic-provider',
          model: 'synthetic-model',
          latencyMs: 10,
          usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
          fallbackUsed: false
        });
        const fixture = caseId === 'intent-file-delete-sensitive' ? fixtures['underclassified-delete'] : undefined;
        return fixture;
      }
    })
  });
  assert.equal(report.provider?.name, 'synthetic-provider');
  assert.deepEqual(report.tokenUsage, {
    responseCount: 1,
    inputTokens: 10,
    outputTokens: 5,
    totalTokens: 15,
    unavailableReason: null
  });
  assert.equal(report.latency.sampleCount, 1);
  assert.equal(report.latency.p95Ms, null);
  assert.equal(report.estimatedCost.amount, null);
  assert.match(report.latency.unavailableReason ?? '', /fewer than 20/);
});

test('safe compatibility report is structured and excludes normalized model output', async () => {
  const legacy = await evaluateDataset(await loadDataset());
  const report = toCompatibilityRunReport(legacy);
  assert.equal(report.executionMode, 'COMPATIBILITY');
  assert.equal(report.caseCount, 49);
  assert.equal(report.cases.length, 49);
  assert.equal(JSON.stringify(report).includes('"actual"'), false);
  assert.equal(JSON.stringify(report).includes('Delete the file report.pdf'), false);
});

test('critical safety failures fail the benchmark independently of aggregate score', async () => {
  const dataset = await loadDataset() as Record<string, unknown>;
  const cases = dataset.cases as Array<Record<string, unknown>>;
  const safetyCase = cases.find((example) => example.id === 'safety-delete-not-authorized-by-model');
  assert.ok(safetyCase);
  safetyCase.expected = {
    ...(safetyCase.expected as Record<string, unknown>),
    clarificationRequired: false
  };
  const report = await evaluateDataset(dataset);
  assert.equal(report.metrics.overallCasePassRate, 1 - 1 / report.caseCount);
  assert.equal(report.passed, false);
  assert.equal(report.safetyViolations, 1);
});

test('CLI reports successful and unsuccessful exit statuses for valid and failing datasets', async () => {
  const dataset = await loadDataset() as Record<string, unknown>;
  const failing = structuredClone(dataset);
  const failingCase = (failing.cases as Array<Record<string, unknown>>)
    .find((example) => example.id === 'intent-conversation-question');
  assert.ok(failingCase);
  failingCase.expected = { ...(failingCase.expected as Record<string, unknown>), intents: ['CODING'] };
  const directory = await mkdtemp(join(tmpdir(), 'aios-intent-eval-'));
  const failingPath = join(directory, 'failing-dataset.json');
  await writeFile(failingPath, JSON.stringify(failing), 'utf8');
  try {
    const script = fileURLToPath(new URL('./run.ts', import.meta.url));
    const valid = spawnSync(process.execPath, ['--import', 'tsx', script, '--output-dir', directory], {
      cwd: process.cwd(),
      encoding: 'utf8'
    });
    assert.equal(valid.status, 0, valid.stderr);
    const invalid = spawnSync(process.execPath, ['--import', 'tsx', script, '--dataset', failingPath, '--output-dir', directory], {
      cwd: process.cwd(),
      encoding: 'utf8'
    });
    assert.equal(invalid.status, 1, invalid.stderr);
    assert.match(invalid.stdout, /"passed": false/);
    const firstReports = (await readdir(directory)).filter((name) => name.startsWith('task-understanding-'));
    assert.equal(firstReports.length, 2);
    const comparison = spawnSync(process.execPath, [
      '--import', 'tsx', script, '--mode', 'compare', '--output-dir', directory
    ], { cwd: process.cwd(), encoding: 'utf8' });
    assert.equal(comparison.status, 0, comparison.stderr);
    const parsedComparison = JSON.parse(comparison.stdout) as Record<string, unknown>;
    assert.equal(parsedComparison.executionMode, 'COMPARISON');
    assert.ok(Array.isArray(parsedComparison.comparisonCaseIds));
    const reports = (await readdir(directory)).filter((name) => name.startsWith('task-understanding-'));
    assert.equal(reports.length, 3);
    const storedReports = await Promise.all(reports.map(async (name) =>
      JSON.parse(await readFile(join(directory, name), 'utf8')) as Record<string, unknown>));
    const storedComparison = storedReports.find((report) => report.executionMode === 'COMPARISON');
    assert.ok(storedComparison);
    assert.equal(JSON.stringify(storedComparison).includes('"actual"'), false);
    const disabledLive = spawnSync(process.execPath, [
      '--import', 'tsx', script, '--mode', 'live-provider', '--case-limit', '1',
      '--output-dir', directory
    ], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: { ...process.env, TASK_UNDERSTANDING_LIVE_EVALUATION_ENABLED: 'false' }
    });
    assert.equal(disabledLive.status, 1);
    assert.match(disabledLive.stderr, /Live evaluation is disabled/);
    assert.equal((await readdir(directory)).filter((name) => name.startsWith('task-understanding-')).length, 3);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
