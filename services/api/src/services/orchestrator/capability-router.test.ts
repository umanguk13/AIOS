import test from 'node:test';
import assert from 'node:assert/strict';
import type { NeuralModelDescriptor } from '../ai-engine/ai-engine.types.js';
import {
  CapabilityPolicyEngine,
  CapabilityRouter,
  DEFAULT_CAPABILITY_POLICIES,
  DeterministicTaskClassifier
} from './capability-router.js';

function model(overrides: Partial<NeuralModelDescriptor> = {}): NeuralModelDescriptor {
  return {
    modelId: 'test.classifier.v1',
    version: '1',
    displayName: 'Test classifier',
    modelType: 'CLASSIFIER',
    taskType: 'CLASSIFICATION',
    framework: 'python',
    inputSchema: {},
    outputSchema: {},
    capabilities: ['predict'],
    deterministic: true,
    status: 'ENABLED',
    maxInputBytes: 65536,
    maxOutputBytes: 65536,
    timeoutMs: 5000,
    ...overrides
  };
}

test('deterministic classifier covers specialized intents and keeps educational mentions on LLM tasks', () => {
  const classifier = new DeterministicTaskClassifier();
  assert.deepEqual(classifier.classify({ message: 'Explain anomaly detection' }), {
    taskType: 'TEXT_ANALYSIS', confidence: 0.85, reasonCode: 'EDUCATIONAL_OR_EXPLANATORY_INTENT'
  });
  assert.equal(classifier.classify({ message: 'Detect anomalies in this sensor dataset' }).taskType, 'ANOMALY_DETECTION');
  assert.equal(classifier.classify({ message: "Predict next month's revenue" }).taskType, 'FORECASTING');
  assert.equal(classifier.classify({ message: 'Classify these images' }).taskType, 'IMAGE_CLASSIFICATION');
  assert.equal(classifier.classify({ message: 'Generate embeddings for this text' }).taskType, 'EMBEDDING_GENERATION');
  assert.equal(classifier.classify({ message: 'Summarize this document' }).taskType, 'TEXT_ANALYSIS');
  assert.equal(classifier.classify({ message: 'Generate a professional email' }).taskType, 'TEXT_GENERATION');
  assert.equal(classifier.classify({ message: 'anomaly detection' }).taskType, 'UNKNOWN');
});

test('routing defaults conversational, educational, and unknown requests to LLM', () => {
  const router = new CapabilityRouter();
  for (const message of ['Explain what a neural network is', 'Explain anomaly detection', 'anomaly detection']) {
    const decision = router.route({ requestId: 'request-1', executionId: 'execution-1', message });
    assert.equal(decision.capability, 'LLM');
    assert.equal(decision.fallbackUsed, false);
  }
});

test('routing deterministically selects only an enabled compatible registered model', () => {
  const router = new CapabilityRouter();
  const request = { requestId: 'request-2', executionId: 'execution-2', message: 'Classify these records in this dataset' };
  const models = [
    model({ modelId: 'z.classifier.v1' }),
    model({ modelId: 'a.classifier.v1' }),
    model({ modelId: 'test.forecaster.v1', taskType: 'FORECASTING', modelType: 'FORECASTER' })
  ];
  const first = router.route(request, models);
  const second = router.route(request, models);
  assert.equal(first.capability, 'NEURAL_MODEL');
  assert.equal(first.modelId, 'a.classifier.v1');
  assert.deepEqual(first, second);
});

test('routing falls back when the compatible model is missing or disabled', () => {
  const router = new CapabilityRouter();
  const request = { requestId: 'request-3', executionId: 'execution-3', message: 'Classify these records in this dataset' };
  const absent = router.route(request, []);
  assert.equal(absent.capability, 'LLM');
  assert.equal(absent.fallbackUsed, true);
  assert.equal(absent.reasonCode, 'NO_COMPATIBLE_MODEL');
  const disabled = router.route(request, [model({ status: 'DISABLED' })]);
  assert.equal(disabled.reasonCode, 'MODEL_DISABLED');
  assert.equal(disabled.fallbackUsed, true);
  const registered = router.route(request, [model({ status: 'REGISTERED' })]);
  assert.equal(registered.reasonCode, 'MODEL_DISABLED');
  assert.equal(registered.capability, 'LLM');
  const incompatible = router.route({
    requestId: 'request-9', executionId: 'execution-9', message: "Predict next month's revenue"
  }, [model()]);
  assert.equal(incompatible.taskType, 'FORECASTING');
  assert.equal(incompatible.reasonCode, 'NO_COMPATIBLE_MODEL');
});

test('trusted internal task hints are allowlisted and cannot be supplied by untrusted callers', () => {
  const classifier = new DeterministicTaskClassifier();
  assert.throws(
    () => classifier.classify({ message: '', taskHint: 'ANOMALY_DETECTION' }),
    (error: { code?: string }) => error.code === 'ROUTING_POLICY_DENIED'
  );
  assert.throws(
    () => classifier.classify({ message: '', taskHint: 'AGENT', trustedInternalRequest: true }),
    (error: { code?: string }) => error.code === 'ROUTING_UNSUPPORTED_TASK'
  );
  assert.equal(
    classifier.classify({ message: '', taskHint: 'ANOMALY_DETECTION', trustedInternalRequest: true }).confidence,
    1
  );
  assert.equal(
    classifier.classify({ message: '', taskHint: 'UNKNOWN', trustedInternalRequest: true }).taskType,
    'UNKNOWN'
  );
});

test('routing enforces confidence, policy enabled state, and allowed capability bounds', () => {
  const base = DEFAULT_CAPABILITY_POLICIES;
  const lowConfidence = new CapabilityRouter({
    classify: () => ({ taskType: 'CLASSIFICATION', confidence: 0.4, reasonCode: 'TEST_RULE' })
  });
  const low = lowConfidence.route({ requestId: 'request-4', executionId: 'execution-4', message: 'ignored' }, [model()]);
  assert.equal(low.reasonCode, 'LOW_CONFIDENCE');
  assert.equal(low.capability, 'LLM');

  const disabledPolicies = { ...base, CLASSIFICATION: { ...base.CLASSIFICATION, enabled: false } };
  const disabledPolicyRouter = new CapabilityRouter(undefined, new CapabilityPolicyEngine(disabledPolicies));
  assert.throws(
    () => disabledPolicyRouter.route({ requestId: 'request-5', executionId: 'execution-5', message: 'Classify this dataset' }, [model()]),
    (error: { code?: string }) => error.code === 'ROUTING_POLICY_DENIED'
  );

  assert.throws(
    () => new CapabilityRouter().route({
      requestId: 'request-6', executionId: 'execution-6',
      message: 'Classify this dataset', allowedCapabilities: ['EMBEDDING']
    }, [model()]),
    (error: { code?: string }) => error.code === 'ROUTING_POLICY_DENIED'
  );

  const noFallbackPolicies = {
    ...base,
    CLASSIFICATION: { ...base.CLASSIFICATION, fallbackCapability: undefined }
  };
  const noFallbackRouter = new CapabilityRouter(undefined, new CapabilityPolicyEngine(noFallbackPolicies));
  assert.throws(
    () => noFallbackRouter.route({
      requestId: 'request-8', executionId: 'execution-8', message: 'Classify this dataset'
    }),
    (error: { code?: string }) => error.code === 'ROUTING_NO_COMPATIBLE_MODEL'
  );
});

test('embedding requests select the embedding capability and routing metadata excludes user text', () => {
  const decision = new CapabilityRouter().route({
    requestId: 'request-7',
    executionId: 'execution-7',
    message: 'Generate embeddings for this text'
  });
  assert.equal(decision.capability, 'EMBEDDING');
  assert.equal(decision.routingVersion, 'deterministic-rule-v1');
  assert.equal(decision.reason.includes('Generate embeddings'), false);
});

test('routing metrics count final decisions, fallbacks, and low-confidence outcomes', () => {
  const lowConfidence = new CapabilityRouter({
    classify: () => ({ taskType: 'CLASSIFICATION', confidence: 0.2, reasonCode: 'TEST_RULE' })
  });
  const fallback = lowConfidence.route({
    requestId: 'request-metric', executionId: 'execution-metric', message: 'ignored'
  }, [model()]);
  assert.equal(fallback.reasonCode, 'LOW_CONFIDENCE');
  const metrics = lowConfidence.getMetrics();
  assert.equal(metrics.total, 1);
  assert.equal(metrics.llm, 1);
  assert.equal(metrics.neuralModel, 0);
  assert.equal(metrics.fallback, 1);
  assert.equal(metrics.lowConfidence, 1);
  assert.equal(metrics.routingLatencyMs >= 0, true);
});
