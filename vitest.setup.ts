// Loads .env for local test runs. CI sets DATABASE_URL directly on the
// environment instead, so a missing .env here is fine.
import { loadEnv } from "@uacp/shared";

loadEnv();
