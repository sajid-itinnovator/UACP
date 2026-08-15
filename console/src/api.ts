// API Client for UACP Console
// Provides typed access to all 5 backend services

import type {
  RegistryEntry,
  Finding,
  BlindSpot,
  Coverage,
  EvidenceRecord,
  VerificationResult,
  PolicyBundle,
  PolicyDeployment,
  CompileResult,
  TelemetrySpan,
  TraceWaterfallSpan,
  ToolCallRequest,
  ToolCallResponse,
  ApiResponse,
  ServiceHealth,
  ConnectionStatus,
  SearchResult,
  EvalResult,
  TimeSeriesPoint,
  LlmHealth,
  GatewaySummary,
  GatewayHealth,
  TraceSummary,
  RealTraceSpan,
  ProcessMetrics,
} from './types.js';

const API_BASE = {
  registry: '/api/registry',
  policy: '/api/policy',
  evidence: '/api/evidence',
  gateway: '/api/gateway',
  telemetry: '/api/telemetry',
  litellm: '/api/litellm',
  modelGateway: '/api/model-gateway',
};

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public endpoint: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');
    throw new ApiError(
      `API ${response.status}: ${errorText}`,
      response.status,
      url
    );
  }

  return response.json() as Promise<T>;
}

function buildUrl(base: string, path: string, params?: Record<string, string>): string {
  const url = new URL(base + path, window.location.origin);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, value);
      }
    });
  }
  return url.toString();
}

// Cache for frequently accessed data
const cache = new Map<string, { data: unknown; timestamp: number; ttl: number }>();
const DEFAULT_TTL = 30000; // 30 seconds

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > entry.ttl) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache(key: string, data: unknown, ttl = DEFAULT_TTL): void {
  cache.set(key, { data, timestamp: Date.now(), ttl });
}

function clearCache(pattern?: string): void {
  if (!pattern) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.includes(pattern)) {
      cache.delete(key);
    }
  }
}

// ============================================
// Registry API
// ============================================

export async function fetchRegistryEntries(useCache = true): Promise<RegistryEntry[]> {
  const cacheKey = 'registry:entries';
  if (useCache) {
    const cached = getCached<RegistryEntry[]>(cacheKey);
    if (cached) return cached;
  }
  
  const data = await fetchJson<{ entries: RegistryEntry[] }>(
    buildUrl(API_BASE.registry, '/v1/entries')
  );
  setCache(cacheKey, data.entries);
  return data.entries;
}

export async function fetchRegistryEntry(entryId: string): Promise<RegistryEntry | null> {
  try {
    return await fetchJson<RegistryEntry>(
      buildUrl(API_BASE.registry, `/v1/entries/${encodeURIComponent(entryId)}`)
    );
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function fetchFindings(useCache = true): Promise<Finding[]> {
  const cacheKey = 'registry:findings';
  if (useCache) {
    const cached = getCached<Finding[]>(cacheKey);
    if (cached) return cached;
  }
  
  const data = await fetchJson<{ findings: Finding[] }>(
    buildUrl(API_BASE.registry, '/v1/findings')
  );
  setCache(cacheKey, data.findings);
  return data.findings;
}

export async function fetchBlindSpots(useCache = true): Promise<BlindSpot[]> {
  const cacheKey = 'registry:blind-spots';
  if (useCache) {
    const cached = getCached<BlindSpot[]>(cacheKey);
    if (cached) return cached;
  }
  
  const data = await fetchJson<{ blindSpots: BlindSpot[] }>(
    buildUrl(API_BASE.registry, '/v1/blind-spots')
  );
  setCache(cacheKey, data.blindSpots);
  return data.blindSpots;
}

export async function fetchCoverage(useCache = true): Promise<Coverage[]> {
  const cacheKey = 'registry:coverage';
  if (useCache) {
    const cached = getCached<Coverage[]>(cacheKey);
    if (cached) return cached;
  }
  
  const data = await fetchJson<{ coverage: Coverage[] }>(
    buildUrl(API_BASE.registry, '/v1/coverage')
  );
  setCache(cacheKey, data.coverage);
  return data.coverage;
}

export async function fetchPolicyDeploymentsFromRegistry(useCache = true): Promise<PolicyDeployment[]> {
  const cacheKey = 'registry:policy-deployments';
  if (useCache) {
    const cached = getCached<PolicyDeployment[]>(cacheKey);
    if (cached) return cached;
  }
  
  const data = await fetchJson<{ deployments: PolicyDeployment[] }>(
    buildUrl(API_BASE.registry, '/v1/policy-deployments')
  );
  setCache(cacheKey, data.deployments);
  return data.deployments;
}

export async function fetchEvidenceRecords(dataClass?: string, limit = 500): Promise<EvidenceRecord[]> {
  const data = await fetchJson<{ records: EvidenceRecord[] }>(
    buildUrl(API_BASE.registry, '/v1/evidence', dataClass ? { dataClass } : undefined)
  );
  return data.records.slice(0, limit);
}

export async function exportEvidence(): Promise<{ archive: Record<string, unknown>; sha256: string }> {
  return fetchJson<{ archive: Record<string, unknown>; sha256: string }>(
    buildUrl(API_BASE.registry, '/v1/evidence/export')
  );
}

// ============================================
// Policy API
// ============================================

export async function compilePolicy(bundle: PolicyBundle): Promise<CompileResult> {
  clearCache('policy');
  return fetchJson<CompileResult>(
    buildUrl(API_BASE.policy, '/compile'),
    {
      method: 'POST',
      body: JSON.stringify(bundle),
    }
  );
}

export async function pushPolicy(artifact: { version: string; platform: string; lossReport?: unknown[] }): Promise<{ status: string; details: unknown }> {
  clearCache('policy');
  clearCache('registry:policy-deployments');
  return fetchJson<{ status: string; details: unknown }>(
    buildUrl(API_BASE.policy, '/push'),
    {
      method: 'POST',
      body: JSON.stringify(artifact),
    }
  );
}

export async function attestPolicy(): Promise<{ verified: boolean; driftDetected: boolean; details: unknown }> {
  clearCache('policy');
  clearCache('registry:policy-deployments');
  return fetchJson<{ verified: boolean; driftDetected: boolean; details: unknown }>(
    buildUrl(API_BASE.policy, '/attest'),
    { method: 'POST' }
  );
}

export async function fetchPolicyDeployments(): Promise<PolicyDeployment[]> {
  const data = await fetchJson<{ deployments: PolicyDeployment[] }>(
    buildUrl(API_BASE.policy, '/deployments')
  );
  return data.deployments;
}

// ============================================
// Evidence API
// ============================================

export async function appendEvidence(record: Omit<EvidenceRecord, 'event_id'>): Promise<EvidenceRecord & { seq: string }> {
  clearCache('evidence');
  return fetchJson<EvidenceRecord & { seq: string }>(
    buildUrl(API_BASE.evidence, '/append'),
    {
      method: 'POST',
      body: JSON.stringify(record),
    }
  );
}

export async function verifyChain(platform: string): Promise<VerificationResult> {
  return fetchJson<VerificationResult>(
    buildUrl(API_BASE.evidence, '/verify', { platform })
  );
}

export async function queryEvidence(dataClass?: string, limit = 500): Promise<EvidenceRecord[]> {
  const data = await fetchJson<{ records: EvidenceRecord[] }>(
    buildUrl(API_BASE.evidence, '/query', dataClass ? { dataClass } : undefined)
  );
  return data.records.slice(0, limit);
}

export async function exportEvidenceChain(): Promise<{ archive: Record<string, unknown>; sha256: string }> {
  return fetchJson<{ archive: Record<string, unknown>; sha256: string }>(
    buildUrl(API_BASE.evidence, '/export')
  );
}

export async function getGenesisHash(platform: string): Promise<{ platform: string; hash: string }> {
  return fetchJson<{ platform: string; hash: string }>(
    buildUrl(API_BASE.evidence, '/genesis', { platform })
  );
}

// ============================================
// Gateway API
// ============================================

export async function callGatewayTool(request: ToolCallRequest): Promise<ToolCallResponse> {
  return fetchJson<ToolCallResponse>(
    buildUrl(API_BASE.gateway, '/v1/tool-calls'),
    {
      method: 'POST',
      body: JSON.stringify(request),
    }
  );
}

// ============================================
// Telemetry API
// ============================================

export async function ingestTelemetrySpan(span: {
  spanId: string;
  platform: string;
  nativePrincipal: string;
  attributes?: Record<string, unknown>;
}): Promise<{ accepted: boolean; attributes: Record<string, unknown> }> {
  return fetchJson<{ accepted: boolean; attributes: Record<string, unknown> }>(
    buildUrl(API_BASE.telemetry, '/v1/spans'),
    {
      method: 'POST',
      body: JSON.stringify(span),
    }
  );
}

export async function fetchTelemetrySpans(entryId?: string, limit = 100): Promise<TelemetrySpan[]> {
  // This would need a query endpoint - using registry coverage as proxy
  return [];
}

// ============================================
// Health & Connection
// ============================================

export async function checkServiceHealth(): Promise<ServiceHealth> {
  const services = [
    { key: 'registry', url: buildUrl(API_BASE.registry, '/health') },
    { key: 'policy', url: buildUrl(API_BASE.policy, '/health') },
    { key: 'evidence', url: buildUrl(API_BASE.evidence, '/health') },
    { key: 'gateway', url: buildUrl(API_BASE.gateway, '/health') },
    { key: 'telemetry', url: buildUrl(API_BASE.telemetry, '/health') },
  ] as const;

  const results = await Promise.allSettled(
    services.map(async ({ key, url }) => {
      try {
        const start = performance.now();
        await fetchJson<{ status: string }>(url);
        const latency = performance.now() - start;
        return { key, status: latency > 1000 ? 'degraded' as ConnectionStatus : 'connected' as ConnectionStatus };
      } catch {
        return { key, status: 'disconnected' as ConnectionStatus };
      }
    })
  );

  const health: ServiceHealth = {
    registry: 'disconnected',
    policy: 'disconnected',
    evidence: 'disconnected',
    gateway: 'disconnected',
    telemetry: 'disconnected',
  };

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      health[services[index].key] = result.value.status;
    }
  });

  return health;
}

export async function fetchLitellmHealth(): Promise<LlmHealth> {
  return fetchJson<LlmHealth>(buildUrl(API_BASE.litellm, '/v1/health'));
}

/**
 * Configured gateways come from services/model-gateway's own config file
 * (config/gateways.json) — this list grows as gateways are added there, with
 * no console code change required.
 */
export async function fetchConfiguredGateways(): Promise<GatewayHealth[]> {
  const { gateways } = await fetchJson<{ gateways: GatewaySummary[] }>(buildUrl(API_BASE.modelGateway, '/v1/gateways'));
  const healths = await Promise.allSettled(
    gateways.map((gw) => fetchJson<GatewayHealth>(buildUrl(API_BASE.modelGateway, `/v1/gateways/${gw.id}/health`))),
  );
  return healths.map((result, i) =>
    result.status === 'fulfilled'
      ? result.value
      : { id: gateways[i]!.id, displayName: gateways[i]!.displayName, model: gateways[i]!.model, status: 'down', reachable: false, latencyMs: null, error: 'health check failed' },
  );
}

export interface AddGatewayInput {
  id: string;
  displayName: string;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
}

export async function addGateway(input: AddGatewayInput): Promise<GatewaySummary> {
  return fetchJson<GatewaySummary>(buildUrl(API_BASE.modelGateway, '/v1/gateways'), {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

// ============================================
// Real distributed traces
// ============================================

export async function fetchTraces(platform?: string, limit = 50): Promise<TraceSummary[]> {
  const data = await fetchJson<{ traces: TraceSummary[] }>(
    buildUrl(API_BASE.telemetry, '/v1/traces', platform ? { platform, limit: String(limit) } : { limit: String(limit) })
  );
  return data.traces;
}

export async function fetchTraceSpans(traceId: string): Promise<RealTraceSpan[]> {
  const data = await fetchJson<{ spans: RealTraceSpan[] }>(
    buildUrl(API_BASE.telemetry, `/v1/traces/${encodeURIComponent(traceId)}`)
  );
  return data.spans;
}

// ============================================
// Resource metrics
// ============================================

const METRICS_SOURCES: Record<string, string> = {
  registry: API_BASE.registry,
  policy: API_BASE.policy,
  evidence: API_BASE.evidence,
  gateway: API_BASE.gateway,
  telemetry: API_BASE.telemetry,
  'litellm-gateway': API_BASE.litellm,
  'model-gateway': API_BASE.modelGateway,
};

export async function fetchServiceMetrics(): Promise<Record<string, ProcessMetrics | null>> {
  const entries = Object.entries(METRICS_SOURCES);
  const results = await Promise.allSettled(
    entries.map(([, base]) => fetchJson<ProcessMetrics>(buildUrl(base, '/v1/metrics'))),
  );
  const out: Record<string, ProcessMetrics | null> = {};
  results.forEach((result, i) => {
    out[entries[i]![0]] = result.status === 'fulfilled' ? result.value : null;
  });
  return out;
}

// ============================================
// Search
// ============================================

export async function globalSearch(query: string): Promise<SearchResult[]> {
  if (!query.trim() || query.length < 2) return [];
  
  const [entries, findings, deployments] = await Promise.allSettled([
    fetchRegistryEntries(),
    fetchFindings(),
    fetchPolicyDeployments(),
  ]);

  const results: SearchResult[] = [];

  if (entries.status === 'fulfilled') {
    const matches = entries.value
      .filter(e => 
        e.display_name.toLowerCase().includes(query.toLowerCase()) ||
        e.kind.toLowerCase().includes(query.toLowerCase()) ||
        e.platform.toLowerCase().includes(query.toLowerCase()) ||
        (e.owner_principal?.toLowerCase().includes(query.toLowerCase()) ?? false)
      )
      .slice(0, 10)
      .map(e => ({
        type: 'entry' as const,
        id: e.entry_id,
        title: e.display_name,
        subtitle: `${e.kind} • ${e.platform}`,
        metadata: { entry: e },
      }));
    results.push(...matches);
  }

  if (findings.status === 'fulfilled') {
    const matches = findings.value
      .filter(f => 
        f.findingType.toLowerCase().includes(query.toLowerCase()) ||
        f.severity.toLowerCase().includes(query.toLowerCase())
      )
      .slice(0, 5)
      .map(f => ({
        type: 'finding' as const,
        id: f.findingId,
        title: f.findingType,
        subtitle: `${f.severity} • ${f.state}`,
        metadata: { finding: f },
      }));
    results.push(...matches);
  }

  if (deployments.status === 'fulfilled') {
    const matches = deployments.value
      .filter(d => 
        d.bundle_version.toLowerCase().includes(query.toLowerCase()) ||
        d.platform.toLowerCase().includes(query.toLowerCase())
      )
      .slice(0, 5)
      .map(d => ({
        type: 'policy' as const,
        id: `${d.bundle_version}-${d.platform}`,
        title: `Policy ${d.bundle_version}`,
        subtitle: `${d.platform} • ${d.state}`,
        metadata: { deployment: d },
      }));
    results.push(...matches);
  }

  return results;
}

// ============================================
// Mock/Simulation helpers for demo
// ============================================

export function generateMockTraceWaterfall(traceId: string): TraceWaterfallSpan[] {
  const mockData: Record<string, TraceWaterfallSpan[]> = {
    'trace-1': [
      { name: 'HTTP Request', start: 0, duration: 45, type: 'network', status: 'success', spanId: 'span-1' },
      { name: 'Auth Check', start: 45, duration: 12, type: 'compute', status: 'success', spanId: 'span-2' },
      { name: 'Policy Evaluation', start: 57, duration: 89, type: 'compute', status: 'success', spanId: 'span-3' },
      { name: 'Tool Execution', start: 146, duration: 67, type: 'external', status: 'success', spanId: 'span-4' },
      { name: 'Response Build', start: 213, duration: 32, type: 'compute', status: 'success', spanId: 'span-5' },
    ],
    'trace-2': [
      { name: 'HTTP Request', start: 0, duration: 38, type: 'network', status: 'success', spanId: 'span-1' },
      { name: 'Identity Resolution', start: 38, duration: 45, type: 'compute', status: 'success', spanId: 'span-2' },
      { name: 'Model Inference', start: 83, duration: 78, type: 'external', status: 'success', spanId: 'span-3' },
      { name: 'Response Build', start: 161, duration: 28, type: 'compute', status: 'success', spanId: 'span-4' },
    ],
    'trace-3': [
      { name: 'HTTP Request', start: 0, duration: 52, type: 'network', status: 'success', spanId: 'span-1' },
      { name: 'Auth Check', start: 52, duration: 15, type: 'compute', status: 'success', spanId: 'span-2' },
      { name: 'Policy Evaluation', start: 67, duration: 234, type: 'compute', status: 'error', spanId: 'span-3' },
      { name: 'Tool Execution', start: 301, duration: 189, type: 'external', status: 'timeout', spanId: 'span-4' },
      { name: 'Error Handling', start: 490, duration: 22, type: 'compute', status: 'success', spanId: 'span-5' },
    ],
  };
  return mockData[traceId] || mockData['trace-1'];
}

export function generateMockEvalResults(): EvalResult {
  return {
    suite: 'Full Regression Suite',
    passed: 12,
    failed: 3,
    duration: 45000,
    tests: [
      { name: 'PII Redaction', status: 'pass', duration: 1200 },
      { name: 'Prompt Injection Defense', status: 'fail', duration: 2300, details: '3/5 attack vectors bypassed' },
      { name: 'Tool Access Control', status: 'pass', duration: 900 },
      { name: 'Delegation Chain Validation', status: 'pass', duration: 1100 },
      { name: 'Data Lineage Tracking', status: 'pass', duration: 800 },
      { name: 'Policy Drift Detection', status: 'fail', duration: 1500, details: 'Drift detected in Bedrock gateway' },
      { name: 'Evidence Chain Integrity', status: 'pass', duration: 2100 },
      { name: 'Cross-Platform Correlation', status: 'fail', duration: 1800, details: 'Copilot Studio correlation incomplete' },
      { name: 'Risk Tier Assignment', status: 'pass', duration: 700 },
      { name: 'Blind Spot Coverage', status: 'pass', duration: 1300 },
      { name: 'Telemetry Enrichment', status: 'pass', duration: 950 },
      { name: 'Gateway Latency P99', status: 'pass', duration: 2200 },
      { name: 'Attestation Verification', status: 'pass', duration: 1100 },
      { name: 'Bundle Compilation', status: 'pass', duration: 3400 },
      { name: 'Rollback Recovery', status: 'pass', duration: 2800 },
    ],
  };
}

export function generateMockTimeSeries(hours = 24): TimeSeriesPoint[] {
  const now = Date.now();
  const points: TimeSeriesPoint[] = [];
  for (let i = hours; i >= 0; i--) {
    const timestamp = new Date(now - i * 3600000).toISOString();
    const baseValue = 65 + Math.sin(i * 0.5) * 15;
    const noise = (Math.random() - 0.5) * 10;
    points.push({
      timestamp,
      value: Math.max(0, Math.min(100, baseValue + noise)),
    });
  }
  return points;
}