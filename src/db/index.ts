import {drizzle} from 'drizzle-orm/node-postgres';
import {Pool} from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isSqlConfigured(): boolean {
  return Boolean(
    (process.env.SUPABASE_DB_URL && process.env.SUPABASE_DB_URL.trim()) ||
      (process.env.DATABASE_URL && process.env.DATABASE_URL.trim()) ||
      (process.env.SQL_HOST && process.env.SQL_HOST.trim())
  );
}

function buildRemotePostgresPoolConfig(rawUrl: string) {
  const parsed = new URL(rawUrl);
  const disableSsl =
    process.env.PGSSLMODE === 'disable' ||
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1';
  const dbName = parsed.pathname.replace(/^\//, '') || 'postgres';

  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 5432,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: dbName,
    ssl: disableSsl ? false : {rejectUnauthorized: false},
    max: 10,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 30000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionUrl = (
      process.env.SUPABASE_DB_URL ||
      process.env.DATABASE_URL ||
      ''
    ).trim();

    if (connectionUrl) {
      global._postgresPool = new Pool(buildRemotePostgresPoolConfig(connectionUrl));
    } else {
      global._postgresPool = new Pool({
        host: process.env.SQL_HOST,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
        max: 10,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 30000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.warn('Idle SQL pool client recycled after error:', err.message);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, {schema});

const TRANSIENT_SQL_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (Cloud SQL waking from scale-to-zero)
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '53300', // too_many_connections
  '40001', // serialization_failure
  '40P01', // deadlock_detected
]);

function extractErrorChain(error: unknown): Array<{code?: string; message?: string}> {
  const chain: Array<{code?: string; message?: string}> = [];
  let current: unknown = error;
  let depth = 0;
  while (current && typeof current === 'object' && depth < 5) {
    const rec = current as {code?: unknown; message?: unknown; cause?: unknown};
    chain.push({
      code: typeof rec.code === 'string' ? rec.code : undefined,
      message: typeof rec.message === 'string' ? rec.message : undefined,
    });
    current = rec.cause;
    depth += 1;
  }
  return chain;
}

export function isTransientSqlError(error: unknown): boolean {
  const chain = extractErrorChain(error);
  for (const item of chain) {
    if (item.code && TRANSIENT_SQL_CODES.has(item.code)) {
      return true;
    }
    if (item.message) {
      const msg = item.message.toLowerCase();
      if (
        msg.includes('connection terminated') ||
        msg.includes('timeout exceeded') ||
        msg.includes('connection timeout') ||
        msg.includes('terminating connection') ||
        msg.includes('cannot connect now') ||
        msg.includes('the database system is starting up') ||
        msg.includes('socket hang up') ||
        msg.includes('client has encountered a connection error') ||
        msg.includes('econnreset') ||
        msg.includes('etimedout')
      ) {
        return true;
      }
    }
  }
  return false;
}

export function formatSqlError(error: unknown): string {
  const chain = extractErrorChain(error);
  const root = chain[chain.length - 1] || chain[0];
  const code = chain.find((c) => c.code)?.code;
  const msg = root?.message || (error instanceof Error ? error.message : String(error));
  return code ? `[${code}] ${msg}` : msg;
}

export async function withSqlRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts && isTransientSqlError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}
