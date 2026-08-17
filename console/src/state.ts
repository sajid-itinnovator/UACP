// State Management for UACP Console
import type {
  RegistryEntry,
  Finding,
  BlindSpot,
  Coverage,
  EvidenceRecord,
  VerificationResult,
  PolicyDeployment,
  TelemetrySpan,
  ServiceHealth,
  ConnectionStatus,
  Toast,
  SearchResult,
  EvalResult,
  TraceWaterfallSpan,
  TimeSeriesPoint,
  LlmHealth,
  GatewayHealth,
  TraceSummary,
  ProcessMetrics,
} from './types.js';

export interface AppState {
  // Data
  registryEntries: RegistryEntry[];
  findings: Finding[];
  blindSpots: BlindSpot[];
  coverage: Coverage[];
  policyDeployments: PolicyDeployment[];
  evidenceChains: Record<string, VerificationResult>;
  evidenceRecords: EvidenceRecord[];
  llmHealth: LlmHealth | null;
  configuredGateways: GatewayHealth[];
  traces: TraceSummary[];
  serviceMetrics: Record<string, ProcessMetrics | null>;
  
  // UI State
  currentPage: string;
  sidebarOpen: boolean;
  drawerOpen: boolean;
  drawerContent: string | null;
  drawerTitle: string;
  searchQuery: string;
  searchResults: SearchResult[];
  showSearchResults: boolean;
  
  // Connection
  serviceHealth: ServiceHealth;
  overallStatus: ConnectionStatus;
  lastHealthCheck: number;
  
  // Live mode
  liveMode: boolean;
  autoRefreshInterval: number | null;
  
  // Loading states
  loading: {
    registry: boolean;
    policy: boolean;
    evidence: boolean;
    coverage: boolean;
  };
  
  // Toasts
  toasts: Toast[];
  
  // Observability State (OpenObserve Matrix)
  observabilityTab: 'dashboards' | 'logs' | 'traces' | 'llm' | 'alerts' | 'integrity';
  observabilityQuery: string;
  observabilityTimeRange: string;
  selectedModelIntegrityId: string | null;

  // Selected items
  selectedTraceId: string | null;
  selectedEntryId: string | null;
  selectedFindingId: string | null;
  selectedTopologyNodeId: string | null;
  topologyDrawerOpenNodeId: string | null;
  topologyFilterType: string;
  topologyOnlyBottlenecks: boolean;
  topologySimulatedSurge: boolean;
}

export const initialState: AppState = {
  registryEntries: [],
  findings: [],
  blindSpots: [],
  coverage: [],
  policyDeployments: [],
  evidenceChains: {},
  evidenceRecords: [],
  llmHealth: null,
  configuredGateways: [],
  traces: [],
  serviceMetrics: {},

  currentPage: 'command-center',
  sidebarOpen: false,
  drawerOpen: false,
  drawerContent: null,
  drawerTitle: 'Details',
  searchQuery: '',
  searchResults: [],
  showSearchResults: false,

  selectedTopologyNodeId: 'gw-bedrock-proxy',
  topologyDrawerOpenNodeId: null,
  topologyFilterType: 'ALL',
  topologyOnlyBottlenecks: false,
  topologySimulatedSurge: false,

  observabilityTab: 'dashboards',
  observabilityQuery: '',
  observabilityTimeRange: '1h',
  selectedModelIntegrityId: 'model-claude-35-sonnet',
  
  serviceHealth: {
    registry: 'checking',
    policy: 'checking',
    evidence: 'checking',
    gateway: 'checking',
    telemetry: 'checking',
  },
  overallStatus: 'checking',
  lastHealthCheck: 0,
  
  liveMode: true,
  autoRefreshInterval: null,
  
  loading: {
    registry: true,
    policy: true,
    evidence: true,
    coverage: true,
  },
  
  toasts: [],
  
  selectedTraceId: null,
  selectedEntryId: null,
  selectedFindingId: null,
};

// State proxy for reactivity
const listeners = new Set<() => void>();
export let state: AppState = { ...initialState };

export function getState(): Readonly<AppState> {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(): void {
  listeners.forEach(listener => listener());
}

export function setState<K extends keyof AppState>(key: K, value: AppState[K]): void {
  (state as unknown as Record<string, unknown>)[key] = value;
  notify();
}

export function updateState(partial: Partial<AppState>): void {
  state = { ...state, ...partial };
  notify();
}

export function addToast(toast: Omit<Toast, 'id'>): string {
  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const newToast: Toast = { ...toast, id, duration: toast.duration ?? 5000 };
  state = { ...state, toasts: [...state.toasts, newToast] };
  notify();
  
  // Auto-dismiss
  setTimeout(() => removeToast(id), newToast.duration);
  return id;
}

export function removeToast(id: string): void {
  state = { ...state, toasts: state.toasts.filter(t => t.id !== id) };
  notify();
}

export function clearToasts(): void {
  state = { ...state, toasts: [] };
  notify();
}

// Derived state helpers
export function getOpenFindings(): Finding[] {
  return state.findings.filter(f => f.state === 'OPEN');
}

export function getFindingsByEntry(entryId: string): Finding[] {
  return state.findings.filter(f => f.entryId === entryId && f.state === 'OPEN');
}

export function getEntriesByPlatform(): Record<string, RegistryEntry[]> {
  return state.registryEntries.reduce((acc, entry) => {
    (acc[entry.platform] = acc[entry.platform] || []).push(entry);
    return acc;
  }, {} as Record<string, RegistryEntry[]>);
}

export function getEntriesByKind(): Record<string, RegistryEntry[]> {
  return state.registryEntries.reduce((acc, entry) => {
    (acc[entry.kind] = acc[entry.kind] || []).push(entry);
    return acc;
  }, {} as Record<string, RegistryEntry[]>);
}

export function getOverallRiskScore(): number {
  if (state.registryEntries.length === 0) return 0;
  
  const riskWeights = { LOW: 1, MEDIUM: 3, HIGH: 7, CRITICAL: 10 };
  let totalWeight = 0;
  let count = 0;
  
  state.registryEntries.forEach(entry => {
    if (entry.risk_tier) {
      totalWeight += riskWeights[entry.risk_tier];
      count++;
    }
  });
  
  return count > 0 ? Math.round((totalWeight / (count * 10)) * 100) : 0;
}

export function getRiskDistribution(): Record<string, number> {
  const dist = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0, UNKNOWN: 0 };
  state.registryEntries.forEach(entry => {
    if (entry.risk_tier) {
      dist[entry.risk_tier]++;
    } else {
      dist.UNKNOWN++;
    }
  });
  return dist;
}

export type AgentHealthStatus = 'green' | 'amber' | 'red';

export interface AgentHealth {
  entryId: string;
  displayName: string;
  platform: string;
  status: AgentHealthStatus;
  reason: string;
  lastSeenAt: string | null;
}

/**
 * Health is derived, not stored: an agent's most recent evidence record
 * (real ALLOW/DENY/error decisions, not a heartbeat) plus any open
 * high-severity finding against it. No data yet reads as amber (unknown),
 * not green — an agent that has never been called is not a verified-healthy
 * agent.
 */
export function getAgentHealth(): AgentHealth[] {
  return state.registryEntries
    .filter(e => e.kind === 'AGENT')
    .map(agent => {
      const base = { entryId: agent.entry_id, displayName: agent.display_name, platform: agent.platform };

      const hasHighSeverityFinding = state.findings.some(
        f => f.entryId === agent.entry_id && f.state === 'OPEN' && (f.severity === 'CRITICAL' || f.severity === 'HIGH'),
      );
      if (hasHighSeverityFinding) {
        return { ...base, status: 'red' as const, reason: 'Open high/critical finding', lastSeenAt: null };
      }

      const records = state.evidenceRecords
        .filter(r => r.entry_id === agent.entry_id)
        .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());
      const latest = records[0];
      if (!latest) {
        return { ...base, status: 'amber' as const, reason: 'No activity recorded yet', lastSeenAt: null };
      }

      const lastSeenAt = latest.occurred_at;
      if (typeof latest.body?.error === 'string') {
        return { ...base, status: 'red' as const, reason: `Last call failed: ${latest.body.error}`, lastSeenAt };
      }
      if (latest.body?.decision === 'DENY') {
        return { ...base, status: 'amber' as const, reason: 'Last call denied by policy', lastSeenAt };
      }
      return { ...base, status: 'green' as const, reason: 'Healthy', lastSeenAt };
    });
}

export interface AgentTokenUsage {
  entryId: string;
  displayName: string;
  platform: string;
  calls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

interface UsageBody {
  total_tokens?: number;
  prompt_tokens?: number;
  completion_tokens?: number;
}

/**
 * Real token counts only — sourced from `body.usage` on evidence records
 * from platforms that actually call an LLM (litellm-gateway attaches
 * LiteLLM's own usage object). Simulated platforms never set `usage`, so
 * they never appear here rather than being counted as zero.
 */
export function getAgentTokenUsage(): AgentTokenUsage[] {
  const byEntry = new Map<string, AgentTokenUsage>();

  for (const record of state.evidenceRecords) {
    const usage = record.body?.usage as UsageBody | undefined;
    if (!usage || !record.entry_id) continue;

    const entry = state.registryEntries.find(e => e.entry_id === record.entry_id);
    const existing = byEntry.get(record.entry_id) ?? {
      entryId: record.entry_id,
      displayName: entry?.display_name ?? (record.body?.agentName as string | undefined) ?? record.entry_id,
      platform: record.platform,
      calls: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };

    existing.calls += 1;
    existing.promptTokens += usage.prompt_tokens ?? 0;
    existing.completionTokens += usage.completion_tokens ?? 0;
    existing.totalTokens += usage.total_tokens ?? 0;
    byEntry.set(record.entry_id, existing);
  }

  return [...byEntry.values()].sort((a, b) => b.totalTokens - a.totalTokens);
}

export function isServiceHealthy(): boolean {
  return Object.values(state.serviceHealth).every(s => s === 'connected');
}

// Reset state (for logout/refresh)
export function resetState(): void {
  state = { ...initialState };
  notify();
}