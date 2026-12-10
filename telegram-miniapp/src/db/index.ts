import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { resolveDbUrl, logDbResolution } from './config';
import { dbSslOptions } from '@rabbitty/api/services/dbSsl';

// La URL se resuelve en `./config`: si falta en runtime desplegado lanza un
// error de configuración explícito en vez de dejar que `pg` caiga a localhost.
const resolved = resolveDbUrl(
  [
    ['CORE_DATABASE_URL', process.env.CORE_DATABASE_URL],
    ['RESTAURANT_DATABASE_URL', process.env.RESTAURANT_DATABASE_URL],
    ['DATABASE_URL', process.env.DATABASE_URL],
  ],
  'core',
);
logDbResolution('core', resolved);
const dbUrl = resolved.url;

export const pool = new Pool({
  connectionString: dbUrl,
  ssl: dbSslOptions(dbUrl),
  max: 3,
  idleTimeoutMillis: 20_000,
});

export const db = drizzle(pool, { schema });

// Las columnas de soporte las aplica el predeploy (sql-migrate).

/** De dónde salió la conexión (para `/api/health?config=1`, sin tocar la base). */
export const coreDbConfig = { source: resolved.source, missing: resolved.missing };
