import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Loads .env for local dev convenience (CI sets DATABASE_URL directly on
 * the environment instead). Walks upward from `startDir` looking for it,
 * because npm workspace scripts (`npm run x --workspace=services/registry`)
 * run with cwd set to the *package* directory, not the repo root — a fixed
 * relative path would only work from one of the two. Safe to call more
 * than once; a no-op if no .env is found within a few levels up.
 */
export function loadEnv(startDir: string = process.cwd()): void {
  let dir = startDir;
  for (let i = 0; i < 6; i++) {
    const candidate = join(dir, ".env");
    if (existsSync(candidate)) {
      try {
        process.loadEnvFile(candidate);
      } catch {
        // Node < 20.6 without loadEnvFile, or a malformed file — fall back
        // to whatever is already in the environment.
      }
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) return; // reached filesystem root
    dir = parent;
  }
}
