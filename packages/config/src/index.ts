export type EnvName = 'development' | 'test' | 'production';

export interface BaseConfig {
  nodeEnv: EnvName;
  port: number;
  host: string;
  logLevel: string;
  databaseUrl: string;
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
  dbPassword: string;
  dbSsl: boolean;
  dbPoolMin: number;
  dbPoolMax: number;
  dbPoolAcquire: number;
  dbPoolIdle: number;
  ragEnabled: boolean;
  ragMaxTopK: number;
  ragDefaultTopK: number;
  ragScoreThreshold: number;
  ragMaxContextChars: number;
  ragMaxResults: number;
  ragMaxDocumentSize: number;
  ragRetrievalTimeoutMs: number;
  knowledgeMaxProcessingBytes: number;
  knowledgeMaxTextChars: number;
  knowledgeMaxChunks: number;
  knowledgeMaxChunkChars: number;
  knowledgeChunkOverlapChars: number;
  knowledgeMaxMetadataBytes: number;
  knowledgeMaxJsonDepth: number;
  knowledgeMaxJsonArrayItems: number;
  knowledgeMaxCsvRows: number;
  knowledgeMaxCsvColumns: number;
  knowledgeProcessingTimeoutMs: number;
  redisUrl: string;
  redisHost: string;
  redisPort: number;
  redisRequired: boolean;
  aiEngineUrl: string;
  jwtSecret: string;
}

function getEnvBoolean(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
}

function getStrictEnvBoolean(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  if (['true', '1', 'yes', 'on'].includes(value.toLowerCase())) return true;
  if (['false', '0', 'no', 'off'].includes(value.toLowerCase())) return false;
  throw new Error(`Environment variable ${name} must be a boolean.`);
}

function buildDatabaseUrl(databaseName = process.env.DB_NAME ?? 'aios'): string {
  const host = process.env.DB_HOST ?? 'localhost';
  const port = process.env.DB_PORT ?? '5432';
  const user = process.env.DB_USER ?? 'aios';
  const password = process.env.DB_PASSWORD ?? '';
  const credentials = password ? `${user}:${encodeURIComponent(password)}@` : `${user}@`;
  const ssl = getEnvBoolean('DB_SSL', false);
  const query = ssl ? '?sslmode=require' : '';
  return `postgres://${credentials}${host}:${port}/${databaseName}${query}`;
}

function buildRedisUrl(): string {
  const host = process.env.REDIS_HOST ?? 'localhost';
  const port = process.env.REDIS_PORT ?? '6379';
  return `redis://${host}:${port}`;
}

export interface AiEngineConfig {
  pythonEnv: EnvName;
  aiEnginePort: number;
  modelDirectory: string;
  logLevel: string;
  llmProvider: string;
  embeddingProvider: string;
}

export interface AppConfig {
  backend: BaseConfig;
  aiEngine: AiEngineConfig;
}

function getEnvNumber(name: string, fallback?: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing required environment variable: ${name}`);
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Environment variable ${name} must be a valid number`);
  }
  return parsed;
}

function getEnvString(name: string, fallback?: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function getConfig(): AppConfig {
  const nodeEnv = (process.env.NODE_ENV ?? 'development') as EnvName;
  const ragMaxTopK = getBoundedInteger('RAG_MAX_TOP_K', 20, 1, 100);
  const ragDefaultTopK = getBoundedInteger('RAG_DEFAULT_TOP_K', 5, 1, 100);
  if (ragDefaultTopK > ragMaxTopK) {
    throw new Error('RAG_DEFAULT_TOP_K must not exceed RAG_MAX_TOP_K.');
  }
  const knowledgeMaxChunkChars = getBoundedInteger('KNOWLEDGE_MAX_CHUNK_CHARS', 4000, 128, 20000);
  const knowledgeChunkOverlapChars = getBoundedInteger('KNOWLEDGE_CHUNK_OVERLAP_CHARS', 400, 0, 10000);
  if (knowledgeChunkOverlapChars > knowledgeMaxChunkChars) {
    throw new Error('KNOWLEDGE_CHUNK_OVERLAP_CHARS must not exceed KNOWLEDGE_MAX_CHUNK_CHARS.');
  }
  const databaseName = nodeEnv === 'test'
    ? getEnvString('DB_TEST_NAME', 'aios_test')
    : getEnvString('DB_NAME', 'aios');
  const backend: BaseConfig = {
    nodeEnv,
    port: getEnvNumber('PORT', 3000),
    host: getEnvString('HOST', '0.0.0.0'),
    logLevel: getEnvString('LOG_LEVEL', 'info'),
    databaseUrl: getEnvString('DATABASE_URL', buildDatabaseUrl(databaseName)),
    dbHost: getEnvString('DB_HOST', 'localhost'),
    dbPort: getEnvNumber('DB_PORT', 5432),
    dbName: databaseName,
    dbUser: getEnvString('DB_USER', 'aios'),
    dbPassword: getEnvString('DB_PASSWORD', ''),
    dbSsl: getEnvBoolean('DB_SSL', false),
    dbPoolMin: getEnvNumber('DB_POOL_MIN', 0),
    dbPoolMax: getEnvNumber('DB_POOL_MAX', 10),
    dbPoolAcquire: getEnvNumber('DB_POOL_ACQUIRE', 30000),
    dbPoolIdle: getEnvNumber('DB_POOL_IDLE', 10000),
    ragEnabled: getStrictEnvBoolean('RAG_ENABLED', false),
    ragMaxTopK,
    ragDefaultTopK,
    ragScoreThreshold: getBoundedNumber('RAG_SCORE_THRESHOLD', 0, 0, 1),
    ragMaxContextChars: getBoundedInteger('RAG_MAX_CONTEXT_CHARS', 12000, 1, 100000),
    ragMaxResults: getBoundedInteger('RAG_MAX_RESULTS', 50, 1, 200),
    ragMaxDocumentSize: getBoundedInteger('RAG_MAX_DOCUMENT_SIZE', 10485760, 1, 104857600),
    ragRetrievalTimeoutMs: getBoundedInteger('RAG_RETRIEVAL_TIMEOUT_MS', 5000, 1, 120000),
    knowledgeMaxProcessingBytes: getBoundedInteger('KNOWLEDGE_MAX_PROCESSING_BYTES', 10485760, 1, 104857600),
    knowledgeMaxTextChars: getBoundedInteger('KNOWLEDGE_MAX_TEXT_CHARS', 500000, 1, 2000000),
    knowledgeMaxChunks: getBoundedInteger('KNOWLEDGE_MAX_CHUNKS', 5000, 1, 20000),
    knowledgeMaxChunkChars,
    knowledgeChunkOverlapChars,
    knowledgeMaxMetadataBytes: getBoundedInteger('KNOWLEDGE_MAX_METADATA_BYTES', 16384, 256, 65536),
    knowledgeMaxJsonDepth: getBoundedInteger('KNOWLEDGE_MAX_JSON_DEPTH', 20, 1, 64),
    knowledgeMaxJsonArrayItems: getBoundedInteger('KNOWLEDGE_MAX_JSON_ARRAY_ITEMS', 10000, 1, 100000),
    knowledgeMaxCsvRows: getBoundedInteger('KNOWLEDGE_MAX_CSV_ROWS', 100000, 1, 500000),
    knowledgeMaxCsvColumns: getBoundedInteger('KNOWLEDGE_MAX_CSV_COLUMNS', 200, 1, 1000),
    knowledgeProcessingTimeoutMs: getBoundedInteger('KNOWLEDGE_PROCESSING_TIMEOUT_MS', 30000, 1, 120000),
    redisUrl: getEnvString('REDIS_URL', buildRedisUrl()),
    redisHost: getEnvString('REDIS_HOST', 'localhost'),
    redisPort: getEnvNumber('REDIS_PORT', 6379),
    redisRequired: getEnvBoolean('REDIS_REQUIRED', false),
    aiEngineUrl: getEnvString('AI_ENGINE_URL', 'http://localhost:8000'),
    jwtSecret: getEnvString('JWT_SECRET', 'local-dev-secret-change-me')
  };

  const aiEngine: AiEngineConfig = {
    pythonEnv: (process.env.PYTHON_ENV ?? 'development') as EnvName,
    aiEnginePort: getEnvNumber('AI_ENGINE_PORT', 8000),
    modelDirectory: getEnvString('MODEL_DIRECTORY', './models'),
    logLevel: getEnvString('AI_ENGINE_LOG_LEVEL', 'info'),
    llmProvider: getEnvString('LLM_PROVIDER', 'openai'),
    embeddingProvider: getEnvString('EMBEDDING_PROVIDER', 'openai')
  };

  return { backend, aiEngine };
}

function getBoundedNumber(name: string, fallback: number, minimum: number, maximum: number): number {
  const value = getEnvNumber(name, fallback);
  if (value < minimum || value > maximum) {
    throw new Error(`Environment variable ${name} must be between ${minimum} and ${maximum}.`);
  }
  return value;
}

function getBoundedInteger(name: string, fallback: number, minimum: number, maximum: number): number {
  const value = getBoundedNumber(name, fallback, minimum, maximum);
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Environment variable ${name} must be a safe integer.`);
  }
  return value;
}

export function validateConfig(): AppConfig {
  return getConfig();
}
