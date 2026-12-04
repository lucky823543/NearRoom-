import {defineConfig} from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const remoteDbUrl = (
  process.env.SUPABASE_DB_URL ||
  process.env.DATABASE_URL ||
  ''
).trim();
const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const user = process.env.SQL_ADMIN_USER;
const password = process.env.SQL_ADMIN_PASSWORD;

if (!remoteDbUrl) {
  if (!sqlHost) {
    throw new Error('SUPABASE_DB_URL, DATABASE_URL, or SQL_HOST must be set in environment variables.');
  }
  if (!sqlDbName) {
    throw new Error('SQL_DB_NAME must be set in environment variables.');
  }
  if (!user) {
    throw new Error('SQL_ADMIN_USER must be set in environment variables.');
  }
  if (!password) {
    throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');
  }
}

function parseRemoteCredentials(rawUrl: string) {
  const parsed = new URL(rawUrl);
  const disableSsl =
    process.env.PGSSLMODE === 'disable' ||
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1';
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 5432,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, '') || 'postgres',
    ssl: disableSsl ? false : {rejectUnauthorized: false},
  };
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: remoteDbUrl
    ? parseRemoteCredentials(remoteDbUrl)
    : {
        host: sqlHost!,
        user: user!,
        password: password!,
        database: sqlDbName!,
        ssl: false,
      },
  verbose: true,
});
