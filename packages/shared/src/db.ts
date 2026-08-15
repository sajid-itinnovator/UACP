import pg from "pg";
import { startDbServer } from "./dbServer.js";

const { Pool } = pg;
let poolInstance: { end?: () => Promise<void> } | undefined = undefined;

const DB_SERVER_URL = process.env.DB_SERVER_URL || "http://127.0.0.1:3009";

function createHttpPool(): { query: (sql: string | { text: string; values?: unknown[] }, values?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number; fields: unknown[] }>; connect: () => Promise<{ query: (s: string | { text: string; values?: unknown[] }, v?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number; fields: unknown[] }>; release: () => void }>; end: () => Promise<void> } {
  const httpPool = {
    async query(sql: string | { text: string; values?: unknown[] }, values?: unknown[]) {
      const text = typeof sql === "string" ? sql : sql.text;
      let params = typeof sql === "string" ? values : sql.values;

      if (!params) params = [];

      const res = await fetch(`${DB_SERVER_URL}/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, params }),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as { error?: string };
        throw new Error(errJson.error || `DB Query failed with status ${res.status}`);
      }

      const json = (await res.json()) as { rows?: unknown[]; rowCount?: number; fields?: unknown[] };
      return {
        rows: json.rows || [],
        rowCount: json.rowCount || 0,
        fields: json.fields || [],
      };
    },
    async connect() {
      return {
        query: (s: string | { text: string; values?: unknown[] }, v?: unknown[]) => httpPool.query(s, v),
        release: () => {},
      };
    },
    async end() {
      // noop
    },
  };

  return httpPool;
}

/** Shared connection pool, created from DATABASE_URL or HTTP DB server fallback. */
export function getPool(): unknown {
  if (!poolInstance) {
    const connectionString = process.env["DATABASE_URL"];
    // Only use native pg Pool if DATABASE_URL is set to a real remote database
    if (connectionString && !connectionString.includes("5432") && !connectionString.includes("localhost") && !connectionString.includes("127.0.0.1")) {
      poolInstance = new Pool({ connectionString });
    } else {
      poolInstance = createHttpPool();
    }
  }
  return poolInstance;
}

export async function closePool(): Promise<void> {
  if (poolInstance) {
    if (typeof poolInstance.end === "function") {
      await poolInstance.end();
    }
    poolInstance = undefined;
  }
}

export type { Pool, PoolClient } from "pg";
