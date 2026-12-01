import type { Sequelize } from 'sequelize';

import { Conversation } from './conversation.model.js';
import { Message } from './message.model.js';
import { Memory } from './memory.model.js';
import { MemoryEmbedding } from './memory-embedding.model.js';
import { Project } from './project.model.js';
import { Task } from './task.model.js';
import { User } from './user.model.js';
import { KnowledgeSourceModel } from './knowledge-source.model.js';
import { KnowledgeDocumentModel } from './knowledge-document.model.js';
import { KnowledgeDocumentVersionModel } from './knowledge-document-version.model.js';
import { KnowledgeDocumentChunk } from './knowledge-document-chunk.model.js';
import { AuthorizationPolicyModel } from './authorization-policy.model.js';
import { AuthorizationGrantModel } from './authorization-grant.model.js';
import { AuthorizationApprovalModel } from './authorization-approval.model.js';
import { AuthorizationAuditModel } from './authorization-audit.model.js';
import { AgentExecutionModel } from './agent-execution.model.js';
import { AgentExecutionStepModel } from './agent-execution-step.model.js';
import { AgentExecutionEventModel } from './agent-execution-event.model.js';
import { AgentExecutionApprovalModel } from './agent-execution-approval.model.js';
import { AgentCatalogDefinitionModel } from './agent-catalog-definition.model.js';
import { AgentCatalogVersionModel } from './agent-catalog-version.model.js';
import { AgentCatalogCapabilityModel } from './agent-catalog-capability.model.js';
import { AgentCatalogCapabilityPermissionModel } from './agent-catalog-capability-permission.model.js';
import { AgentCatalogEventModel } from './agent-catalog-event.model.js';
import { MultiAgentRunModel } from './multi-agent-run.model.js';
import { MultiAgentRunStepModel } from './multi-agent-run-step.model.js';
import { MultiAgentRunEventModel } from './multi-agent-run-event.model.js';

export interface DatabaseModels {
  User: typeof User;
  Project: typeof Project;
  Conversation: typeof Conversation;
  Message: typeof Message;
  Memory: typeof Memory;
  MemoryEmbedding: typeof MemoryEmbedding;
  Task: typeof Task;
  KnowledgeSource: typeof KnowledgeSourceModel;
  KnowledgeDocument: typeof KnowledgeDocumentModel;
  KnowledgeDocumentVersion: typeof KnowledgeDocumentVersionModel;
  KnowledgeDocumentChunk: typeof KnowledgeDocumentChunk;
  AuthorizationPolicy: typeof AuthorizationPolicyModel;
  AuthorizationGrant: typeof AuthorizationGrantModel;
  AuthorizationApproval: typeof AuthorizationApprovalModel;
  AuthorizationAudit: typeof AuthorizationAuditModel;
  AgentExecution: typeof AgentExecutionModel;
  AgentExecutionStep: typeof AgentExecutionStepModel;
  AgentExecutionEvent: typeof AgentExecutionEventModel;
  AgentExecutionApproval: typeof AgentExecutionApprovalModel;
  AgentCatalogDefinition: typeof AgentCatalogDefinitionModel;
  AgentCatalogVersion: typeof AgentCatalogVersionModel;
  AgentCatalogCapability: typeof AgentCatalogCapabilityModel;
  AgentCatalogCapabilityPermission: typeof AgentCatalogCapabilityPermissionModel;
  AgentCatalogEvent: typeof AgentCatalogEventModel;
  MultiAgentRun: typeof MultiAgentRunModel;
  MultiAgentRunStep: typeof MultiAgentRunStepModel;
  MultiAgentRunEvent: typeof MultiAgentRunEventModel;
}

export interface ModelRegistry extends DatabaseModels {
  sequelize: Sequelize;
}

export function registerModels(sequelize: Sequelize): ModelRegistry {
  User.initialize(sequelize);
  Project.initialize(sequelize);
  Conversation.initialize(sequelize);
  Message.initialize(sequelize);
  Memory.initialize(sequelize);
  MemoryEmbedding.initialize(sequelize);
  Task.initialize(sequelize);
  KnowledgeSourceModel.initialize(sequelize);
  KnowledgeDocumentModel.initialize(sequelize);
  KnowledgeDocumentVersionModel.initialize(sequelize);
  KnowledgeDocumentChunk.initialize(sequelize);
  AuthorizationPolicyModel.initialize(sequelize);
  AuthorizationGrantModel.initialize(sequelize);
  AuthorizationApprovalModel.initialize(sequelize);
  AuthorizationAuditModel.initialize(sequelize);
  AgentExecutionModel.initialize(sequelize);
  AgentExecutionStepModel.initialize(sequelize);
  AgentExecutionEventModel.initialize(sequelize);
  AgentExecutionApprovalModel.initialize(sequelize);
  AgentCatalogDefinitionModel.initialize(sequelize);
  AgentCatalogVersionModel.initialize(sequelize);
  AgentCatalogCapabilityModel.initialize(sequelize);
  AgentCatalogCapabilityPermissionModel.initialize(sequelize);
  AgentCatalogEventModel.initialize(sequelize);
  MultiAgentRunModel.initialize(sequelize);
  MultiAgentRunStepModel.initialize(sequelize);
  MultiAgentRunEventModel.initialize(sequelize);

  User.hasMany(Project, { foreignKey: 'ownerId', as: 'projects' });
  Project.belongsTo(User, { foreignKey: 'ownerId', as: 'owner' });

  User.hasMany(Conversation, { foreignKey: 'userId', as: 'conversations' });
  Conversation.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  Project.hasMany(Conversation, { foreignKey: 'projectId', as: 'conversations' });
  Conversation.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

  Conversation.hasMany(Message, { foreignKey: 'conversationId', as: 'messages' });
  Message.belongsTo(Conversation, { foreignKey: 'conversationId', as: 'conversation' });

  User.hasMany(Message, { foreignKey: 'userId', as: 'messages' });
  Message.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  User.hasMany(Memory, { foreignKey: 'userId', as: 'memories' });
  Memory.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  Project.hasMany(Memory, { foreignKey: 'projectId', as: 'memories' });
  Memory.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

  Conversation.hasMany(Memory, { foreignKey: 'conversationId', as: 'memories' });
  Memory.belongsTo(Conversation, { foreignKey: 'conversationId', as: 'conversation' });

  Memory.hasMany(MemoryEmbedding, { foreignKey: 'memoryId', as: 'embeddings' });
  MemoryEmbedding.belongsTo(Memory, { foreignKey: 'memoryId', as: 'memory' });
  User.hasMany(MemoryEmbedding, { foreignKey: 'userId', as: 'memoryEmbeddings' });
  MemoryEmbedding.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  User.hasMany(Task, { foreignKey: 'userId', as: 'tasks' });
  Task.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  Project.hasMany(Task, { foreignKey: 'projectId', as: 'tasks' });
  Task.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

  Conversation.hasMany(Task, { foreignKey: 'conversationId', as: 'tasks' });
  Task.belongsTo(Conversation, { foreignKey: 'conversationId', as: 'conversation' });
  KnowledgeSourceModel.hasMany(KnowledgeDocumentModel, { foreignKey: 'sourceId', as: 'documents' });
  KnowledgeDocumentModel.belongsTo(KnowledgeSourceModel, { foreignKey: 'sourceId', as: 'source' });
  KnowledgeDocumentModel.hasMany(KnowledgeDocumentVersionModel, { foreignKey: 'documentId', as: 'versions' });
  KnowledgeDocumentVersionModel.belongsTo(KnowledgeDocumentModel, { foreignKey: 'documentId', as: 'document' });
  KnowledgeDocumentModel.hasMany(KnowledgeDocumentChunk, { foreignKey: 'documentId', as: 'chunks' });
  KnowledgeDocumentChunk.belongsTo(KnowledgeDocumentModel, { foreignKey: 'documentId', as: 'document' });
  KnowledgeDocumentVersionModel.hasMany(KnowledgeDocumentChunk, { foreignKey: 'documentVersionId', as: 'chunks' });
  KnowledgeDocumentChunk.belongsTo(KnowledgeDocumentVersionModel, { foreignKey: 'documentVersionId', as: 'documentVersion' });
  User.hasMany(AgentExecutionModel, { foreignKey: 'requesterPrincipalId', as: 'agentExecutions' });
  AgentExecutionModel.belongsTo(User, { foreignKey: 'requesterPrincipalId', as: 'requester' });
  AgentExecutionModel.hasMany(AgentExecutionStepModel, { foreignKey: 'executionId', as: 'steps' });
  AgentExecutionStepModel.belongsTo(AgentExecutionModel, { foreignKey: 'executionId', as: 'execution' });
  AgentExecutionModel.hasMany(AgentExecutionEventModel, { foreignKey: 'executionId', as: 'events' });
  AgentExecutionEventModel.belongsTo(AgentExecutionModel, { foreignKey: 'executionId', as: 'execution' });
  AgentExecutionModel.hasMany(AgentExecutionApprovalModel, { foreignKey: 'executionId', as: 'approvals' });
  AgentExecutionApprovalModel.belongsTo(AgentExecutionModel, { foreignKey: 'executionId', as: 'execution' });
  AuthorizationApprovalModel.hasOne(AgentExecutionApprovalModel, { foreignKey: 'approvalId', as: 'executionApproval' });
  AgentExecutionApprovalModel.belongsTo(AuthorizationApprovalModel, { foreignKey: 'approvalId', as: 'approval' });
  AgentCatalogDefinitionModel.hasMany(AgentCatalogVersionModel, { foreignKey: 'catalogAgentId', as: 'versions' });
  AgentCatalogVersionModel.belongsTo(AgentCatalogDefinitionModel, { foreignKey: 'catalogAgentId', as: 'definition' });
  AgentCatalogVersionModel.hasMany(AgentCatalogCapabilityModel, { foreignKey: 'agentVersionId', as: 'capabilities' });
  AgentCatalogCapabilityModel.belongsTo(AgentCatalogVersionModel, { foreignKey: 'agentVersionId', as: 'version' });
  AgentCatalogCapabilityModel.hasMany(AgentCatalogCapabilityPermissionModel, {
    foreignKey: 'agentCapabilityId',
    as: 'permissions'
  });
  AgentCatalogCapabilityPermissionModel.belongsTo(AgentCatalogCapabilityModel, {
    foreignKey: 'agentCapabilityId',
    as: 'capability'
  });
  AgentCatalogDefinitionModel.hasMany(AgentCatalogEventModel, { foreignKey: 'catalogAgentId', as: 'catalogEvents' });
  AgentCatalogEventModel.belongsTo(AgentCatalogDefinitionModel, { foreignKey: 'catalogAgentId', as: 'definition' });
  AgentCatalogVersionModel.hasMany(AgentCatalogEventModel, { foreignKey: 'agentVersionId', as: 'catalogEvents' });
  AgentCatalogEventModel.belongsTo(AgentCatalogVersionModel, { foreignKey: 'agentVersionId', as: 'catalogVersion' });
  User.hasMany(MultiAgentRunModel, { foreignKey: 'requesterPrincipalId', as: 'multiAgentRuns' });
  MultiAgentRunModel.belongsTo(User, { foreignKey: 'requesterPrincipalId', as: 'requester' });
  MultiAgentRunModel.hasMany(MultiAgentRunStepModel, { foreignKey: 'runId', as: 'steps' });
  MultiAgentRunStepModel.belongsTo(MultiAgentRunModel, { foreignKey: 'runId', as: 'run' });
  MultiAgentRunModel.hasMany(MultiAgentRunEventModel, { foreignKey: 'runId', as: 'events' });
  MultiAgentRunEventModel.belongsTo(MultiAgentRunModel, { foreignKey: 'runId', as: 'run' });

  return {
    sequelize,
    User,
    Project,
    Conversation,
    Message,
    Memory,
    MemoryEmbedding,
    Task,
    KnowledgeSource: KnowledgeSourceModel,
    KnowledgeDocument: KnowledgeDocumentModel,
    KnowledgeDocumentVersion: KnowledgeDocumentVersionModel,
    KnowledgeDocumentChunk,
    AuthorizationPolicy: AuthorizationPolicyModel,
    AuthorizationGrant: AuthorizationGrantModel,
    AuthorizationApproval: AuthorizationApprovalModel,
    AuthorizationAudit: AuthorizationAuditModel,
    AgentExecution: AgentExecutionModel,
    AgentExecutionStep: AgentExecutionStepModel,
    AgentExecutionEvent: AgentExecutionEventModel,
    AgentExecutionApproval: AgentExecutionApprovalModel,
    AgentCatalogDefinition: AgentCatalogDefinitionModel,
    AgentCatalogVersion: AgentCatalogVersionModel,
    AgentCatalogCapability: AgentCatalogCapabilityModel,
    AgentCatalogCapabilityPermission: AgentCatalogCapabilityPermissionModel,
    AgentCatalogEvent: AgentCatalogEventModel,
    MultiAgentRun: MultiAgentRunModel,
    MultiAgentRunStep: MultiAgentRunStepModel,
    MultiAgentRunEvent: MultiAgentRunEventModel
  };
}

export {
  Conversation, Memory, MemoryEmbedding, Message, Project, Task, User,
  KnowledgeSourceModel, KnowledgeDocumentModel, KnowledgeDocumentVersionModel, KnowledgeDocumentChunk,
  AuthorizationPolicyModel, AuthorizationGrantModel, AuthorizationApprovalModel, AuthorizationAuditModel,
  AgentExecutionModel, AgentExecutionStepModel, AgentExecutionEventModel, AgentExecutionApprovalModel,
  AgentCatalogDefinitionModel, AgentCatalogVersionModel, AgentCatalogCapabilityModel,
  AgentCatalogCapabilityPermissionModel, AgentCatalogEventModel,
  MultiAgentRunModel, MultiAgentRunStepModel, MultiAgentRunEventModel
};
