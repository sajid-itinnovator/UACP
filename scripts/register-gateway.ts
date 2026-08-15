// Interactive CLI tool to add and probe new gateways in UACP
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const configPath = resolve(root, "..", "config", "gateways.json");

interface GatewayConfig {
  id: string;
  displayName: string;
  type: "openai-compatible";
  baseUrl: string;
  apiKeyEnv: string;
  defaultModel: string;
}

interface ConfigFile {
  gateways: GatewayConfig[];
}

function printUsage(): void {
  console.log(`
UACP Gateway Registration CLI
=============================

Usage:
  npx tsx scripts/register-gateway.ts <id> <displayName> <baseUrl> <apiKeyEnv> <defaultModel>

Example:
  npx tsx scripts/register-gateway.ts groq "Groq Cloud" https://api.groq.com/openai GROQ_API_KEY llama-3.3-70b-versatile
  npx tsx scripts/register-gateway.ts ollama "Ollama Local" http://localhost:11434 OLLAMA_API_KEY qwen2.5:72b
`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length < 5) {
    printUsage();
    process.exit(1);
  }

  const [id, displayName, baseUrl, apiKeyEnv, defaultModel] = args;

  if (!existsSync(configPath)) {
    writeFileSync(configPath, JSON.stringify({ gateways: [] }, null, 2), "utf8");
  }

  const raw = JSON.parse(readFileSync(configPath, "utf8")) as ConfigFile;
  const existingIdx = raw.gateways.findIndex(g => g.id === id);

  const newGw: GatewayConfig = {
    id,
    displayName,
    type: "openai-compatible",
    baseUrl: baseUrl.replace(/\/+$/, ""),
    apiKeyEnv,
    defaultModel,
  };

  if (existingIdx >= 0) {
    raw.gateways[existingIdx] = newGw;
    console.log(`Updated existing gateway "${id}" in ${configPath}`);
  } else {
    raw.gateways.push(newGw);
    console.log(`Added new gateway "${id}" to ${configPath}`);
  }

  writeFileSync(configPath, JSON.stringify(raw, null, 2), "utf8");

  console.log("\nProbing gateway endpoint...");
  const apiKey = process.env[apiKeyEnv] || "test-key";
  try {
    const res = await fetch(`${newGw.baseUrl}/v1/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    console.log(`Endpoint probe: HTTP ${res.status} (${res.statusText})`);
  } catch (error) {
    console.log(`Endpoint probe note: ${error instanceof Error ? error.message : String(error)}`);
  }

  console.log(`
Gateway registered successfully!
Ensure "${apiKeyEnv}" is set in your .env file, then restart UACP services:
  npm run start
`);
}

void main();
