export const TASK_INTENT_CATEGORIES = [
  'CONVERSATION',
  'KNOWLEDGE',
  'RESEARCH',
  'CODING',
  'FILE_APPLICATION_OPERATIONS',
  'DATA_ANALYSIS',
  'WORKFLOW',
  'OTHER_UNKNOWN'
] as const;

export type TaskIntentCategory = typeof TASK_INTENT_CATEGORIES[number];
export type TaskInformationProvenance = 'EXPLICIT' | 'INFERRED';
export type TaskCapabilitySuggestion = 'LLM' | 'NEURAL_MODEL' | 'EMBEDDING' | 'UNKNOWN';
export type TaskRiskClassification = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'UNKNOWN';
export type TaskUnderstandingMethod = 'DETERMINISTIC' | 'MODEL_ASSISTED' | 'DETERMINISTIC_FALLBACK';
export type TaskContextReferenceType = 'CONVERSATION' | 'TASK' | 'FILE' | 'DOCUMENT' | 'OTHER';
export type TaskContextResolution = 'RESOLVED' | 'UNRESOLVED';

export interface TaskUnderstandingEntity {
  name: string;
  value: string;
  provenance: TaskInformationProvenance;
  evidence: string;
}

export type TaskConstraintType =
  | 'OUTPUT_FORMAT'
  | 'DEADLINE'
  | 'SCOPE'
  | 'TARGET_RESOURCE'
  | 'USER_RESTRICTION'
  | 'REQUIRED_CONFIRMATION'
  | 'MISSING_INFORMATION';

export interface TaskUnderstandingConstraint {
  type: TaskConstraintType;
  value: string | null;
  provenance: TaskInformationProvenance;
  evidence: string | null;
}

export interface TaskContextReference {
  type: TaskContextReferenceType;
  identifier: string | null;
  resolution: TaskContextResolution;
  provenance: TaskInformationProvenance;
  evidence: string;
}

export interface TaskUnderstandingOutcome {
  value: string | null;
  provenance: TaskInformationProvenance | 'UNKNOWN';
  evidence: string | null;
}

export type TaskUnderstandingWarning =
  | 'AMBIGUOUS_REQUEST'
  | 'UNRESOLVED_CONTEXT_REFERENCE'
  | 'SENSITIVE_ACTION_REQUIRES_CONFIRMATION'
  | 'CONFIDENCE_UNAVAILABLE'
  | 'MODEL_PROVIDER_ERROR'
  | 'MODEL_PROVIDER_TIMEOUT'
  | 'MODEL_OUTPUT_INVALID';

export interface TaskUnderstandingResult {
  schemaVersion: '1.0';
  requestId: string;
  intent: TaskIntentCategory;
  entities: TaskUnderstandingEntity[];
  constraints: TaskUnderstandingConstraint[];
  contextReferences: TaskContextReference[];
  requestedOutcome: TaskUnderstandingOutcome;
  suggestedCapability: TaskCapabilitySuggestion;
  clarificationRequired: boolean;
  clarificationQuestions: string[];
  riskClassification: TaskRiskClassification;
  confidence: number | null;
  understandingMethod: TaskUnderstandingMethod;
  warnings: TaskUnderstandingWarning[];
}
