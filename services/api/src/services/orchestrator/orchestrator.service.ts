import { AppError } from '../../errors/app-error.js';
import type { Logger } from '../../logging/logger.js';
import type { ConversationService } from '../conversations/conversation.service.js';
import type { SendConversationMessageInput, SendConversationMessageResult } from '../conversations/conversation.types.js';
import type { MemoryContextService } from '../memories/memory.types.js';
import { ContextCompositionService, type MemoryContextGroup, type ProjectContextInput } from '../memories/context-composition.service.js';
import type { ProjectService } from '../projects/project.service.js';
import { ConversationError } from '../conversations/conversation.errors.js';
import {
  createExecutionId,
  OrchestrationStateMachine,
  type OrchestrationExecutionStrategy,
  type OrchestrationContextBudget,
  type OrchestrationExecution,
  type PublicOrchestrationExecution,
  type OrchestrationState,
  type OrchestrationUsage
} from './orchestration.contract.js';
import { DirectLLMExecutionStrategy } from './execution-strategy.js';
import { AICapabilityResolver } from './ai-capability.js';
import {
  CapabilityRouter,
  CapabilityPolicyEngine,
  type CapabilityRoutingDecision,
  type CapabilityRoutingRequest,
  type TaskType
} from './capability-router.js';
import type { NeuralModelDescriptor, NeuralModelExecutionRequest } from '../ai-engine/ai-engine.types.js';
import type { NeuralModelExecutionResult } from '../ai-engine/ai-engine.types.js';
import type { NeuralModelExecutor } from '../ai-engine/neural-model.executor.js';
import type { EmbeddingService } from '../embeddings/embedding.service.js';
import type { EmbeddingResponse } from '../embeddings/embedding.types.js';
import type { TaskUnderstandingResult } from '@aios/shared-types';
import { TaskUnderstandingService } from './task-understanding.service.js';

export interface OrchestratorConfig {
  timeoutMs: number;
  maxMemoryItems: number;
  maxMemoryContextCharacters: number;
  maxMessageCharacters: number;
  contextMaxTokens: number;
  outputMaxTokens: number;
  memoryMaxTokens: number;
  historyMaxTokens: number;
}

export interface OrchestrateMessageInput {
  userId: string;
  requestId: string;
  idempotencyKey?: string;
  conversationId: string;
  content: string;
  clarificationId?: string;
  choice?: SendConversationMessageInput['choice'];
  onProgress?: (stage: 'LOADING_CONTEXT' | Parameters<NonNullable<SendConversationMessageInput['onStage']>>[0]) => void;
  signal?: AbortSignal;
}

export interface OrchestrateMessageResult extends SendConversationMessageResult {
  execution: PublicOrchestrationExecution;
  taskUnderstanding: TaskUnderstandingResult;
}

export class OrchestratorService {
  private readonly executionStrategy: OrchestrationExecutionStrategy;
  private readonly capabilityResolver = new AICapabilityResolver();
  private readonly capabilityRouter = new CapabilityRouter();
  private readonly contextComposer = new ContextCompositionService();

  constructor(
    private readonly conversations: Pick<ConversationService, 'getConversation' | 'sendMessage'> & Partial<Pick<ConversationService, 'getClarificationContext'>>,
    private readonly memories: MemoryContextService,
    private readonly config: OrchestratorConfig,
    private readonly logger?: Logger,
    executionStrategy?: OrchestrationExecutionStrategy,
    private readonly neuralModels?: NeuralModelExecutor,
    private readonly embeddings?: Pick<EmbeddingService, 'embed'>,
    private readonly taskUnderstanding = new TaskUnderstandingService(),
    private readonly projectContextService?: Pick<ProjectService, 'getProject'>
  ) {
    if (Object.values(config).some((value) => !Number.isSafeInteger(value) || value < 1)
      || config.outputMaxTokens >= config.contextMaxTokens
      || config.memoryMaxTokens > config.contextMaxTokens
      || config.historyMaxTokens > config.contextMaxTokens) {
      throw new Error('Orchestrator limits must be positive safe integers and output tokens must be less than context tokens.');
    }
    this.executionStrategy = executionStrategy ?? new DirectLLMExecutionStrategy(conversations);
  }

  async executeNeuralModel(
    request: Omit<NeuralModelExecutionRequest, 'executionId'> & { executionId?: string }
  ): Promise<{ capability: 'NEURAL_MODEL'; operation: string; output: Record<string, unknown>; metadata: NeuralModelExecutionResult['metadata'] }> {
    const capability = this.capabilityResolver.resolve({
      requestedCapability: 'NEURAL_MODEL',
      trustedInternalRequest: true
    });
    if (capability !== 'NEURAL_MODEL') {
      throw new AppError(400, 'AI_CAPABILITY_UNSUPPORTED', 'Neural model capability is unavailable.');
    }
    if (!this.neuralModels) {
      throw new AppError(503, 'AI_ENGINE_UNAVAILABLE', 'Neural model execution is not configured.');
    }
    const executionId = request.executionId ?? createExecutionId();
    const controller = new AbortController();
    const abortFromCaller = (): void => controller.abort();
    request.signal?.addEventListener('abort', abortFromCaller, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, Math.min(request.timeoutMs ?? this.config.timeoutMs, this.config.timeoutMs));
    this.logger?.info('model.execution.received', {
      requestId: request.requestId,
      executionId,
      modelId: request.modelId,
      capability
    });
    try {
      const result = await this.neuralModels.execute({
        ...request,
        executionId,
        signal: controller.signal,
        timeoutMs: Math.min(request.timeoutMs ?? this.config.timeoutMs, this.config.timeoutMs)
      });
      this.logger?.info('model.execution.completed', {
        requestId: request.requestId,
        executionId,
        modelId: result.modelId,
        modelVersion: result.modelVersion,
        capability,
        latencyMs: result.metadata.latencyMs,
        status: result.metadata.status
      });
      return {
        capability,
        operation: request.operation,
        output: result.result,
        metadata: result.metadata
      };
    } catch (error) {
      const errorCode = error instanceof AppError
        ? error.code
        : 'MODEL_INTERNAL_ERROR';
      this.logger?.warn(
        timedOut
          ? 'model.execution.timeout'
          : request.signal?.aborted
            ? 'model.execution.cancelled'
            : 'model.execution.failed',
        {
          requestId: request.requestId,
          executionId,
          modelId: request.modelId,
          capability,
          errorCode,
          status: timedOut ? 'TIMEOUT' : request.signal?.aborted ? 'CANCELLED' : 'FAILED'
        }
      );
      if (timedOut) throw new AppError(504, 'MODEL_TIMEOUT', 'Neural model execution exceeded its deadline.');
      if (request.signal?.aborted) throw new AppError(499, 'MODEL_CANCELLED', 'Neural model execution was cancelled.');
      throw error;
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', abortFromCaller);
    }
  }

  async routeTrustedTask(
    request: Omit<CapabilityRoutingRequest, 'requestId' | 'executionId' | 'trustedInternalRequest'> & {
      requestId: string;
      executionId?: string;
    }
  ): Promise<CapabilityRoutingDecision> {
    const routingStartedAt = Date.now();
    const trustedRequest = {
      ...request,
      executionId: request.executionId ?? createExecutionId(),
      trustedInternalRequest: true
    };
    const classification = this.capabilityRouter.classify(trustedRequest);
    const policy = new CapabilityPolicyEngine().get(classification.taskType);
    let models: NeuralModelDescriptor[] = [];
    let catalogAvailable = true;
    if (policy.defaultCapability === 'NEURAL_MODEL' && this.neuralModels) {
      try {
        models = await this.neuralModels.listModels(request.requestId);
      } catch (error) {
        catalogAvailable = false;
        this.logger?.warn('capability.routing.catalog_unavailable', {
          requestId: request.requestId,
          executionId: trustedRequest.executionId,
          errorCode: error instanceof AppError ? error.code : 'AI_ENGINE_UNAVAILABLE'
        });
      }
    }
    const decision = this.capabilityRouter.route(
      trustedRequest,
      models,
      catalogAvailable,
      Date.now() - routingStartedAt
    );
    this.logger?.info('capability.routing.completed', {
      requestId: request.requestId,
      executionId: trustedRequest.executionId,
      routingVersion: decision.routingVersion,
      taskType: decision.taskType,
      confidence: decision.confidence,
      capability: decision.capability,
      ...(decision.modelId ? { modelId: decision.modelId } : {}),
      fallbackUsed: decision.fallbackUsed,
      reasonCode: decision.reasonCode,
      latencyMs: Date.now() - routingStartedAt
    });
    return decision;
  }

  async executeRoutedNeuralModel(request: {
    requestId: string;
    taskHint: Exclude<TaskType, 'CONVERSATION' | 'TEXT_GENERATION' | 'TEXT_ANALYSIS' | 'EMBEDDING_GENERATION' | 'UNKNOWN'>;
    input: Record<string, unknown>;
    signal?: AbortSignal;
    timeoutMs?: number;
  }): Promise<{ capability: 'NEURAL_MODEL'; taskType: TaskType; modelId: string; modelVersion: string; output: Record<string, unknown> }> {
    const decision = await this.routeTrustedTask({
      requestId: request.requestId,
      message: '',
      taskHint: request.taskHint
    });
    if (decision.capability !== 'NEURAL_MODEL' || !decision.modelId) {
      throw new AppError(
        409,
        decision.reasonCode === 'MODEL_DISABLED' ? 'ROUTING_MODEL_DISABLED'
          : decision.reasonCode === 'LOW_CONFIDENCE' ? 'ROUTING_LOW_CONFIDENCE'
            : 'ROUTING_NO_COMPATIBLE_MODEL',
        decision.reason
      );
    }
    const result = await this.executeNeuralModel({
      modelId: decision.modelId,
      operation: 'predict',
      input: request.input,
      requestId: request.requestId,
      signal: request.signal,
      ...(request.timeoutMs === undefined ? {} : { timeoutMs: request.timeoutMs })
    });
    return {
      capability: result.capability,
      taskType: decision.taskType,
      modelId: result.metadata.modelId,
      modelVersion: result.metadata.modelVersion,
      output: result.output
    };
  }

  async executeRoutedEmbedding(request: {
    requestId: string;
    taskHint: 'EMBEDDING_GENERATION';
    input: string | string[];
  }): Promise<EmbeddingResponse> {
    const decision = await this.routeTrustedTask({
      requestId: request.requestId,
      message: '',
      taskHint: request.taskHint
    });
    if (decision.capability !== 'EMBEDDING') {
      throw new AppError(409, 'ROUTING_POLICY_DENIED', 'Embedding capability is not allowed for this task.');
    }
    if (!this.embeddings) {
      throw new AppError(503, 'EMBEDDING_UNAVAILABLE', 'Embedding execution is not configured.');
    }
    return this.embeddings.embed({ requestId: request.requestId, input: request.input });
  }

  getCapabilityRoutingMetrics(): ReturnType<CapabilityRouter['getMetrics']> {
    return this.capabilityRouter.getMetrics();
  }

  async orchestrate(input: OrchestrateMessageInput): Promise<OrchestrateMessageResult> {
    const startedAt = Date.now();
    const machine = new OrchestrationStateMachine();
    const executionId = createExecutionId();
    const idempotencyKey = input.idempotencyKey ?? input.requestId;
    const started = new Date(startedAt).toISOString();
    const execution: OrchestrationExecution = {
      executionId,
      requestId: input.requestId,
      userId: input.userId,
      projectId: null,
      conversationId: input.conversationId,
      capability: this.capabilityResolver.resolve(),
      idempotencyKey,
      state: 'RECEIVED',
      startedAt: started,
      fallbackUsed: false,
      cost: { value: null, currency: null, type: 'unavailable' }
    };
    const timings: Record<string, number> = {};
    const timeoutController = new AbortController();
    const deadline = startedAt + this.config.timeoutMs;
    let currentStageStartedAt = startedAt;
    let currentStage = 'received';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, this.config.timeoutMs);
    const abortFromCaller = (): void => timeoutController.abort();
    input.signal?.addEventListener('abort', abortFromCaller, { once: true });
    if (input.signal?.aborted) timeoutController.abort();

    const transition = (next: OrchestrationState): void => {
      const now = Date.now();
      timings[`${currentStage}Ms`] = Math.max(0, now - currentStageStartedAt);
      machine.transition(next);
      execution.state = next;
      currentStage = next.toLowerCase();
      currentStageStartedAt = now;
      if (!isTerminal(next)) {
        this.logger?.info(`orchestration.${currentStage}`, {
          requestId: input.requestId,
          executionId,
          userId: input.userId,
          conversationId: input.conversationId,
          state: next,
          capability: execution.capability
        });
      }
    };
    const assertActive = (): void => {
      if (timedOut || Date.now() >= deadline) throw new AppError(504, 'ORCHESTRATOR_TIMEOUT', 'The AI request timed out.');
      if (timeoutController.signal.aborted) throw new AppError(499, 'ORCHESTRATION_CANCELLED', 'The orchestration request was cancelled.');
    };

    try {
      transition('VALIDATING');
      validateRequest(input, idempotencyKey, this.config.maxMessageCharacters);
      assertActive();
      transition('AUTHORIZING');
      transition('LOADING_CONTEXT');
      const contextStartedAt = Date.now();
      const conversation = await awaitUntilAborted(
        this.conversations.getConversation(input.userId, input.conversationId),
        timeoutController.signal,
        () => timedOut
      );
      timings.contextLoadMs = Date.now() - contextStartedAt;
      assertActive();
      execution.projectId = conversation.projectId;
      input.onProgress?.('LOADING_CONTEXT');
      const routingStartedAt = Date.now();
      const classification = this.capabilityRouter.classify({ message: input.content });
      const policy = new CapabilityPolicyEngine().get(classification.taskType);
      let models: NeuralModelDescriptor[] = [];
      let catalogAvailable = true;
      if (policy.defaultCapability === 'NEURAL_MODEL'
        && classification.confidence >= policy.minimumConfidence
        && this.neuralModels) {
        try {
          models = await awaitUntilAborted(
            this.neuralModels.listModels(input.requestId),
            timeoutController.signal,
            () => timedOut
          );
          assertActive();
        } catch (error) {
          if (timedOut || timeoutController.signal.aborted) throw error;
          catalogAvailable = false;
          this.logger?.warn('capability.routing.catalog_unavailable', {
            requestId: input.requestId,
            executionId,
            errorCode: error instanceof AppError ? error.code : 'AI_ENGINE_UNAVAILABLE'
          });
        }
      }
      const policyDecision = this.capabilityRouter.route({
        requestId: input.requestId,
        executionId,
        message: input.content
      }, models, catalogAvailable, Date.now() - routingStartedAt);
      const selectedCapability = policyDecision.capability;
      const decision = selectedCapability === 'LLM'
        ? policyDecision
        : this.capabilityRouter.recordFallback(
          policyDecision,
          'CHAT_RESPONSE_CONTRACT_REQUIRES_LLM',
          'This chat endpoint cannot return a typed neural or embedding result; the specialized capability was not executed.'
        );
      execution.capability = decision.capability;
      execution.fallbackUsed = decision.fallbackUsed;
      execution.routing = {
        requestedTask: decision.taskType,
        selectedCapability,
        actualCapability: decision.capability,
        routingVersion: decision.routingVersion,
        fallbackUsed: decision.fallbackUsed,
        reasonCode: decision.reasonCode,
        reason: decision.reason,
        ...(decision.fallbackReason ? { fallbackReason: decision.fallbackReason } : {})
      };
      this.logger?.info('capability.routing.completed', {
        requestId: input.requestId,
        executionId,
        routingVersion: decision.routingVersion,
        taskType: decision.taskType,
        confidence: decision.confidence,
        capability: decision.capability,
        ...(decision.modelId ? { modelId: decision.modelId } : {}),
        fallbackUsed: decision.fallbackUsed,
        reasonCode: decision.reasonCode,
        latencyMs: Date.now() - routingStartedAt
      });
      let clarificationContext: string | undefined;
      if (input.clarificationId) {
        if (!this.conversations.getClarificationContext) throw AppError.validation('Clarification continuation is unavailable. Restate the request.');
        clarificationContext = await awaitUntilAborted(this.conversations.getClarificationContext(input), timeoutController.signal, () => timedOut);
        assertActive();
      }
      const understandingStartedAt = Date.now();
      const taskUnderstanding = await awaitUntilAborted(
        this.taskUnderstanding.understand({
          requestId: input.requestId,
          content: input.content,
          clarificationContext,
          signal: timeoutController.signal,
          timeoutMs: Math.max(1, deadline - Date.now()),
          availableContextReferences: [{ type: 'CONVERSATION', identifier: conversation.id }]
        }),
        timeoutController.signal,
        () => timedOut
      );
      timings.taskUnderstandingMs = Date.now() - understandingStartedAt;
      this.logger?.info('task_understanding.completed', {
        requestId: input.requestId,
        executionId,
        intent: taskUnderstanding.intent,
        understandingMethod: taskUnderstanding.understandingMethod,
        clarificationRequired: taskUnderstanding.clarificationRequired,
        warningCount: taskUnderstanding.warnings.length
      });

      const memoryStartedAt = Date.now();
      const memoryRequests: Array<Promise<MemoryContextGroup>> = [];
      if (!taskUnderstanding.clarificationRequired) {
        memoryRequests.push(this.loadMemoryGroup({
          userId: input.userId, scope: 'USER', requestId: input.requestId, executionId, limit: this.config.maxMemoryItems
        }, input.requestId, executionId));
        if (conversation.projectId) {
          memoryRequests.push(this.loadMemoryGroup({
            userId: input.userId, scope: 'PROJECT', projectId: conversation.projectId,
            requestId: input.requestId, executionId, limit: this.config.maxMemoryItems
          }, input.requestId, executionId));
        }
        memoryRequests.push(this.loadMemoryGroup({
          userId: input.userId, scope: 'CONVERSATION', conversationId: conversation.id,
          requestId: input.requestId, executionId, limit: this.config.maxMemoryItems
        }, input.requestId, executionId));
      }
      const [memoryGroups, projectContext] = await awaitUntilAborted(Promise.all([
        Promise.all(memoryRequests),
        taskUnderstanding.clarificationRequired
          ? Promise.resolve<ProjectContextInput>({ state: 'NOT_REQUESTED' })
          : this.loadProjectContext(input.userId, conversation.projectId, input.requestId, executionId)
      ]), timeoutController.signal, () => timedOut);
      timings.memoryLoadMs = Date.now() - memoryStartedAt;
      assertActive();
      const contextComposition = this.contextComposer.compose(memoryGroups, projectContext, {
        maxItems: this.config.maxMemoryItems,
        maxCharacters: this.config.maxMemoryContextCharacters,
        maxTokens: this.config.memoryMaxTokens
      });
      this.logger?.info('orchestration.context.composed', {
        requestId: input.requestId,
        executionId,
        memoryCount: contextComposition.memoryCount,
        memoryReduced: contextComposition.memoryReduced,
        sources: contextComposition.sources.map(({ type, state }) => ({ type, state }))
      });

      const onStage = (stage: 'AWAITING_CLARIFICATION' | 'RESOLVING_PROMPT' | 'RESOLVING_MODEL' | 'EXECUTING_LLM' | 'FALLBACK_EXECUTION' | 'VALIDATING_RESPONSE' | 'PERSISTING'): void => {
        if (timeoutController.signal.aborted) return;
        transition(stage);
        input.onProgress?.(stage);
      };
      const result = await awaitUntilAborted(this.executionStrategy.execute({
        userId: input.userId,
        conversationId: input.conversationId,
        requestId: input.requestId,
        idempotencyKey,
        executionId,
        content: input.content,
        clarificationId: input.clarificationId,
        choice: input.choice,
        taskUnderstanding,
        additionalSystemContext: combineSystemContext(
          contextComposition.systemContext,
          decision.fallbackUsed ? fallbackSystemContext(decision) : ''
        ) || undefined,
        memoryCount: contextComposition.memoryCount,
        memoryReduced: contextComposition.memoryReduced,
        maxContextTokens: this.config.contextMaxTokens,
        maxOutputTokens: this.config.outputMaxTokens,
        maxHistoryTokens: this.config.historyMaxTokens,
        signal: timeoutController.signal,
        timeoutMs: Math.max(1, deadline - Date.now()),
        onStage
      }), timeoutController.signal, () => timedOut);
      assertActive();
      transition('COMPLETED');
      execution.completedAt = new Date().toISOString();
      execution.state = machine.state;
      execution.executionId = stringMetadata(result.assistantMessage.metadata.executionId) ?? executionId;
      execution.provider = stringMetadata(result.assistantMessage.metadata.provider);
      execution.model = stringMetadata(result.assistantMessage.metadata.model);
      execution.fallbackUsed = execution.fallbackUsed || result.assistantMessage.metadata.fallbackUsed === true;
      execution.usage = normalizeUsage(result.assistantMessage.metadata.usage);
      execution.latencyMs = Date.now() - startedAt;
      execution.contextBudget = normalizeContextBudget(result.assistantMessage.metadata.contextBudget);
      this.logger?.info('orchestration.completed', {
        requestId: input.requestId,
        executionId: execution.executionId,
        userId: input.userId,
        conversationId: input.conversationId,
        provider: execution.provider,
        model: execution.model,
        fallbackUsed: execution.fallbackUsed,
        ...(execution.routing ? { routing: execution.routing } : {}),
        usageAvailable: Boolean(execution.usage),
        durationMs: Date.now() - startedAt,
        ...timings
      });
      return { ...result, execution: toPublicExecution(execution), taskUnderstanding };
    } catch (error) {
      const failure = normalizeFailure(error, machine.state, timedOut, timeoutController.signal.aborted);
      const failedAt = machine.state;
      if (!isTerminal(machine.state)) transition(failure.terminalState);
      execution.state = machine.state;
      execution.failure = {
        code: failure.error.code,
        stage: failedAt,
        retryable: failure.retryable,
        fallbackEligible: failure.fallbackEligible
      };
      this.logger?.warn('orchestration.failed', {
        requestId: input.requestId,
        executionId,
        userId: input.userId,
        conversationId: input.conversationId,
        state: execution.state,
        capability: execution.capability,
        errorCode: failure.error.code,
        retryable: failure.retryable,
        fallbackEligible: failure.fallbackEligible,
        durationMs: Date.now() - startedAt,
        ...timings
      });
      throw new AppError(failure.error.statusCode, failure.error.code, failure.error.message, {
        requestId: input.requestId,
        executionId,
        stage: failedAt
      });
    } finally {
      clearTimeout(timer);
      input.signal?.removeEventListener('abort', abortFromCaller);
    }
  }

  private async loadMemoryGroup(
    context: Parameters<MemoryContextService['getRelevantMemory']>[0],
    requestId: string,
    executionId: string
  ): Promise<MemoryContextGroup> {
    try {
      return { scope: context.scope, state: 'AVAILABLE', items: await this.memories.getRelevantMemory(context) };
    } catch (error) {
      this.logger?.warn('orchestration.memory_context.unavailable', {
        requestId,
        executionId,
        scope: context.scope,
        errorCode: error instanceof AppError ? error.code : 'MEMORY_SOURCE_UNAVAILABLE'
      });
      return { scope: context.scope, state: 'UNAVAILABLE', items: [] };
    }
  }

  private async loadProjectContext(
    userId: string,
    projectId: string | null,
    requestId: string,
    executionId: string
  ): Promise<ProjectContextInput> {
    if (!projectId) return { state: 'NOT_REQUESTED' };
    if (!this.projectContextService) {
      this.logger?.warn('orchestration.project_context.unavailable', {
        requestId, executionId, errorCode: 'PROJECT_CONTEXT_PROVIDER_UNAVAILABLE'
      });
      return { state: 'UNAVAILABLE' };
    }
    try {
      const project = await this.projectContextService.getProject(userId, projectId);
      return {
        state: 'AVAILABLE',
        project: {
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          updatedAt: project.updatedAt
        }
      };
    } catch (error) {
      this.logger?.warn('orchestration.project_context.unavailable', {
        requestId,
        executionId,
        errorCode: error instanceof AppError ? error.code : 'PROJECT_CONTEXT_UNAVAILABLE'
      });
      return { state: 'UNAVAILABLE' };
    }
  }
}

function validateRequest(input: OrchestrateMessageInput, idempotencyKey: string, maxCharacters: number): void {
  if (!input.requestId || input.requestId.length > 128) throw AppError.validation('A bounded request ID is required.');
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(idempotencyKey)) {
    throw AppError.validation('A valid bounded idempotency key is required.');
  }
  if (!input.conversationId) throw AppError.validation('conversationId is required.');
  if (input.clarificationId !== undefined && !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(input.clarificationId)) {
    throw AppError.validation('clarificationId must be a bounded safe identifier.');
  }
  if (typeof input.content !== 'string' || !input.content.trim()) throw AppError.validation('Message content must be a non-empty string.');
  if (input.content.length > maxCharacters) throw new AppError(413, 'CONVERSATION_MESSAGE_TOO_LARGE', 'Message content exceeds the configured size limit.');
}

function combineSystemContext(...contexts: string[]): string {
  return contexts.filter(Boolean).join('\n\n');
}

function fallbackSystemContext(decision: CapabilityRoutingDecision): string {
  return [
    'Capability routing metadata: the requested specialized capability was not executed.',
    `Task: ${decision.taskType}. Reason: ${decision.reason}.`,
    'Respond conversationally. Do not claim to have generated embeddings or run neural inference; clearly state when the requested specialized operation was not performed.'
  ].join(' ');
}

function awaitUntilAborted<T>(operation: Promise<T>, signal: AbortSignal, timedOut: () => boolean): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(new AppError(
      timedOut() ? 504 : 499,
      timedOut() ? 'ORCHESTRATOR_TIMEOUT' : 'ORCHESTRATION_CANCELLED',
      timedOut() ? 'The AI request timed out.' : 'The orchestration request was cancelled.'
    ));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      reject(new AppError(
        timedOut() ? 504 : 499,
        timedOut() ? 'ORCHESTRATOR_TIMEOUT' : 'ORCHESTRATION_CANCELLED',
        timedOut() ? 'The AI request timed out.' : 'The orchestration request was cancelled.'
      ));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    operation.then(
      (value) => { signal.removeEventListener('abort', onAbort); resolve(value); },
      (error: unknown) => { signal.removeEventListener('abort', onAbort); reject(error); }
    );
  });
}

function toPublicExecution(execution: OrchestrationExecution): PublicOrchestrationExecution {
  return {
    executionId: execution.executionId,
    requestId: execution.requestId,
    conversationId: execution.conversationId,
    capability: execution.capability,
    state: execution.state,
    startedAt: execution.startedAt,
    ...(execution.completedAt ? { completedAt: execution.completedAt } : {}),
    ...(execution.provider ? { provider: execution.provider } : {}),
    ...(execution.model ? { model: execution.model } : {}),
    fallbackUsed: execution.fallbackUsed,
    ...(execution.routing ? { routing: execution.routing } : {}),
    ...(execution.usage ? { usage: execution.usage } : {}),
    cost: execution.cost,
    ...(execution.latencyMs === undefined ? {} : { latencyMs: execution.latencyMs }),
    ...(execution.contextBudget ? { contextBudget: execution.contextBudget } : {})
  };
}

function normalizeUsage(value: unknown): OrchestrationUsage | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const usage = value as Record<string, unknown>;
  const fields = ['inputTokens', 'outputTokens', 'totalTokens', 'cachedTokens', 'reasoningTokens'] as const;
  const normalized = Object.fromEntries(fields.flatMap((field) =>
    typeof usage[field] === 'number' && Number.isFinite(usage[field]) && usage[field] >= 0
      ? [[field, usage[field]]]
      : []
  )) as OrchestrationUsage;
  return Object.keys(normalized).length ? normalized : undefined;
}

function normalizeContextBudget(value: unknown): OrchestrationContextBudget | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const budget = value as Record<string, unknown>;
  if (budget.estimator !== 'utf8-byte-upper-bound'
    || typeof budget.estimatedInputTokens !== 'number'
    || typeof budget.reservedOutputTokens !== 'number'
    || typeof budget.contextLimitTokens !== 'number'
    || typeof budget.historyMessageCount !== 'number'
    || typeof budget.memoryCount !== 'number') return undefined;
  return {
    estimator: budget.estimator,
    estimatedInputTokens: budget.estimatedInputTokens,
    reservedOutputTokens: budget.reservedOutputTokens,
    contextLimitTokens: budget.contextLimitTokens,
    historyMessageCount: budget.historyMessageCount,
    memoryCount: budget.memoryCount,
    historyReduced: budget.historyReduced === true,
    memoryReduced: budget.memoryReduced === true,
    modelContextLimitTokens: typeof budget.modelContextLimitTokens === 'number' ? budget.modelContextLimitTokens : null,
    modelOutputLimitTokens: typeof budget.modelOutputLimitTokens === 'number' ? budget.modelOutputLimitTokens : null
  };
}

function stringMetadata(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function isTerminal(state: OrchestrationState): boolean {
  return state === 'COMPLETED' || state === 'FAILED' || state === 'TIMEOUT' || state === 'CANCELLED';
}

function normalizeFailure(
  cause: unknown,
  stage: OrchestrationState,
  timedOut: boolean,
  cancelled: boolean
): { error: AppError; terminalState: 'FAILED' | 'TIMEOUT' | 'CANCELLED'; retryable: boolean; fallbackEligible: boolean } {
  if (timedOut || (cause instanceof AppError && cause.code === 'ORCHESTRATOR_TIMEOUT')) {
    return {
      error: new AppError(504, 'ORCHESTRATOR_TIMEOUT', 'The AI request timed out.'),
      terminalState: 'TIMEOUT',
      retryable: true,
      fallbackEligible: false
    };
  }
  if (cancelled || (cause instanceof AppError && cause.code === 'ORCHESTRATION_CANCELLED')) {
    return {
      error: new AppError(499, 'ORCHESTRATION_CANCELLED', 'The orchestration request was cancelled.'),
      terminalState: 'CANCELLED',
      retryable: false,
      fallbackEligible: false
    };
  }
  if (cause instanceof AppError && cause.code === 'CONVERSATION_CONTEXT_LIMIT') {
    return {
      error: new AppError(413, 'ORCHESTRATION_CONTEXT_BUDGET_EXCEEDED', 'The request exceeds the available context budget.'),
      terminalState: 'FAILED',
      retryable: false,
      fallbackEligible: false
    };
  }
  if (cause instanceof AppError && cause.code === 'CONVERSATION_IDEMPOTENCY_CONFLICT') {
    return {
      error: new AppError(409, 'ORCHESTRATION_IDEMPOTENCY_CONFLICT', 'The idempotency key was already used with different content.'),
      terminalState: 'FAILED',
      retryable: false,
      fallbackEligible: false
    };
  }
  if (cause instanceof ConversationError && cause.code === 'CONVERSATION_GENERATION_FAILED') {
    const providerCode = cause.failureCode;
    if (providerCode?.startsWith('PROMPT_')) {
      return { error: new AppError(400, 'ORCHESTRATION_PROMPT_ERROR', 'The configured prompt could not be prepared.'), terminalState: 'FAILED', retryable: false, fallbackEligible: false };
    }
    if (providerCode === 'LLM_ROUTING_CONFIGURATION_INVALID' || providerCode === 'LLM_MODEL_NOT_FOUND' || providerCode === 'LLM_PROVIDER_NOT_FOUND') {
      return { error: new AppError(503, 'ORCHESTRATION_ROUTING_ERROR', 'No eligible model route is available.'), terminalState: 'FAILED', retryable: false, fallbackEligible: false };
    }
    if (providerCode === 'LLM_TIMEOUT') {
      return { error: new AppError(504, 'ORCHESTRATION_PROVIDER_TIMEOUT', 'The selected AI provider timed out.'), terminalState: 'FAILED', retryable: true, fallbackEligible: true };
    }
    if (providerCode === 'LLM_CONTEXT_LIMIT_EXCEEDED' || providerCode === 'LLM_OUTPUT_LIMIT_EXCEEDED') {
      return { error: new AppError(413, 'ORCHESTRATION_CONTEXT_BUDGET_EXCEEDED', 'The request exceeds the selected model budget.'), terminalState: 'FAILED', retryable: false, fallbackEligible: false };
    }
    if (providerCode?.startsWith('Sequelize')) {
      return { error: new AppError(503, 'ORCHESTRATION_PERSISTENCE_ERROR', 'The orchestration result could not be persisted.'), terminalState: 'FAILED', retryable: true, fallbackEligible: false };
    }
    const transientProviderFailure = providerCode === 'LLM_PROVIDER_UNAVAILABLE' || providerCode === 'LLM_RATE_LIMITED';
    return {
      error: new AppError(503, 'ORCHESTRATION_PROVIDER_ERROR', 'The AI response could not be generated.'),
      terminalState: 'FAILED',
      retryable: transientProviderFailure,
      fallbackEligible: transientProviderFailure
    };
  }
  if (cause instanceof AppError) {
    return { error: cause, terminalState: 'FAILED', retryable: false, fallbackEligible: false };
  }
  void stage;
  return {
    error: new AppError(500, 'ORCHESTRATION_INTERNAL_ERROR', 'The orchestration request could not be completed.'),
    terminalState: 'FAILED',
    retryable: false,
    fallbackEligible: false
  };
}
