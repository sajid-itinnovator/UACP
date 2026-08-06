import pg from "pg";

const { Pool } = pg;

// node-postgres returns timestamptz columns as JS Date objects by default.
// When a caller needs the RFC 3339 string form (LLD §2.2: "Time: RFC 3339
// UTC everywhere, always with millisecond precision"), convert explicitly
// with `date.toISOString()` at the point of use rather than overriding the
// driver's parsing globally — Postgres's own text rendering of a
// timestamptz is not RFC 3339 ("2026-08-05 14:02:11.442+00", not
// "2026-08-05T14:02:11.442Z"), so a blanket override would be a trap for
// the next reader. See packages/evidence/src/chain.ts's `toIso` for the
// pattern this package's own hash chain relies on.
let pool: pg.Pool | undefined;

/** Shared connection pool, lazily created from DATABASE_URL. */
export function getPool(): pg.Pool {
  if (!pool) {
    const connectionString = process.env["DATABASE_URL"];
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set (see .env.example)");
    }
    pool = new Pool({ connectionString });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

export type { Pool, PoolClient } from "pg";
