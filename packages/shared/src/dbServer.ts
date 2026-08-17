import { PGlite } from "@electric-sql/pglite";
import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

let dbInstance: PGlite | null = null;
let serverInstance: ReturnType<typeof createServer> | null = null;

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

function splitSqlStatements(sql: string): string[] {
  const lines = sql.split("\n").map((l) => {
    const idx = l.indexOf("--");
    return idx >= 0 ? l.slice(0, idx) : l;
  });
  return lines
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function startDbServer(port = 3009): Promise<void> {
  if (serverInstance) return;

  const rootDir = findProjectRoot();
  const dataDir = join(rootDir, ".pglite_data");
  dbInstance = new PGlite(dataDir);

  // Run migrations BEFORE starting server listener
  console.log("[uacp/db-server] Applying database migrations...");
  try {
    await dbInstance.exec("CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());");
    const migrationsDir = join(rootDir, "db", "migrations");
    if (existsSync(migrationsDir)) {
      const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
      for (const file of files) {
        const safeFile = file.replace(/'/g, "''");
        const check = await dbInstance.query(`SELECT 1 FROM schema_migrations WHERE filename = '${safeFile}'`);
        if (check.rows.length === 0) {
          const sqlStr = readFileSync(join(migrationsDir, file), "utf8");
          const statements = splitSqlStatements(sqlStr);
          for (const st of statements) {
            await dbInstance.exec(st);
          }
          await dbInstance.exec(`INSERT INTO schema_migrations (filename) VALUES ('${safeFile}')`);
          console.log(`[uacp/db-server] Applied migration: ${file}`);
        }
      }
    }
    console.log("[uacp/db-server] Database migrations ready.");
  } catch (err) {
    console.warn("[uacp/db-server] Migration note:", err);
  }

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method === "POST" && req.url === "/query") {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", async () => {
        try {
          const parsed = JSON.parse(body || "{}");
          const text = typeof parsed.sql === "string" ? parsed.sql : parsed.text || parsed.sql?.text || "";
          const rawParams = Array.isArray(parsed.params) ? parsed.params : parsed.sql?.values || parsed.values || [];

          // Format parameters for PGlite WASM
          const params = rawParams.map((v: unknown) => {
            if (v && typeof v === "object" && "type" in v && (v as { type: string }).type === "Buffer" && "data" in v && Array.isArray((v as { data: unknown }).data)) {
              return new Uint8Array((v as { data: number[] }).data);
            }
            if (typeof v === "string" && (v.startsWith("\\x") || v.startsWith("x"))) {
              const hex = v.replace(/^\\?x/, "");
              if (/^[0-9a-fA-F]*$/.test(hex) && hex.length > 0 && hex.length % 2 === 0) {
                return new Uint8Array(Buffer.from(hex, "hex"));
              }
            }
            return v;
          });

          if (!dbInstance) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Database not initialized" }));
            return;
          }

          if ((!params || params.length === 0) && (text.includes(";") || text.toUpperCase().includes("CREATE TABLE") || text.toUpperCase().includes("ALTER TABLE"))) {
            const statements = splitSqlStatements(text);
            for (const st of statements) {
              await dbInstance.exec(st);
            }
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ rows: [], rowCount: 0, fields: [] }));
            return;
          }

          const queryRes = await dbInstance.query(text, params);
          
          // Format Uint8Array / Buffer results back into standard objects
          const rows = queryRes.rows.map((row: Record<string, unknown> | unknown) => {
            if (!row || typeof row !== "object") return row;
            const cleanRow: Record<string, unknown> = {};
            for (const [k, val] of Object.entries(row)) {
              if (val instanceof Uint8Array || Buffer.isBuffer(val)) {
                cleanRow[k] = Buffer.from(val);
              } else {
                cleanRow[k] = val;
              }
            }
            return cleanRow;
          });

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ rows, rowCount: queryRes.rows.length, fields: queryRes.fields }));
        } catch (err: unknown) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });
      return;
    }

    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  await new Promise<void>((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      serverInstance = server;
      console.log(`[uacp/db-server] Database HTTP server running on http://127.0.0.1:${port}`);
      resolve();
    });
  });
}
