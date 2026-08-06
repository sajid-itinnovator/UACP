// Loads .env for local test runs using Node's built-in loader (no extra
// dependency). CI sets DATABASE_URL directly on the environment instead, so
// a missing .env here is fine.
import { existsSync } from "node:fs";

if (existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch {
    // Node < 20.6 without loadEnvFile, or a malformed file — fall back to
    // whatever is already in the environment.
  }
}
