import { PGlite } from "@electric-sql/pglite";
// @ts-expect-error PGliteServer exports
import { PGliteServer } from "@electric-sql/pglite/server";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createConnection } from "node:net";

let serverInstance: unknown = null;

function findProjectRoot(): string {
  let curr = process.cwd();
  for (let i = 0; i < 5; i++) {
    if (existsSync(join(curr, "db", "migrations"))) {
      return curr;
    }
    curr = join(curr, "..");
  }
  return process.cwd();
}

function isPortListening(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host, timeout: 500 }, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

export async function ensurePostgresServer(port = 5432): Promise<void> {
  if (serverInstance) return;

  const alreadyRunning = await isPortListening(port);
  if (alreadyRunning) {
    console.log(`[uacp/pglite-server] Postgres server already listening on 127.0.0.1:${port}`);
    return;
  }

  const rootDir = findProjectRoot();
  const dataDir = join(rootDir, ".pglite_data");
  const db = new PGlite(dataDir);

  try {
    const server = new PGliteServer(db);
    await server.listen(port);
    serverInstance = server;
    console.log(`[uacp/pglite-server] Embedded Postgres server listening on 127.0.0.1:${port}`);

    // Run database migrations once on startup
    await db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());");
    const migrationsDir = join(rootDir, "db", "migrations");
    if (existsSync(migrationsDir)) {
      const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
      for (const file of files) {
        const check = await db.query("SELECT 1 FROM schema_migrations WHERE filename = $1", [file]);
        if (check.rows.length === 0) {
          const sqlStr = readFileSync(join(migrationsDir, file), "utf8");
          await db.exec(sqlStr);
          await db.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
          console.log(`[uacp/pglite-server] Applied migration: ${file}`);
        }
      }
    }
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "code" in err && err.code === "EADDRINUSE") {
      console.log(`[uacp/pglite-server] Port ${port} is already in use.`);
    } else {
      console.warn(`[uacp/pglite-server] Could not start embedded Postgres server:`, err);
    }
  }
}
