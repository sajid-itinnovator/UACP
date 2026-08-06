// Minimal, dependency-light migration runner for the demo. Not the schema
// versioning story for increment 1 (LLD §15.4 wants expand-contract
// migrations with tooling to match) — this just needs to get the DDL in
// db/migrations/*.sql onto a fresh Postgres in order, once each.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;

const __dirname = dirname(fileURLToPath(import.meta.url));

// Same local-only .env loading as vitest.setup.ts — CI sets DATABASE_URL
// directly, this is purely a local-dev convenience.
if (existsSync(join(__dirname, "..", ".env"))) {
  try {
    process.loadEnvFile(join(__dirname, "..", ".env"));
  } catch {
    // ignore — fall back to whatever is already in the environment
  }
}
const migrationsDir = join(__dirname, "migrations");

async function ensureMigrationsTable(client: pg.Client): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);
}

function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

async function status(client: pg.Client): Promise<void> {
  await ensureMigrationsTable(client);
  const { rows } = await client.query<{ filename: string }>(
    "SELECT filename FROM schema_migrations ORDER BY filename",
  );
  const applied = new Set(rows.map((r) => r.filename));
  for (const file of migrationFiles()) {
    console.log(`${applied.has(file) ? "[applied]" : "[pending]"} ${file}`);
  }
}

async function up(client: pg.Client): Promise<void> {
  await ensureMigrationsTable(client);
  const { rows } = await client.query<{ filename: string }>(
    "SELECT filename FROM schema_migrations",
  );
  const applied = new Set(rows.map((r) => r.filename));

  for (const file of migrationFiles()) {
    if (applied.has(file)) {
      console.log(`skip  ${file} (already applied)`);
      continue;
    }
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    console.log(`apply ${file}`);
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(`migration ${file} failed: ${(err as Error).message}`, { cause: err });
    }
  }
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? "up";
  const connectionString = process.env["DATABASE_URL"];
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set (see .env.example)");
  }

  const client = new Client({ connectionString });
  await client.connect();
  try {
    if (command === "status") {
      await status(client);
    } else if (command === "up") {
      await up(client);
    } else {
      throw new Error(`unknown command: ${command} (expected "up" or "status")`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
