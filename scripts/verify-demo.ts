const targets = [
  ["registry", "http://localhost:3000/health"],
  ["policy", "http://localhost:3001/health"],
  ["evidence", "http://localhost:3002/health"],
  ["gateway", "http://localhost:3003/health"],
  ["telemetry", "http://localhost:3004/health"],
  ["console", "http://localhost:3005/health"],
  ["entries API", "http://localhost:3000/v1/entries"],
  ["coverage API", "http://localhost:3000/v1/coverage"],
  ["blind-spots API", "http://localhost:3000/v1/blind-spots"],
  ["evidence API", "http://localhost:3000/v1/evidence"],
] as const;

let failed = false;
for (const [name, url] of targets) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    console.log(`PASS ${name}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
if (failed) process.exitCode = 1;
