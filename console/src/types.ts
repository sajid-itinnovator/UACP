// Type definitions for UACP Console API responses

// Registry types
export interface RegistryEntry {
  entry_id: string;
  kind: 'AGENT' | 'TOOL' | 'MODEL' | 'SKILL' | 'KNOWLEDGE_BASE' | 'PROMPT_TEMPLATE' | 'DATASET';
  display_name: string;
  platform: string;
  owner_principal: string | null;
  risk_tier: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | null;
  lifecycle_state: 'ACTIVE' | 'APPROVED' | 'PROPOSED' | 'DEPRECATED' | 'RETIRED' | 'PENDING_REVIEW';
  origin: 'DISCOVERED' | 'SUBMITTED';
  data_classes: string[];
  principal_id: string | null;
  business_owner: string | null;
  platform_ref: Record<string, unknown>;
  first_seen_at: string;
  last_seen_at: string;
  native_principal: string | null;
}

export interface Finding {
  findingId: string;
  entryId: string;
  findingType: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  state: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'FALSE_POSITIVE';
  opened_at: string;
  due_at: string | null;
  assignee: string | null;
  description: string;
  remediation: string | null;
}

export interface BlindSpot {
  platform: string;
  scanned_at: string;
  scanned_scopes: string[];
  skipped_scopes: string[];
}

export interface Coverage {
  platform: string;
  active_entries: number;
  entries_with_telemetry: number;
  telemetry_coverage_percent: number;
}

export interface EvidenceRecord {
  event_id: string;
  event_type: string;
  occurred_at: string;
  platform: string;
  entry_id: string | null;
  principal_id: string | null;
  delegation_id: string | null;
  decision_id: string | null;
  body: Record<string, unknown>;
  link_confidence: number;
  seq?: string;
  hash?: string;
  prev_hash?: string;
}

export interface LlmHealth {
  status: 'ok' | 'degraded' | 'down';
  reachable: boolean;
  latencyMs: number | null;
  model: string;
  error?: string;
}

export interface GatewaySummary {
  id: string;
  displayName: string;
  model: string;
}

export interface GatewayHealth {
  id: string;
  displayName: string;
  model: string;
  status: 'ok' | 'degraded' | 'down';
  reachable: boolean;
  latencyMs: number | null;
  error?: string;
}

export interface VerificationResult {
  platform: string;
  valid: boolean;
  chainLength: number;
  lastVerifiedAt: string;
  brokenAtSeq: string | null;
  genesisHash: string;
}

// Policy types
export interface PolicyBundle {
  version: string;
  controlIds: string[];
  policies: PolicyRule[];
}

export interface PolicyRule {
  id: string;
  name: string;
  description: string;
  effect: 'ALLOW' | 'DENY' | 'AUDIT';
  conditions: PolicyCondition[];
  actions: string[];
  resources: string[];
}

export interface PolicyCondition {
  field: string;
  operator: 'eq' | 'neq' | 'in' | 'nin' | 'contains' | 'gt' | 'lt';
  value: unknown;
}

export interface PolicyDeployment {
  bundle_version: string;
  platform: string;
  artifact_hash: string;
  loss_report: unknown[];
  state: 'APPLIED' | 'REJECTED';
  pushed_at: string;
  last_attested_at: string | null;
  attestation_state: 'VERIFIED' | 'DRIFT_DETECTED' | 'STALE' | 'UNATTESTABLE' | null;
}

export interface CompileResult {
  bundleVersion: string;
  artifactHash: string;
  controlsCompiled: number;
  warnings: string[];
  artifacts: {
    bedrock: Record<string, unknown>;
    foundry: Record<string, unknown>;
    kong: Record<string, unknown>;
  };
}

// Telemetry types
export interface TelemetrySpan {
  span_id: string;
  platform: string;
  native_principal: string;
  entry_id: string | null;
  attributes: Record<string, unknown>;
  received_at: string;
}

export interface TraceWaterfallSpan {
  name: string;
  start: number;
  duration: number;
  type: 'network' | 'compute' | 'external' | 'database' | 'cache';
  status: 'success' | 'error' | 'timeout';
  spanId: string;
}

// Real distributed traces (services/telemetry's trace_span table)
export interface TraceSummary {
  trace_id: string;
  started_at: string;
  total_duration_ms: number;
  has_error: boolean;
  span_count: number;
  platform: string;
  entry_id: string | null;
  root_span_name: string;
}

export interface RealTraceSpan {
  span_id: string;
  trace_id: string;
  parent_span_id: string | null;
  name: string;
  platform: string;
  entry_id: string | null;
  status: 'success' | 'error';
  start_time: string;
  duration_ms: number;
  attributes: Record<string, unknown>;
}

export interface ProcessMetrics {
  uptimeSec: number;
  cpuUserMs: number;
  cpuSystemMs: number;
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  eventLoopLagMs: number;
}

// Gateway types
export interface ToolCallRequest {
  entryId: string;
  principalId: string;
  delegationId?: string;
  tool: string;
  dataClasses?: string[];
  policyVersion?: string;
}

export interface ToolCallResponse {
  decision: 'ALLOW' | 'DENY';
  decisionId: string;
  executed: boolean;
  result?: string;
  reason?: string;
  evidence: EvidenceRecord;
}

// API Response wrapper
export interface ApiResponse<T> {
  data?: T;
  error?: string;
  status: number;
}

// Connection status
export type ConnectionStatus = 'connected' | 'degraded' | 'disconnected' | 'checking';

export interface ServiceHealth {
  registry: ConnectionStatus;
  policy: ConnectionStatus;
  evidence: ConnectionStatus;
  gateway: ConnectionStatus;
  telemetry: ConnectionStatus;
}

// Navigation
export interface NavItem {
  id: string;
  label: string;
  icon: string;
  badge?: string | number | null;
}

// Toast/Notification
export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

// Search result
export interface SearchResult {
  type: 'entry' | 'finding' | 'policy' | 'trace' | 'evidence';
  id: string;
  title: string;
  subtitle: string;
  metadata: Record<string, unknown>;
}

// Eval types
export interface EvalResult {
  suite: string;
  passed: number;
  failed: number;
  duration: number;
  tests: EvalTest[];
}

export interface EvalTest {
  name: string;
  status: 'pass' | 'fail' | 'skip';
  duration: number;
  details?: string;
}

// Time series data point
export interface TimeSeriesPoint {
  timestamp: string;
  value: number;
  label?: string;
}