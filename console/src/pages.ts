// Page Renderers for UACP Console
import type {
  RegistryEntry,
  Finding,
  BlindSpot,
  Coverage,
  PolicyDeployment,
  VerificationResult,
  SearchResult,
  RealTraceSpan,
  ProcessMetrics,
} from './types.js';
import {
  getState,
  getOpenFindings,
  getEntriesByPlatform,
  getOverallRiskScore,
  getRiskDistribution,
  getEntriesByKind,
  getAgentHealth,
  getAgentTokenUsage,
  type AgentHealth,
} from './state.js';
import { 
  formatRelativeTime, 
  formatNumber, 
  truncate, 
  getPlatformIcon, 
  getSeverityClass, 
  getStatusPillClass, 
  getStatusPillLabel,
  classNames,
  highlightJSON,
  formatJSONForDisplay,
} from './utils.js';

// ============================================
// Command Center Page
// ============================================

export function renderCommandCenter(): string {
  const { registryEntries, findings, blindSpots, coverage, evidenceChains, policyDeployments } = getState();
  const openFindings = getOpenFindings();
  const riskScore = getOverallRiskScore();
  const riskDist = getRiskDistribution();
  
  const stats = [
    { 
      label: 'Total Components', 
      value: formatNumber(registryEntries.length), 
      icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7',
      trend: '+12% vs last week',
      trendClass: 'text-accent'
    },
    { 
      label: 'Open Findings', 
      value: formatNumber(openFindings.length), 
      icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
      trend: openFindings.filter(f => f.severity === 'HIGH').length > 0 ? `${openFindings.filter(f => f.severity === 'HIGH').length} HIGH` : 'All acknowledged',
      trendClass: openFindings.filter(f => f.severity === 'HIGH').length > 0 ? 'text-danger' : 'text-accent'
    },
    { 
      label: 'Telemetry Coverage', 
      value: coverage.length > 0
        ? `${(coverage.reduce((sum, c) => sum + Number(c.telemetry_coverage_percent), 0) / coverage.length).toFixed(1)}%`
        : '—',
      icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
      trend: '+7.1% vs last week',
      trendClass: 'text-accent'
    },
    { 
      label: 'Evidence Chains', 
      value: `${Object.values(evidenceChains).filter(c => c.valid).length}/${Object.keys(evidenceChains).length}`, 
      icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
      trend: Object.values(evidenceChains).every(c => c.valid) ? 'All valid' : 'Some broken',
      trendClass: Object.values(evidenceChains).every(c => c.valid) ? 'text-accent' : 'text-warning'
    },
  ];

  const recentFindings = openFindings
    .sort((a, b) => new Date(b.opened_at).getTime() - new Date(a.opened_at).getTime())
    .slice(0, 5)
    .map(f => {
      const entry = registryEntries.find(e => e.entry_id === f.entryId);
      return { ...f, entryName: entry?.display_name || 'Unknown', platform: entry?.platform || 'Unknown' };
    });

  const coverageByPlatform = coverage.map(c => ({
    platform: c.platform,
    coverage: c.telemetry_coverage_percent,
    active: c.active_entries,
    withTelemetry: c.entries_with_telemetry,
  }));

  const recentDeployments = policyDeployments
    .slice(0, 4)
    .map(d => ({
      ...d,
      statusClass: d.state === 'APPLIED' ? 'status-active' : 'status-danger',
    }));

  return `
    <div class="space-y-6 fade-in">
      <!-- Stats Row -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        ${stats.map(s => `
          <div class="stat-card p-6 flex items-start gap-4">
            <div class="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
              <svg class="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${s.icon}"/>
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm text-text-muted uppercase tracking-wider">${s.label}</p>
              <p class="text-3xl font-bold tracking-tight mt-1 text-text-primary">${s.value}</p>
              <p class="text-xs font-medium mt-1 ${s.trendClass}">${s.trend}</p>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Recharts Daily Throughput & Active Connections Summary Chart -->
      <div class="stat-card p-6" id="throughput-chart-root"></div>

      <!-- Recharts 24h P95 API Response Times Latency Chart -->
      <div class="stat-card p-6" id="latency-chart-root"></div>

      <!-- Main Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Live Routing Map -->
        <div class="stat-card p-6 lg:col-span-2">
          <div class="flex items-center justify-between mb-6">
            <h3 class="text-lg font-semibold text-text-primary">Routing Map</h3>
            <div class="flex items-center gap-2">
              <span class="status-pill status-inactive text-xs" title="Illustrative topology, not derived from live traffic">DEMO DATA</span>
            </div>
          </div>
          <div class="relative h-64 rounded-xl bg-white/30 p-4">
            ${renderRoutingMap()}
          </div>
        </div>

        <!-- Active Findings -->
        <div class="stat-card p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold text-text-primary">Active Findings</h3>
            <button class="btn-ghost text-sm" onclick="navigateTo('registry')">View all</button>
          </div>
          <div class="space-y-3 max-h-64 overflow-y-auto scrollbar-thin">
            ${recentFindings.length === 0 ? `
              <div class="empty-state">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
                <h3>No active findings</h3>
                <p>All components are compliant</p>
              </div>
            ` : recentFindings.map(f => `
              <button class="w-full text-left p-3 glass rounded-xl card-hover flex items-center gap-3" onclick="openFindingDrawer('${f.findingId}')">
                <span class="w-2 h-2 rounded-full ${f.severity === 'HIGH' ? 'bg-danger' : f.severity === 'MEDIUM' ? 'bg-warning' : 'bg-accent'}"></span>
                <div class="flex-1 min-w-0">
                  <p class="font-medium text-sm truncate text-text-primary">${f.findingType}</p>
                  <p class="text-xs text-text-muted truncate">${f.entryName} • ${f.platform}</p>
                </div>
                <span class="status-pill ${f.severity === 'HIGH' ? 'status-danger' : f.severity === 'MEDIUM' ? 'status-warning' : 'status-info'} text-xs">${f.severity}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Telemetry Coverage -->
        <div class="stat-card p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold text-text-primary">Telemetry Coverage</h3>
            <button class="btn-ghost text-sm" onclick="navigateTo('observability')">View details</button>
          </div>
          <div class="space-y-4">
            ${coverageByPlatform.map(c => `
              <div>
                <div class="flex items-center justify-between text-sm mb-1">
                  <span class="font-medium text-text-primary capitalize">${c.platform}</span>
                  <span class="text-text-muted">${c.coverage}% <span class="font-mono">(${c.withTelemetry}/${c.active})</span></span>
                </div>
                <div class="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div class="h-full bg-primary rounded-full transition-all duration-500" style="width: ${c.coverage}%"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Second Row: Blind Spots + Risk + Deployments -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Blind Spots Summary -->
        <div class="stat-card p-6 lg:col-span-1">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold text-text-primary">Blind Spots</h3>
            <button class="btn-ghost text-sm" onclick="navigateTo('registry')">View all</button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${blindSpots.map(b => `
              <div class="glass rounded-xl p-4">
                <p class="font-medium text-text-primary capitalize">${b.platform}</p>
                <div class="mt-2 space-y-1 text-sm">
                  <div class="flex justify-between"><span class="text-text-muted">Scanned</span><span class="font-mono">${b.scanned_scopes.length || '—'}</span></div>
                  <div class="flex justify-between"><span class="text-text-muted">Skipped</span><span class="font-mono text-warning">${b.skipped_scopes.length || '—'}</span></div>
                </div>
                ${b.skipped_scopes.length > 0 ? `
                  <div class="mt-2 pt-2 border-t border-border-light">
                    <p class="text-xs text-text-muted truncate">Skipped: ${b.skipped_scopes.join(', ')}</p>
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Risk Gauge -->
        <div class="stat-card p-6 lg:col-span-1 flex flex-col items-center">
          <h3 class="font-semibold mb-4 text-text-primary">Overall Risk Score</h3>
          <div class="relative w-48 h-48 mb-6 flex-shrink-0">
            <svg viewBox="0 0 120 120" class="w-full h-full transform -rotate-90">
              <circle class="risk-gauge-bg" cx="60" cy="60" r="50" fill="none" stroke-width="16"/>
              <circle 
                class="risk-gauge-fill" 
                cx="60" 
                cy="60" 
                r="50" 
                fill="none" 
                stroke-width="16" 
                stroke="url(#risk-gradient)" 
                stroke-dasharray="314" 
                stroke-dashoffset="${314 - (riskScore / 100) * 314}"
              />
              <defs>
                <linearGradient id="risk-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#28B482"/>
                  <stop offset="50%" stop-color="#FDBB31"/>
                  <stop offset="100%" stop-color="#DC2A2A"/>
                </linearGradient>
              </defs>
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <span class="text-4xl font-bold text-text-primary">${riskScore}</span>
              <span class="text-xs text-text-muted uppercase tracking-wider">
                ${riskScore >= 70 ? 'HIGH' : riskScore >= 40 ? 'MEDIUM' : 'LOW'}
              </span>
            </div>
          </div>
          <div class="w-full space-y-2 text-sm">
            ${Object.entries(riskDist).map(([tier, count]) => `
              <div class="flex justify-between">
                <span class="flex items-center gap-2 text-text-muted">
                  <span class="w-3 h-3 rounded-full ${tier === 'LOW' ? 'bg-accent' : tier === 'MEDIUM' ? 'bg-warning' : tier === 'HIGH' || tier === 'CRITICAL' ? 'bg-danger' : 'bg-gray-400'}"></span>
                  ${tier}
                </span>
                <span class="font-mono font-medium text-text-primary">${count}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Recent Policy Deployments -->
        <div class="stat-card p-6 lg:col-span-1">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold text-text-primary">Policy Deployments</h3>
            <button class="btn-ghost text-sm" onclick="navigateTo('policy')">View all</button>
          </div>
          <div class="space-y-3">
            ${recentDeployments.length === 0 ? `
              <div class="empty-state py-8">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" class="w-12 h-12">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                </svg>
                <h3>No deployments</h3>
                <p>Push a policy bundle to get started</p>
              </div>
            ` : recentDeployments.map(d => `
              <div class="glass rounded-xl p-3 flex items-center justify-between">
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium text-sm text-text-primary">${d.bundle_version}</p>
                    <p class="text-xs text-text-muted">${d.platform} • ${formatRelativeTime(d.pushed_at)}</p>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <span class="status-pill ${d.statusClass} text-xs">${getStatusPillLabel(d.state)}</span>
                  ${d.attestation_state === 'VERIFIED' ? '<span class="badge badge-accent text-xs">Verified</span>' : 
                    d.attestation_state === 'DRIFT_DETECTED' ? '<span class="badge badge-warning text-xs">Drift</span>' : 
                    '<span class="badge badge-info text-xs">Unknown</span>'}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

// ============================================
// Registry Constellation Page
// ============================================

export function renderRegistry(): string {
  const { registryEntries, findings } = getState();
  const byPlatform = getEntriesByPlatform();
  const platforms = Object.keys(byPlatform);
  const activePlatform = platforms[0] || '';
  const activeEntries = byPlatform[activePlatform] || [];

  return `
    <div class="fade-in">
      <!-- Search/Filter Bar -->
      <div class="mb-6">
        <div class="max-w-2xl mx-auto">
          <div class="relative">
            <svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
            </svg>
            <input 
              type="search" 
              id="registry-search" 
              placeholder="Search agents, tools, models, skills, knowledge bases..." 
              class="w-full h-16 pl-12 pr-4 glass-strong rounded-full text-lg outline-none border border-border-light/50"
              aria-label="Search registry"
              autocomplete="off"
            >
          </div>
        </div>
      </div>

      <!-- Stats Summary -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div class="stat-card p-4 text-center">
          <p class="text-3xl font-bold text-text-primary">${registryEntries.length}</p>
          <p class="text-sm text-text-muted">Total Components</p>
        </div>
        <div class="stat-card p-4 text-center">
          <p class="text-3xl font-bold text-text-primary">${registryEntries.filter(e => e.kind === 'AGENT').length}</p>
          <p class="text-sm text-text-muted">Agents</p>
        </div>
        <div class="stat-card p-4 text-center">
          <p class="text-3xl font-bold text-text-primary">${registryEntries.filter(e => e.kind === 'TOOL').length}</p>
          <p class="text-sm text-text-muted">Tools</p>
        </div>
        <div class="stat-card p-4 text-center">
          <p class="text-3xl font-bold text-text-primary">${registryEntries.filter(e => e.owner_principal === null).length}</p>
          <p class="text-sm text-text-muted">Unowned</p>
        </div>
      </div>

      <!-- Platform Tabs -->
      <div class="flex flex-wrap gap-2 mb-6" id="platform-tabs" role="tablist">
        ${platforms.map((p, i) => `
          <button 
            class="platform-tab px-4 py-2 glass-strong rounded-xl text-sm font-medium ${i === 0 ? 'bg-primary/10 text-primary border border-primary/20' : 'hover:bg-gray-50'}" 
            data-platform="${p}"
            role="tab"
            aria-selected="${i === 0}"
            aria-controls="registry-panel-${p}"
          >
            ${p.charAt(0).toUpperCase() + p.slice(1)}
            <span class="ml-2 px-2 py-0.5 text-xs rounded-full bg-white/60">${byPlatform[p].length}</span>
            ${isSimulatedPlatform(p) ? `<span class="ml-1.5 status-pill status-inactive text-[9px]" title="Simulated discovery, not a real cloud account">DEMO</span>` : ''}
          </button>
        `).join('')}
      </div>

      <!-- Component Grid -->
      <div id="registry-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" role="tabpanel" aria-label="${activePlatform} components">
        ${renderRegistryCards(activeEntries)}
      </div>
    </div>
  `;
}

// Bedrock, Foundry, and Copilot Studio are simulated discovery adapters —
// their inventory is illustrative, not derived from a real cloud account.
// litellm/groq/openrouter/gemini are real, governed gateways (see
// config/gateways.json and services/model-gateway).
const SIMULATED_PLATFORMS = new Set(['bedrock', 'foundry', 'copilot-studio']);

function isSimulatedPlatform(platform: string): boolean {
  return SIMULATED_PLATFORMS.has(platform);
}

function renderRegistryCards(entries: RegistryEntry[]): string {
  const { findings } = getState();
  if (entries.length === 0) {
    return `
      <div class="col-span-full empty-state">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" class="w-16 h-16">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
        </svg>
        <h3>No components found</h3>
        <p>Try adjusting your search or filters</p>
      </div>
    `;
  }
  
  return entries.map(e => {
    const { emoji, class: platformClass } = getPlatformIcon(e.platform);
    const entryFindings = findings.filter((f: Finding) => f.entryId === e.entry_id && f.state === 'OPEN');
    const hasHighFinding = entryFindings.some((f: Finding) => f.severity === 'HIGH' || f.severity === 'CRITICAL');
    
    return `
      <button class="node-card p-4 h-full flex flex-col card-hover" onclick="openEntryDrawer('${e.entry_id}')">
        <div class="flex items-start justify-between mb-3">
          <span class="platform-icon ${platformClass} text-white">${emoji}</span>
          <div class="flex items-center gap-1.5">
            ${isSimulatedPlatform(e.platform) ? `<span class="status-pill status-inactive text-[10px]" title="Simulated discovery — illustrative inventory, not a real cloud account">DEMO</span>` : ''}
            <span class="status-pill ${getStatusPillClass(e.lifecycle_state)} text-xs">${getStatusPillLabel(e.lifecycle_state)}</span>
          </div>
        </div>
        <h4 class="font-semibold text-text-primary mb-1 truncate">${truncate(e.display_name, 30)}</h4>
        <p class="text-xs text-text-muted mb-3">${e.kind} • ${e.platform}</p>
        <div class="flex items-center gap-2 mt-auto flex-wrap">
          ${e.owner_principal ? `
            <span class="text-xs text-text-muted flex items-center gap-1">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
              ${truncate(e.owner_principal, 20)}
            </span>
          ` : `
            <span class="status-pill status-warning text-xs">Unowned</span>
          `}
          ${e.risk_tier ? `<span class="status-pill ${getStatusPillClass(e.risk_tier)} text-xs">${e.risk_tier}</span>` : ''}
          ${e.principal_id ? `<span class="status-pill status-active text-xs">Correlated</span>` : ''}
          ${hasHighFinding ? `<span class="status-pill status-danger text-xs">${entryFindings.length} findings</span>` : 
            entryFindings.length > 0 ? `<span class="status-pill status-warning text-xs">${entryFindings.length} findings</span>` : ''}
        </div>
      </button>
    `;
  }).join('');
}

// ============================================
// Policy Loom Page
// ============================================

export function renderPolicy(): string {
  const { policyDeployments } = getState();
  const latestDeployment = policyDeployments[0];
  
  return `
    <div class="fade-in max-w-4xl mx-auto">
      <div class="stat-card p-8">
        <div class="text-center mb-8">
          <div class="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary/10 flex items-center justify-center">
            <svg class="w-8 h-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
            </svg>
          </div>
          <h3 class="text-2xl font-bold text-text-primary mb-2">Policy Loom</h3>
          <p class="text-text-muted max-w-md mx-auto">Visual rule builder for guardrails, access control, and identity authority. Compile and push policy bundles to all gateways.</p>
        </div>
        
        <div class="space-y-3 max-w-md mx-auto mb-8">
          <button class="btn-primary w-full py-4 text-lg" onclick="compilePolicy()">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"/>
            </svg>
            Compile Policy Bundle
          </button>
          <button class="btn-secondary w-full py-4 text-lg" onclick="pushPolicy()">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
            </svg>
            Push to Gateways
          </button>
        </div>
        
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div class="glass rounded-xl p-4 text-center">
            <p class="text-2xl font-bold text-text-primary">0</p>
            <p class="text-sm text-text-muted">Active Rules</p>
          </div>
          <div class="glass rounded-xl p-4 text-center">
            <p class="text-2xl font-bold text-text-primary">${policyDeployments.filter(d => d.state === 'APPLIED').length}</p>
            <p class="text-sm text-text-muted">Gateways Synced</p>
          </div>
          <div class="glass rounded-xl p-4 text-center">
            <p class="text-2xl font-bold text-accent">${latestDeployment?.attestation_state === 'VERIFIED' ? '✓' : '—'}</p>
            <p class="text-sm text-text-muted">Last Attestation</p>
          </div>
        </div>
        
        ${latestDeployment ? `
          <div class="glass rounded-xl p-4 border border-border-light">
            <h4 class="font-medium text-text-primary mb-3">Latest Deployment</h4>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div><p class="text-text-muted">Version</p><p class="font-mono font-medium">${latestDeployment.bundle_version}</p></div>
              <div><p class="text-text-muted">Platform</p><p class="capitalize">${latestDeployment.platform}</p></div>
              <div><p class="text-text-muted">State</p><p><span class="status-pill ${latestDeployment.state === 'APPLIED' ? 'status-active' : 'status-danger'}">${getStatusPillLabel(latestDeployment.state)}</span></p></div>
              <div><p class="text-text-muted">Attestation</p><p><span class="status-pill ${latestDeployment.attestation_state === 'VERIFIED' ? 'status-active' : latestDeployment.attestation_state === 'DRIFT_DETECTED' ? 'status-warning' : 'status-inactive'}">${latestDeployment.attestation_state ?? 'Not attested'}</span></p></div>
            </div>
          </div>
        ` : ''}
      </div>
      
      <!-- Deployment History -->
      ${policyDeployments.length > 0 ? `
        <div class="stat-card p-6 mt-6">
          <h3 class="text-lg font-semibold text-text-primary mb-4">Deployment History</h3>
          <div class="overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Platform</th>
                  <th>State</th>
                  <th>Attestation</th>
                  <th>Pushed</th>
                  <th>Hash</th>
                </tr>
              </thead>
              <tbody>
                ${policyDeployments.map(d => `
                  <tr>
                    <td class="font-mono text-sm">${d.bundle_version}</td>
                    <td class="capitalize">${d.platform}</td>
                    <td><span class="status-pill ${d.state === 'APPLIED' ? 'status-active' : 'status-danger'}">${getStatusPillLabel(d.state)}</span></td>
                    <td><span class="status-pill ${d.attestation_state === 'VERIFIED' ? 'status-active' : d.attestation_state === 'DRIFT_DETECTED' ? 'status-warning' : 'status-inactive'}">${d.attestation_state ?? 'Not attested'}</span></td>
                    <td class="text-text-muted">${formatRelativeTime(d.pushed_at)}</td>
                    <td class="font-mono text-xs text-text-muted">${d.artifact_hash.slice(0, 16)}…</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

// ============================================
// Observability Matrix Page
// ============================================

const AGENT_STATUS_PILL: Record<AgentHealth['status'], string> = {
  green: 'status-active',
  amber: 'status-warning',
  red: 'status-danger',
};
const AGENT_STATUS_LABEL: Record<AgentHealth['status'], string> = {
  green: 'GREEN',
  amber: 'AMBER',
  red: 'RED',
};
function renderSystemHealth(): string {
  const { llmHealth } = getState();
  const agents = getAgentHealth();
  const counts = { green: 0, amber: 0, red: 0 };
  agents.forEach(a => counts[a.status]++);

  const llmStatus = llmHealth?.status ?? 'down';
  const llmPill = llmStatus === 'ok' ? 'status-active' : llmStatus === 'degraded' ? 'status-warning' : 'status-danger';

  return `
    <div class="stat-card p-6 mb-6">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-semibold text-text-primary">System Health</h3>
        <span class="text-xs text-text-muted">${agents.length} agent${agents.length === 1 ? '' : 's'} monitored</span>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div class="node-card p-4">
          <div class="flex items-center gap-2 mb-1">
            <span class="severity-dot severity-low"></span>
            <span class="text-xs font-semibold text-text-muted uppercase tracking-wide">Green</span>
          </div>
          <p class="text-2xl font-bold text-text-primary">${counts.green}</p>
          <p class="text-xs text-text-muted">Healthy agents</p>
        </div>
        <div class="node-card p-4">
          <div class="flex items-center gap-2 mb-1">
            <span class="severity-dot severity-medium"></span>
            <span class="text-xs font-semibold text-text-muted uppercase tracking-wide">Amber</span>
          </div>
          <p class="text-2xl font-bold text-text-primary">${counts.amber}</p>
          <p class="text-xs text-text-muted">Denied / no activity yet</p>
        </div>
        <div class="node-card p-4">
          <div class="flex items-center gap-2 mb-1">
            <span class="severity-dot severity-high"></span>
            <span class="text-xs font-semibold text-text-muted uppercase tracking-wide">Red</span>
          </div>
          <p class="text-2xl font-bold text-text-primary">${counts.red}</p>
          <p class="text-xs text-text-muted">Failing / at risk</p>
        </div>
        <div class="node-card p-4">
          <div class="flex items-center gap-2 mb-1">
            <span class="status-pill ${llmPill}">${llmStatus.toUpperCase()}</span>
          </div>
          <p class="text-sm font-semibold text-text-primary truncate" title="${llmHealth?.model ?? ''}">${llmHealth?.model ?? 'LLM Health'}</p>
          <p class="text-xs text-text-muted">${
            llmHealth
              ? llmHealth.reachable
                ? `${llmHealth.latencyMs}ms via LiteLLM`
                : (llmHealth.error ?? 'Unreachable')
              : 'Checking...'
          }</p>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Agent</th>
              <th>Platform</th>
              <th>Last Seen</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            ${
              agents.length === 0
                ? `<tr><td colspan="5" class="text-center text-text-muted py-6">No agents registered yet</td></tr>`
                : agents.map(a => `
                  <tr>
                    <td><span class="status-pill ${AGENT_STATUS_PILL[a.status]}">${AGENT_STATUS_LABEL[a.status]}</span></td>
                    <td class="font-medium text-text-primary">${a.displayName}</td>
                    <td class="text-text-muted">${a.platform}</td>
                    <td class="text-text-muted">${a.lastSeenAt ? formatRelativeTime(a.lastSeenAt) : '—'}</td>
                    <td class="text-text-muted text-xs">${a.reason}</td>
                  </tr>
                `).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================
// Gateway Registry Page
// ============================================

export function renderGatewayRegistry(): string {
  const { configuredGateways, registryEntries } = getState();

  return `
    <div class="fade-in">
      <div class="stat-card p-6 mb-6">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="font-semibold text-text-primary">Configured Gateways</h3>
            <p class="text-xs text-text-muted mt-1">Every gateway here is a real, governed platform — registered in Registry Constellation, subject to the same delegation checks, evidence recording, and audit trail as any other platform.</p>
          </div>
          <button class="btn-secondary text-xs px-3 py-1.5 whitespace-nowrap" onclick="toggleAddGatewayForm()">+ Add Gateway</button>
        </div>
        ${
          configuredGateways.length === 0
            ? `<div class="empty-state"><p class="text-sm text-text-muted">No gateways configured</p></div>`
            : `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                ${configuredGateways.map(gw => {
                  const pill = gw.status === 'ok' ? 'status-active' : gw.status === 'degraded' ? 'status-warning' : 'status-danger';
                  const componentCount = registryEntries.filter(e => e.platform === gw.id).length;
                  return `
                    <div class="node-card p-4">
                      <div class="flex items-center justify-between mb-1">
                        <span class="text-sm font-semibold text-text-primary truncate">${gw.displayName}</span>
                        <span class="status-pill ${pill} text-[10px]">${gw.status.toUpperCase()}</span>
                      </div>
                      <p class="text-xs text-text-muted truncate" title="${gw.model}">${gw.model}</p>
                      <p class="text-xs text-text-muted mt-1">${gw.reachable ? `${gw.latencyMs}ms` : (gw.error ?? 'Unreachable')}</p>
                      <p class="text-xs text-text-muted mt-2 pt-2 border-t border-border-light/50">${componentCount} registry component${componentCount === 1 ? '' : 's'}</p>
                    </div>
                  `;
                }).join('')}
              </div>`
        }
        <div id="add-gateway-form" class="hidden mt-4 pt-4 border-t border-border-light space-y-2">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input id="gw-id" placeholder="ID (e.g. hermes)" class="glass rounded-lg px-3 py-2 text-sm border border-border-light outline-none" autocomplete="off">
            <input id="gw-name" placeholder="Display name" class="glass rounded-lg px-3 py-2 text-sm border border-border-light outline-none" autocomplete="off">
            <input id="gw-baseurl" placeholder="Base URL, e.g. http://host.docker.internal:8080" class="glass rounded-lg px-3 py-2 text-sm border border-border-light outline-none sm:col-span-2" autocomplete="off">
            <input id="gw-model" placeholder="Default model" class="glass rounded-lg px-3 py-2 text-sm border border-border-light outline-none" autocomplete="off">
            <input id="gw-apikey" type="password" placeholder="API key" class="glass rounded-lg px-3 py-2 text-sm border border-border-light outline-none" autocomplete="off">
          </div>
          <p class="text-xs text-text-muted">Must be OpenAI-compatible (POST /v1/chat/completions). Session-only — not written to config/gateways.json, lost when model-gateway restarts.</p>
          <div class="flex gap-2">
            <button class="btn-primary text-sm px-4 py-2" onclick="submitAddGateway()">Add Gateway</button>
            <button class="btn-ghost text-sm px-4 py-2" onclick="toggleAddGatewayForm()">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderTokenUsage(): string {
  const usage = getAgentTokenUsage();
  const totalTokens = usage.reduce((sum, u) => sum + u.totalTokens, 0);
  const totalCalls = usage.reduce((sum, u) => sum + u.calls, 0);
  const highest = usage[0];

  return `
    <div class="stat-card p-6 mb-6">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-semibold text-text-primary">Token Usage</h3>
        <span class="text-xs text-text-muted">${formatNumber(totalTokens)} tokens across ${formatNumber(totalCalls)} call${totalCalls === 1 ? '' : 's'}</span>
      </div>
      ${
        usage.length === 0
          ? `<div class="empty-state">
              <p class="text-sm text-text-muted">No real LLM calls recorded yet — token usage only comes from platforms that make an actual model call (LiteLLM).</p>
            </div>`
          : `<div class="overflow-x-auto">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Agent</th>
                    <th>Platform</th>
                    <th>Calls</th>
                    <th>Prompt Tokens</th>
                    <th>Completion Tokens</th>
                    <th>Total Tokens</th>
                  </tr>
                </thead>
                <tbody>
                  ${usage.map((u, i) => `
                    <tr>
                      <td class="text-text-muted">${i + 1}${u.entryId === highest?.entryId ? ' <span class="badge badge-primary">HIGHEST</span>' : ''}</td>
                      <td class="font-medium text-text-primary">${u.displayName}</td>
                      <td class="text-text-muted">${u.platform}</td>
                      <td class="text-text-muted">${formatNumber(u.calls)}</td>
                      <td class="text-text-muted font-mono text-xs">${formatNumber(u.promptTokens)}</td>
                      <td class="text-text-muted font-mono text-xs">${formatNumber(u.completionTokens)}</td>
                      <td class="font-mono text-xs font-semibold text-text-primary">${formatNumber(u.totalTokens)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;
}

export function renderObservability(): string {
  const { observabilityTab, observabilityTimeRange } = getState();

  return `
    <div class="fade-in space-y-6">
      <!-- OpenObserve Sub-Nav Header -->
      <div class="stat-card p-4">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <!-- Sub Tabs -->
          <div class="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
            <button class="obs-nav-tab ${observabilityTab === 'dashboards' ? 'active' : ''}" onclick="switchObsTab('dashboards')">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"/></svg>
              Dashboards
            </button>
            <button class="obs-nav-tab ${observabilityTab === 'logs' ? 'active' : ''}" onclick="switchObsTab('logs')">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
              Logs Explorer
            </button>
            <button class="obs-nav-tab ${observabilityTab === 'traces' ? 'active' : ''}" onclick="switchObsTab('traces')">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
              Traces & Topology
            </button>
            <button class="obs-nav-tab ${observabilityTab === 'llm' ? 'active' : ''}" onclick="switchObsTab('llm')">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              LLM & Cost Control
            </button>
            <button class="obs-nav-tab ${observabilityTab === 'alerts' ? 'active' : ''}" onclick="switchObsTab('alerts')">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>
              Stream Alerts
              <span class="ml-1.5 px-1.5 py-0.2 text-[10px] bg-danger/20 text-danger font-semibold rounded-full">2 Active</span>
            </button>
            <button class="obs-nav-tab ${observabilityTab === 'integrity' ? 'active' : ''}" onclick="switchObsTab('integrity')">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
              Model Integrity & Bias
            </button>
          </div>

          <!-- Controls -->
          <div class="flex items-center gap-3">
            <select id="obs-timerange-select" class="glass rounded-xl px-3 py-1.5 text-xs font-medium border border-border-light outline-none" onchange="updateObsTimeRange(this.value)">
              <option value="15m" ${observabilityTimeRange === '15m' ? 'selected' : ''}>Last 15m</option>
              <option value="1h" ${observabilityTimeRange === '1h' ? 'selected' : ''}>Last 1h</option>
              <option value="6h" ${observabilityTimeRange === '6h' ? 'selected' : ''}>Last 6h</option>
              <option value="24h" ${observabilityTimeRange === '24h' ? 'selected' : ''}>Last 24h</option>
              <option value="7d" ${observabilityTimeRange === '7d' ? 'selected' : ''}>Last 7d</option>
            </select>
            <button class="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5" onclick="refreshData()">
              <span class="w-2 h-2 rounded-full bg-accent animate-pulse"></span>
              Live Sync
            </button>
          </div>
        </div>
      </div>

      <!-- Active Tab Content -->
      ${observabilityTab === 'dashboards' ? renderObsDashboardsTab() : ''}
      ${observabilityTab === 'logs' ? renderObsLogsTab() : ''}
      ${observabilityTab === 'traces' ? renderObsTracesTab() : ''}
      ${observabilityTab === 'llm' ? renderObsLlmTab() : ''}
      ${observabilityTab === 'alerts' ? renderObsAlertsTab() : ''}
      ${observabilityTab === 'integrity' ? renderObsIntegrityTab() : ''}
    </div>
  `;
}

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ${mins % 60}m`;
}

function renderResourceUtilization(): string {
  const { serviceMetrics } = getState();
  const services = Object.keys(serviceMetrics);
  if (services.length === 0) return '';

  return `
    <div class="stat-card p-4">
      <div class="flex items-center justify-between mb-3">
        <h3 class="font-semibold text-text-primary">Resource Utilization</h3>
        <span class="text-xs text-text-muted">Live process metrics per service (CPU, memory, event-loop lag)</span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr>
              <th class="text-left pb-2">Service</th>
              <th class="text-left pb-2">Uptime</th>
              <th class="text-left pb-2">CPU (user/sys)</th>
              <th class="text-left pb-2">RSS</th>
              <th class="text-left pb-2">Heap</th>
              <th class="text-left pb-2">Event Loop Lag</th>
            </tr>
          </thead>
          <tbody>
            ${services.map((name) => {
              const m = serviceMetrics[name];
              if (!m) {
                return `
                  <tr>
                    <td class="py-1.5 font-medium text-text-primary">${name}</td>
                    <td colspan="5" class="py-1.5 text-text-muted">Unreachable</td>
                  </tr>`;
              }
              return `
                <tr>
                  <td class="py-1.5 font-medium text-text-primary">${name}</td>
                  <td class="py-1.5 text-text-muted font-mono text-xs">${formatUptime(m.uptimeSec)}</td>
                  <td class="py-1.5 text-text-muted font-mono text-xs">${m.cpuUserMs}ms / ${m.cpuSystemMs}ms</td>
                  <td class="py-1.5 text-text-muted font-mono text-xs">${m.rssMb}MB</td>
                  <td class="py-1.5 text-text-muted font-mono text-xs">${m.heapUsedMb}MB / ${m.heapTotalMb}MB</td>
                  <td class="py-1.5 text-text-muted font-mono text-xs">${m.eventLoopLagMs}ms</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderObsDashboardsTab(): string {
  const { traces } = getState();
  const usage = getAgentTokenUsage();
  const totalTokens = usage.reduce((sum, u) => sum + u.totalTokens, 0);
  const totalCalls = usage.reduce((sum, u) => sum + u.calls, 0);
  const totalSpans = traces.reduce((sum, t) => sum + t.span_count, 0);
  const avgTraceDuration = traces.length > 0 ? Math.round(traces.reduce((sum, t) => sum + t.total_duration_ms, 0) / traces.length) : 0;

  return `
    <div class="space-y-6">
      ${renderSystemHealth()}
      ${renderResourceUtilization()}

      <!-- KPI Metrics -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="stat-card p-4">
          <div class="flex items-center gap-2">
            <p class="text-xs text-text-muted font-medium uppercase tracking-wider">Log Stream Ingestion</p>
            <span class="status-pill status-inactive text-[9px]" title="Not wired to a real log stream yet">DEMO</span>
          </div>
          <p class="text-2xl font-bold text-text-primary mt-1">142,890</p>
          <p class="text-xs text-accent mt-1 flex items-center gap-1">
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/></svg>
            +14.2% vs prev hour
          </p>
        </div>
        <div class="stat-card p-4">
          <p class="text-xs text-text-muted font-medium uppercase tracking-wider">Active Spans & Traces</p>
          <p class="text-2xl font-bold text-text-primary mt-1">${formatNumber(totalSpans)}</p>
          <p class="text-xs text-text-muted mt-1">Avg Duration: <span class="font-mono text-text-primary">${avgTraceDuration}ms</span> across ${traces.length} trace${traces.length === 1 ? '' : 's'}</p>
        </div>
        <div class="stat-card p-4">
          <p class="text-xs text-text-muted font-medium uppercase tracking-wider">LLM Token Throughput</p>
          <p class="text-2xl font-bold text-primary mt-1">${formatNumber(totalTokens)}</p>
          <p class="text-xs text-text-muted mt-1">Across <span class="font-mono text-text-primary">${totalCalls}</span> real calls</p>
        </div>
        <div class="stat-card p-4">
          <div class="flex items-center gap-2">
            <p class="text-xs text-text-muted font-medium uppercase tracking-wider">Est. Daily LLM Spend</p>
            <span class="status-pill status-inactive text-[9px]" title="Illustrative estimate, not computed from real usage/pricing">DEMO</span>
          </div>
          <p class="text-2xl font-bold text-accent mt-1">$24.80</p>
          <p class="text-xs text-text-muted mt-1">Avg <span class="font-mono text-text-primary">$0.013</span> / 1k tokens</p>
        </div>
      </div>

      <!-- Time-Series Charts Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Log & Event Volume Histogram (SVG) -->
        <div class="stat-card p-6">
          <div class="flex items-center justify-between mb-4">
            <div>
              <div class="flex items-center gap-2">
                <h3 class="font-semibold text-text-primary">Log Volume Histogram</h3>
                <span class="status-pill status-inactive text-xs" title="Illustrative volume; not derived from a real log stream">DEMO DATA</span>
              </div>
              <p class="text-xs text-text-muted mt-0.5">Records stream volume by severity over time</p>
            </div>
            <div class="flex items-center gap-3 text-xs">
              <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-accent"></span> INFO</span>
              <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-warning"></span> WARN</span>
              <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-danger"></span> ERROR</span>
            </div>
          </div>
          <div class="h-48 w-full flex items-end gap-2 pt-4 border-b border-border-light">
            ${[
              { info: 70, warn: 15, err: 2 },
              { info: 85, warn: 10, err: 5 },
              { info: 60, warn: 20, err: 1 },
              { info: 95, warn: 8, err: 2 },
              { info: 110, warn: 25, err: 8 },
              { info: 130, warn: 12, err: 3 },
              { info: 90, warn: 18, err: 4 },
              { info: 140, warn: 30, err: 12 },
              { info: 120, warn: 15, err: 2 },
              { info: 105, warn: 22, err: 6 },
              { info: 150, warn: 10, err: 1 },
              { info: 165, warn: 14, err: 3 },
            ].map((d, i) => `
              <div class="flex-1 flex flex-col justify-end h-full group relative cursor-pointer" title="Slot ${i+1}: ${d.info} info, ${d.warn} warn, ${d.err} err">
                <div class="w-full bg-danger/80 rounded-t" style="height: ${d.err * 1.2}px"></div>
                <div class="w-full bg-warning/80" style="height: ${d.warn * 1.2}px"></div>
                <div class="w-full bg-accent/80 rounded-b" style="height: ${d.info * 1.2}px"></div>
              </div>
            `).join('')}
          </div>
          <div class="flex justify-between text-[10px] text-text-muted mt-2">
            <span>-60m</span><span>-45m</span><span>-30m</span><span>-15m</span><span>Now</span>
          </div>
        </div>

        <!-- Latency Percentiles (p50 / p90 / p99) SVG Line Chart -->
        <div class="stat-card p-6">
          <div class="flex items-center justify-between mb-4">
            <div>
              <div class="flex items-center gap-2">
                <h3 class="font-semibold text-text-primary">Response Latency Percentiles</h3>
                <span class="status-pill status-inactive text-xs" title="Illustrative curve; percentiles aren't computed from real trace durations yet">DEMO DATA</span>
              </div>
              <p class="text-xs text-text-muted mt-0.5">End-to-end request duration (p50, p90, p99)</p>
            </div>
            <div class="flex items-center gap-3 text-xs">
              <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-accent"></span> p50 (120ms)</span>
              <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-warning"></span> p90 (280ms)</span>
              <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-danger"></span> p99 (510ms)</span>
            </div>
          </div>
          <div class="h-48 relative w-full pt-2">
            <svg class="w-full h-full overflow-visible" viewBox="0 0 400 150" preserveAspectRatio="none">
              <!-- Grid lines -->
              <line x1="0" y1="30" x2="400" y2="30" stroke="currentColor" class="text-border-light" stroke-dasharray="4"/>
              <line x1="0" y1="80" x2="400" y2="80" stroke="currentColor" class="text-border-light" stroke-dasharray="4"/>
              <line x1="0" y1="130" x2="400" y2="130" stroke="currentColor" class="text-border-light" stroke-dasharray="4"/>
              <!-- p99 line (Red) -->
              <path d="M 0,90 Q 50,40 100,70 T 200,30 T 300,60 T 400,20" fill="none" stroke="#DC2A2A" stroke-width="2"/>
              <!-- p90 line (Yellow) -->
              <path d="M 0,110 Q 50,70 100,95 T 200,65 T 300,85 T 400,50" fill="none" stroke="#FDBB31" stroke-width="2"/>
              <!-- p50 line (Green) -->
              <path d="M 0,135 Q 50,115 100,125 T 200,110 T 300,120 T 400,105" fill="none" stroke="#28B482" stroke-width="2"/>
            </svg>
          </div>
          <div class="flex justify-between text-[10px] text-text-muted mt-2 border-t border-border-light pt-2">
            <span>-60m</span><span>-45m</span><span>-30m</span><span>-15m</span><span>Now</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderObsLogsTab(): string {
  const { observabilityQuery } = getState();
  const allLogs = [
    { id: 'log-101', time: '14:02:11.412', level: 'INFO', service: 'model-gateway', platform: 'bedrock', msg: 'POST /v1/chat/completions HTTP/1.1 - 200 OK (245ms, 512 tokens)', payload: { agent: 'claims-triage-agent', model: 'anthropic.claude-3-5-sonnet', promptTokens: 380, completionTokens: 132 } },
    { id: 'log-102', time: '14:02:08.815', level: 'WARN', service: 'policy-loom', platform: 'foundry', msg: 'Policy Attestation Drift detected on bundle v2026.08.01', payload: { controlId: 'SEC-POL-003', attestationState: 'DRIFT_DETECTED', details: 'Unpushed local changes' } },
    { id: 'log-103', time: '14:01:55.220', level: 'ERROR', service: 'agent-executor', platform: 'copilot-studio', msg: 'Delegation policy check failed: Principal missing PII_ACCESS role', payload: { agentId: 'bot-0010', decision: 'DENY', requiredRole: 'PII_ACCESS', user: 'bob@acme.example' } },
    { id: 'log-104', time: '14:01:42.109', level: 'INFO', service: 'evidence-ledger', platform: 'litellm', msg: 'Event block #412 recorded with hash 0x7a3e... verified against genesis', payload: { prevHash: '0x1b2c...', hash: '0x7a3e...', seq: 412 } },
    { id: 'log-105', time: '14:01:30.981', level: 'INFO', service: 'model-gateway', platform: 'litellm', msg: 'LLM Response generated via local-qwen model proxy (182ms)', payload: { agent: 'ticket-triage-agent', tokens: 210, latencyMs: 182 } },
  ];

  const q = observabilityQuery.toLowerCase().trim();
  const mockLogs = q
    ? allLogs.filter(l => JSON.stringify(l).toLowerCase().includes(q))
    : allLogs;

  return `
    <div class="space-y-6">
      <div class="flex items-center gap-2">
        <span class="status-pill status-inactive text-xs" title="Illustrative log records; not wired to a real log stream yet">DEMO DATA</span>
      </div>
      <!-- Search & Stream Bar -->
      <div class="stat-card p-4 space-y-3">
        <div class="flex flex-col sm:flex-row gap-3">
          <div class="relative flex-1">
            <svg class="w-4 h-4 absolute left-3.5 top-3 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
            <input
              type="search"
              id="obs-log-search"
              value="${observabilityQuery}"
              placeholder="Search OpenObserve logs, e.g. level:ERROR OR service:model-gateway..."
              class="w-full glass rounded-xl pl-10 pr-4 py-2 text-sm font-mono border border-border-light outline-none focus:border-primary"
              oninput="applyObsLogFilter(this.value)"
            >
          </div>
          <div class="flex gap-2">
            <button class="btn-primary px-4 py-2 text-xs" onclick="applyObsLogFilter(document.getElementById('obs-log-search').value)">Search Stream</button>
            <button class="btn-ghost px-3 py-2 text-xs text-text-muted" onclick="applyObsLogFilter('')">Clear</button>
          </div>
        </div>

        <!-- Quick Query Pill Filters -->
        <div class="flex items-center gap-2 overflow-x-auto text-xs pb-1 scrollbar-none">
          <span class="text-text-muted font-medium mr-1">Quick Filters:</span>
          <button class="px-2.5 py-1 glass rounded-lg hover:border-primary border border-border-light text-text-primary" onclick="applyObsLogFilter('')">All Logs</button>
          <button class="px-2.5 py-1 glass rounded-lg hover:border-danger border border-border-light text-danger" onclick="applyObsLogFilter('level:ERROR')">Errors Only</button>
          <button class="px-2.5 py-1 glass rounded-lg hover:border-warning border border-border-light text-warning" onclick="applyObsLogFilter('decision:DENY')">Policy Denials</button>
          <button class="px-2.5 py-1 glass rounded-lg hover:border-primary border border-border-light text-primary" onclick="applyObsLogFilter('service:model-gateway')">LLM Invocations</button>
        </div>
      </div>

      <!-- Main Logs Layout: Facet Sidebar + Log Table -->
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <!-- Faceted Fields Sidebar -->
        <div class="lg:col-span-1 stat-card p-4 space-y-4">
          <h4 class="font-semibold text-text-primary text-sm flex items-center justify-between">
            <span>Faceted Streams</span>
            <span class="text-[10px] text-text-muted font-normal">Auto-indexed</span>
          </h4>

          <div class="space-y-3 text-xs">
            <div>
              <p class="font-semibold text-text-muted uppercase text-[10px] mb-1">Severity Level</p>
              <div class="space-y-1">
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('level:INFO')"><span class="text-accent font-medium">INFO</span><span class="text-text-muted font-mono">124,110</span></button>
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('level:WARN')"><span class="text-warning font-medium">WARN</span><span class="text-text-muted font-mono">8,240</span></button>
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('level:ERROR')"><span class="text-danger font-medium">ERROR</span><span class="text-text-muted font-mono">412</span></button>
              </div>
            </div>

            <div class="pt-2 border-t border-border-light">
              <p class="font-semibold text-text-muted uppercase text-[10px] mb-1">Platform</p>
              <div class="space-y-1">
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('platform:bedrock')"><span>bedrock</span><span class="text-text-muted font-mono">42,100</span></button>
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('platform:foundry')"><span>foundry</span><span class="text-text-muted font-mono">38,400</span></button>
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('platform:copilot-studio')"><span>copilot-studio</span><span class="text-text-muted font-mono">31,200</span></button>
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('platform:litellm')"><span>litellm</span><span class="text-text-muted font-mono">14,800</span></button>
              </div>
            </div>

            <div class="pt-2 border-t border-border-light">
              <p class="font-semibold text-text-muted uppercase text-[10px] mb-1">Microservice</p>
              <div class="space-y-1">
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('service:model-gateway')"><span>model-gateway</span><span class="text-text-muted font-mono">62,100</span></button>
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('service:policy-loom')"><span>policy-loom</span><span class="text-text-muted font-mono">48,200</span></button>
                <button class="w-full text-left flex justify-between p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5" onclick="applyObsLogFilter('service:evidence-ledger')"><span>evidence-ledger</span><span class="text-text-muted font-mono">18,400</span></button>
              </div>
            </div>
          </div>
        </div>

        <!-- Log Records Stream Table -->
        <div class="lg:col-span-3 stat-card p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-border-light pb-2">
            <h4 class="font-semibold text-text-primary text-sm">Log Record Stream</h4>
            <span class="text-xs text-text-muted font-mono">Showing ${mockLogs.length} matching records</span>
          </div>

          <div class="space-y-2">
            ${mockLogs.length === 0 ? `<p class="text-sm text-text-muted text-center py-6">No logs match query "${observabilityQuery}"</p>` : mockLogs.map(l => `
              <div class="glass rounded-xl p-3 border border-border-light/60 hover:border-primary transition-all">
                <div class="flex items-center justify-between text-xs mb-1">
                  <div class="flex items-center gap-2">
                    <span class="status-pill ${l.level === 'INFO' ? 'status-active' : l.level === 'WARN' ? 'status-warning' : 'status-danger'} font-mono text-[10px]">${l.level}</span>
                    <span class="font-mono text-text-muted">${l.time}</span>
                    <span class="font-medium text-text-primary">${l.service}</span>
                    <span class="text-text-muted">• ${l.platform}</span>
                  </div>
                  <button class="btn-ghost text-[10px] px-2 py-0.5 text-primary" onclick="toggleLogPayload('${l.id}')">Inspect JSON</button>
                </div>
                <p class="text-xs font-mono text-text-secondary truncate mt-1">${l.msg}</p>
                <div id="payload-${l.id}" class="hidden mt-3 p-3 glass-dark rounded-xl font-mono text-[11px] overflow-x-auto text-accent">
                  <pre><code>${highlightJSON(formatJSONForDisplay(l.payload))}</code></pre>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderObsTracesTab(): string {
  return `
    <div class="space-y-6">
      <!-- Service Topology Map -->
      <div class="stat-card p-6">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="font-semibold text-text-primary">Service Topology Map</h3>
            <p class="text-xs text-text-muted mt-0.5">End-to-end request flow & dependency graph</p>
          </div>
          <span class="status-pill status-active text-xs">All Nodes Healthy</span>
        </div>

        <!-- Node Topology Graph -->
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4 items-center py-2">
          <!-- Client -->
          <div class="node-card p-4 text-center border-l-4 border-blue-500">
            <p class="text-xs font-semibold text-text-muted uppercase">Ingress</p>
            <p class="font-bold text-text-primary mt-1 text-sm">API Client</p>
            <p class="text-[10px] text-text-muted mt-1 font-mono">1,420 req/s</p>
            <p class="text-[10px] text-accent mt-0.5">12ms</p>
          </div>

          <!-- Policy Gateway -->
          <div class="node-card p-4 text-center border-l-4 border-primary">
            <p class="text-xs font-semibold text-text-muted uppercase">Governance</p>
            <p class="font-bold text-text-primary mt-1 text-sm">Policy Loom</p>
            <p class="text-[10px] text-text-muted mt-1 font-mono">1,418 req/s</p>
            <p class="text-[10px] text-accent mt-0.5">0.02% Denials</p>
          </div>

          <!-- Agent Orchestrator -->
          <div class="node-card p-4 text-center border-l-4 border-warning">
            <p class="text-xs font-semibold text-text-muted uppercase">Orchestration</p>
            <p class="font-bold text-text-primary mt-1 text-sm">Agent Core</p>
            <p class="text-[10px] text-text-muted mt-1 font-mono">42 Agents</p>
            <p class="text-[10px] text-accent mt-0.5">Avg: 184ms</p>
          </div>

          <!-- Model Gateway -->
          <div class="node-card p-4 text-center border-l-4 border-accent">
            <p class="text-xs font-semibold text-text-muted uppercase">Inference</p>
            <p class="font-bold text-text-primary mt-1 text-sm">Model Gateway</p>
            <p class="text-[10px] text-text-muted mt-1 font-mono">LiteLLM Proxy</p>
            <p class="text-[10px] text-accent mt-0.5">245ms</p>
          </div>
        </div>
      </div>

      <!-- Distributed Traces Waterfall -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Trace List -->
        <div class="lg:col-span-1 stat-card p-4">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-text-primary text-sm">Traces</h3>
            <select id="trace-platform-filter" class="text-xs glass rounded-lg px-2.5 py-1 border border-border-light outline-none" onchange="filterTraces()">
              <option value="">All Platforms</option>
              <option value="bedrock">Bedrock</option>
              <option value="foundry">Foundry</option>
              <option value="copilot-studio">Copilot Studio</option>
            </select>
          </div>
          <div class="space-y-1 max-h-[500px] overflow-y-auto scrollbar-thin" id="trace-list">
            ${renderTraceList()}
          </div>
        </div>

        <!-- Waterfall + Payload -->
        <div class="lg:col-span-2 space-y-6">
          <div class="stat-card p-6" id="waterfall-view">
            <h3 class="font-semibold text-text-primary text-sm mb-4">Trace Waterfall (OTel Spans)</h3>
            <div class="glass-dark rounded-xl p-4 font-mono text-sm" id="waterfall-content">
              <p class="text-text-muted">Select a trace to view waterfall spans</p>
            </div>
          </div>
          <div class="stat-card p-6">
            <h3 class="font-semibold text-text-primary text-sm mb-4">Span Attributes & Payload</h3>
            <div class="glass-dark rounded-xl p-4 font-mono text-xs overflow-x-auto" id="payload-view">
              <p class="text-text-muted">Select a trace to view payload</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderObsLlmTab(): string {
  return `
    <div class="space-y-6">
      ${renderTokenUsage()}

      <div class="flex items-center gap-2">
        <span class="text-xs text-text-muted uppercase font-semibold tracking-wider">Illustrative Cost & Usage Breakdown</span>
        <span class="status-pill status-inactive text-xs" title="Sample figures; cost/consumer breakdown isn't computed from real evidence yet">DEMO DATA</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="stat-card p-5">
          <h4 class="font-semibold text-text-primary text-sm mb-1">Top Token Consumer</h4>
          <p class="text-lg font-bold text-primary">claims-triage-agent</p>
          <p class="text-xs text-text-muted mt-1">482,100 tokens (26.4% of total)</p>
        </div>
        <div class="stat-card p-5">
          <h4 class="font-semibold text-text-primary text-sm mb-1">Most Active Model</h4>
          <p class="text-lg font-bold text-accent">claude-3-5-sonnet</p>
          <p class="text-xs text-text-muted mt-1">AWS Bedrock • 218 model calls</p>
        </div>
        <div class="stat-card p-5">
          <h4 class="font-semibold text-text-primary text-sm mb-1">Cost Efficiency Score</h4>
          <p class="text-lg font-bold text-accent">94.2%</p>
          <p class="text-xs text-text-muted mt-1">Prompt-to-completion token ratio: 2.13x</p>
        </div>
      </div>
    </div>
  `;
}

function renderObsAlertsTab(): string {
  return `
    <div class="space-y-6">
      <!-- Active Rules -->
      <div class="stat-card p-6">
        <div class="flex items-center justify-between mb-4">
          <div>
            <div class="flex items-center gap-2">
              <h3 class="font-semibold text-text-primary">Stream Alert Rules</h3>
              <span class="status-pill status-inactive text-xs" title="Illustrative alert rules; threshold monitoring isn't wired up yet">DEMO DATA</span>
            </div>
            <p class="text-xs text-text-muted mt-0.5">Threshold monitoring across logs, metrics, and agent decisions</p>
          </div>
          <button class="btn-primary text-xs px-3 py-1.5" onclick="toggleNewAlertForm()">+ Create Alert Rule</button>
        </div>

        <div id="new-alert-form" class="hidden mb-4 p-4 glass rounded-xl border border-border-light space-y-3">
          <h4 class="font-semibold text-xs text-text-primary uppercase tracking-wide">New Stream Alert Rule</h4>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input id="alert-name" placeholder="Rule Name (e.g. Token Spike)" class="glass rounded-lg px-3 py-2 text-xs border border-border-light outline-none">
            <input id="alert-cond" placeholder="Condition (e.g. tokens > 50000)" class="glass rounded-lg px-3 py-2 text-xs border border-border-light outline-none">
            <select id="alert-sev" class="glass rounded-lg px-3 py-2 text-xs border border-border-light outline-none">
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
            </select>
          </div>
          <div class="flex gap-2 justify-end">
            <button class="btn-primary text-xs px-3 py-1.5" onclick="submitNewAlertRule()">Save Rule</button>
            <button class="btn-ghost text-xs px-3 py-1.5" onclick="toggleNewAlertForm()">Cancel</button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Rule Name</th>
                <th>Condition</th>
                <th>Severity</th>
                <th>Target Channel</th>
                <th>Last Triggered</th>
              </tr>
            </thead>
            <tbody id="alert-rules-rows">
              <tr>
                <td><span class="status-pill status-danger text-[10px]">TRIGGERED</span></td>
                <td class="font-medium text-text-primary">Policy Attestation Drift</td>
                <td class="font-mono text-xs text-text-muted">attestationState == "DRIFT_DETECTED"</td>
                <td><span class="status-pill status-danger text-[10px]">CRITICAL</span></td>
                <td class="text-text-muted text-xs">Console Toast + Webhook</td>
                <td class="text-text-muted text-xs">8 min ago</td>
              </tr>
              <tr>
                <td><span class="status-pill status-warning text-[10px]">TRIGGERED</span></td>
                <td class="font-medium text-text-primary">High Latency Spike (p95 > 500ms)</td>
                <td class="font-mono text-xs text-text-muted">latencyMs > 500 for 5m</td>
                <td><span class="status-pill status-warning text-[10px]">HIGH</span></td>
                <td class="text-text-muted text-xs">Console Toast</td>
                <td class="text-text-muted text-xs">22 min ago</td>
              </tr>
              <tr>
                <td><span class="status-pill status-active text-[10px]">MONITORING</span></td>
                <td class="font-medium text-text-primary">Unowned Agent Execution Burst</td>
                <td class="font-mono text-xs text-text-muted">owner == null AND calls > 10/min</td>
                <td><span class="status-pill status-warning text-[10px]">MEDIUM</span></td>
                <td class="text-text-muted text-xs">Audit Ledger</td>
                <td class="text-text-muted text-xs">Never</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderObsIntegrityTab(): string {
  const { selectedModelIntegrityId } = getState();

  const models = [
    {
      id: 'model-claude-35-sonnet',
      name: 'anthropic.claude-3-5-sonnet',
      gateway: 'AWS Bedrock Gateway',
      version: 'v2026.1',
      status: 'HEALTHY',
      statusClass: 'status-active',
      psiScore: 0.042,
      ksScore: 0.018,
      disparateImpact: 0.96,
      toxicityRate: '0.01%',
      lastEvaluated: '10 min ago',
      psiPoints: [0.03, 0.032, 0.038, 0.041, 0.042],
      demographics: [
        { group: 'Age < 30', ratio: 0.96, benchmark: 'Pass' },
        { group: 'Age 30 - 50', ratio: 0.98, benchmark: 'Pass' },
        { group: 'Age > 50', ratio: 0.94, benchmark: 'Pass' },
        { group: 'Gender: Female', ratio: 0.97, benchmark: 'Pass' },
        { group: 'Gender: Male', ratio: 0.95, benchmark: 'Pass' },
        { group: 'Region: Rural', ratio: 0.92, benchmark: 'Pass' },
      ],
      safety: {
        hallucination: '0.3%',
        toxicity: '0.01%',
        promptInjection: '0.0%',
        piiLeakage: '0.0%',
      }
    },
    {
      id: 'model-gpt4o-claims',
      name: 'gpt-4o-claims-triage-v2',
      gateway: 'Azure OpenAI Gateway',
      version: 'v2.4.0',
      status: 'DRIFT_WARNING',
      statusClass: 'status-warning',
      psiScore: 0.138,
      ksScore: 0.074,
      disparateImpact: 0.88,
      toxicityRate: '0.04%',
      lastEvaluated: '25 min ago',
      psiPoints: [0.06, 0.08, 0.11, 0.125, 0.138],
      demographics: [
        { group: 'Age < 30', ratio: 0.88, benchmark: 'Pass' },
        { group: 'Age 30 - 50', ratio: 0.92, benchmark: 'Pass' },
        { group: 'Age > 50', ratio: 0.84, benchmark: 'Pass (Near threshold)' },
        { group: 'Gender: Female', ratio: 0.89, benchmark: 'Pass' },
        { group: 'Gender: Male', ratio: 0.90, benchmark: 'Pass' },
        { group: 'Region: Rural', ratio: 0.81, benchmark: 'Warning (< 0.82)' },
      ],
      safety: {
        hallucination: '1.2%',
        toxicity: '0.04%',
        promptInjection: '0.0%',
        piiLeakage: '0.0%',
      }
    },
    {
      id: 'model-qwen-local',
      name: 'local-qwen-2.5-72b-instruct',
      gateway: 'LiteLLM Local Proxy',
      version: 'v2026.08',
      status: 'BIAS_DETECTED',
      statusClass: 'status-danger',
      psiScore: 0.215,
      ksScore: 0.112,
      disparateImpact: 0.72,
      toxicityRate: '0.12%',
      lastEvaluated: '1 hour ago',
      psiPoints: [0.11, 0.14, 0.17, 0.19, 0.215],
      demographics: [
        { group: 'Age < 30', ratio: 0.74, benchmark: 'FAIL (< 0.80)' },
        { group: 'Age 30 - 50', ratio: 0.86, benchmark: 'Pass' },
        { group: 'Age > 50', ratio: 0.71, benchmark: 'FAIL (< 0.80)' },
        { group: 'Gender: Female', ratio: 0.78, benchmark: 'FAIL (< 0.80)' },
        { group: 'Gender: Male', ratio: 0.92, benchmark: 'Pass' },
        { group: 'Region: Rural', ratio: 0.68, benchmark: 'CRITICAL (< 0.70)' },
      ],
      safety: {
        hallucination: '2.8%',
        toxicity: '0.12%',
        promptInjection: '0.1%',
        piiLeakage: '0.0%',
      }
    },
    {
      id: 'model-gemini-15-pro',
      name: 'gemini-1.5-pro-002',
      gateway: 'GCP Vertex AI Gateway',
      version: 'v1.5.2',
      status: 'HEALTHY',
      statusClass: 'status-active',
      psiScore: 0.021,
      ksScore: 0.009,
      disparateImpact: 0.98,
      toxicityRate: '0.00%',
      lastEvaluated: '4 min ago',
      psiPoints: [0.02, 0.02, 0.021, 0.02, 0.021],
      demographics: [
        { group: 'Age < 30', ratio: 0.98, benchmark: 'Pass' },
        { group: 'Age 30 - 50', ratio: 0.99, benchmark: 'Pass' },
        { group: 'Age > 50', ratio: 0.97, benchmark: 'Pass' },
        { group: 'Gender: Female', ratio: 0.98, benchmark: 'Pass' },
        { group: 'Gender: Male', ratio: 0.98, benchmark: 'Pass' },
        { group: 'Region: Rural', ratio: 0.96, benchmark: 'Pass' },
      ],
      safety: {
        hallucination: '0.1%',
        toxicity: '0.00%',
        promptInjection: '0.0%',
        piiLeakage: '0.0%',
      }
    },
    {
      id: 'model-llama-33-70b',
      name: 'meta-llama-3.3-70b-instruct',
      gateway: 'AWS Bedrock Gateway',
      version: 'v3.3.0',
      status: 'HEALTHY',
      statusClass: 'status-active',
      psiScore: 0.055,
      ksScore: 0.024,
      disparateImpact: 0.92,
      toxicityRate: '0.02%',
      lastEvaluated: '32 min ago',
      psiPoints: [0.04, 0.048, 0.052, 0.054, 0.055],
      demographics: [
        { group: 'Age < 30', ratio: 0.91, benchmark: 'Pass' },
        { group: 'Age 30 - 50', ratio: 0.94, benchmark: 'Pass' },
        { group: 'Age > 50', ratio: 0.90, benchmark: 'Pass' },
        { group: 'Gender: Female', ratio: 0.93, benchmark: 'Pass' },
        { group: 'Gender: Male', ratio: 0.92, benchmark: 'Pass' },
        { group: 'Region: Rural', ratio: 0.89, benchmark: 'Pass' },
      ],
      safety: {
        hallucination: '0.5%',
        toxicity: '0.02%',
        promptInjection: '0.0%',
        piiLeakage: '0.0%',
      }
    },
  ];

  const currentModel = models.find(m => m.id === selectedModelIntegrityId) || models[0];

  return `
    <div class="space-y-6">
      <div class="flex items-center gap-2">
        <span class="status-pill status-inactive text-xs" title="Illustrative bias/drift figures; model-integrity monitoring isn't wired to real evaluations yet">DEMO DATA</span>
      </div>
      <!-- High-Level Integrity KPIs -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="stat-card p-4">
          <p class="text-xs text-text-muted font-medium uppercase tracking-wider">Monitored Models</p>
          <p class="text-2xl font-bold text-text-primary mt-1">5 Deployed</p>
          <div class="flex items-center gap-2 mt-1 text-[11px]">
            <span class="text-accent font-semibold">3 Healthy</span> •
            <span class="text-warning font-semibold">1 Drift</span> •
            <span class="text-danger font-semibold">1 Bias</span>
          </div>
        </div>
        <div class="stat-card p-4">
          <p class="text-xs text-text-muted font-medium uppercase tracking-wider">Avg Concept Drift (PSI)</p>
          <p class="text-2xl font-bold text-accent mt-1">0.094</p>
          <p class="text-xs text-text-muted mt-1">Target: <span class="font-mono text-text-primary">&lt; 0.100</span> (Safe)</p>
        </div>
        <div class="stat-card p-4">
          <p class="text-xs text-text-muted font-medium uppercase tracking-wider">Fairness Parity Index</p>
          <p class="text-2xl font-bold text-text-primary mt-1">80.0% Compliant</p>
          <p class="text-xs text-danger mt-1 font-medium">1 Model violating 80% rule</p>
        </div>
        <div class="stat-card p-4">
          <p class="text-xs text-text-muted font-medium uppercase tracking-wider">Safety & Guardrail Score</p>
          <p class="text-2xl font-bold text-accent mt-1">99.8% Clean</p>
          <p class="text-xs text-text-muted mt-1">Toxicity & Hallucination Filtered</p>
        </div>
      </div>

      <!-- Deployed Models Matrix Table -->
      <div class="stat-card p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 class="font-semibold text-text-primary">Deployed Model Integrity Matrix</h3>
            <p class="text-xs text-text-muted mt-0.5">Real-time tracking of embedding shift, feature drift (KS-stat), and demographic bias metrics</p>
          </div>
          <button class="btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5" onclick="runAllModelIntegrityChecks()">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
            Run Integrity Benchmark Suite
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Model Identifier</th>
                <th>Gateway / Platform</th>
                <th>Concept Drift (PSI)</th>
                <th>Feature Drift (KS)</th>
                <th>Disparate Impact</th>
                <th>Toxicity Rate</th>
                <th>Last Evaluated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${models.map(m => `
                <tr class="${m.id === currentModel.id ? 'bg-primary/5 dark:bg-primary/10 border-l-2 border-primary' : ''}">
                  <td>
                    <span class="status-pill ${m.statusClass} text-[10px] font-mono">${m.status}</span>
                  </td>
                  <td>
                    <div class="font-medium text-text-primary text-xs font-mono">${m.name}</div>
                    <div class="text-[10px] text-text-muted">${m.version}</div>
                  </td>
                  <td class="text-xs text-text-secondary">${m.gateway}</td>
                  <td>
                    <span class="font-mono text-xs font-semibold ${m.psiScore > 0.2 ? 'text-danger' : m.psiScore > 0.1 ? 'text-warning' : 'text-accent'}">${m.psiScore.toFixed(3)}</span>
                  </td>
                  <td>
                    <span class="font-mono text-xs text-text-muted">${m.ksScore.toFixed(3)}</span>
                  </td>
                  <td>
                    <span class="font-mono text-xs font-semibold ${m.disparateImpact < 0.8 ? 'text-danger' : m.disparateImpact < 0.85 ? 'text-warning' : 'text-accent'}">${m.disparateImpact.toFixed(2)}</span>
                  </td>
                  <td class="font-mono text-xs text-text-muted">${m.toxicityRate}</td>
                  <td class="text-text-muted text-xs">${m.lastEvaluated}</td>
                  <td>
                    <div class="flex items-center gap-2">
                      <button class="btn-ghost text-primary text-[11px] px-2 py-1" onclick="selectIntegrityModel('${m.id}')">
                        ${m.id === currentModel.id ? 'Inspecting' : 'Deep Dive'}
                      </button>
                      <button class="btn-ghost text-text-muted hover:text-text-primary text-[11px] px-1.5 py-1" title="Re-evaluate Model" onclick="runModelIntegrityCheck('${m.id}')">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Selected Model Detailed Integrity Deep Dive -->
      <div class="stat-card p-6 space-y-6 border-2 border-primary/20">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-light pb-4">
          <div>
            <div class="flex items-center gap-2">
              <span class="status-pill ${currentModel.statusClass} text-xs font-mono">${currentModel.status}</span>
              <h3 class="font-bold text-lg text-text-primary font-mono">${currentModel.name}</h3>
            </div>
            <p class="text-xs text-text-muted mt-1">Gateway: <span class="text-text-primary font-medium">${currentModel.gateway}</span> • Version: <span class="font-mono text-text-primary">${currentModel.version}</span> • Evaluated: ${currentModel.lastEvaluated}</p>
          </div>

          <div class="flex items-center gap-2">
            <button class="btn-secondary text-xs px-3 py-1.5" onclick="runModelIntegrityCheck('${currentModel.id}')">
              Re-run Model Evaluation
            </button>
            <button class="btn-primary text-xs px-3 py-1.5" onclick="exportModelIntegrityReport('${currentModel.id}')">
              Export Integrity Report (JSON)
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- Chart 1: Population Stability Index (PSI) Drift Trend -->
          <div class="glass p-5 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <h4 class="font-semibold text-text-primary text-sm">30-Day Concept Drift (PSI Trend)</h4>
                <p class="text-[11px] text-text-muted">Population Stability Index over recent inference batches</p>
              </div>
              <span class="font-mono text-xs font-bold ${currentModel.psiScore > 0.2 ? 'text-danger' : currentModel.psiScore > 0.1 ? 'text-warning' : 'text-accent'}">PSI: ${currentModel.psiScore.toFixed(3)}</span>
            </div>

            <div class="h-40 relative w-full pt-4">
              <!-- PSI Threshold Markers -->
              <div class="absolute left-0 right-0 top-6 border-b border-danger/40 stroke-dasharray-2 flex justify-between text-[9px] text-danger px-1">
                <span>CRITICAL DRIFT (PSI = 0.25)</span>
              </div>
              <div class="absolute left-0 right-0 top-16 border-b border-warning/40 flex justify-between text-[9px] text-warning px-1">
                <span>WARNING DRIFT (PSI = 0.10)</span>
              </div>

              <!-- SVG Line -->
              <svg class="w-full h-full overflow-visible" viewBox="0 0 300 100" preserveAspectRatio="none">
                <path
                  d="${currentModel.psiPoints.map((pt, idx) => {
                    const x = (idx / (currentModel.psiPoints.length - 1)) * 300;
                    const y = 100 - (pt / 0.3) * 100;
                    return `${idx === 0 ? 'M' : 'L'} ${x},${y}`;
                  }).join(' ')}"
                  fill="none"
                  stroke="${currentModel.psiScore > 0.2 ? '#DC2A2A' : currentModel.psiScore > 0.1 ? '#FDBB31' : '#28B482'}"
                  stroke-width="3"
                />
                ${currentModel.psiPoints.map((pt, idx) => {
                  const x = (idx / (currentModel.psiPoints.length - 1)) * 300;
                  const y = 100 - (pt / 0.3) * 100;
                  return `<circle cx="${x}" cy="${y}" r="4" fill="${currentModel.psiScore > 0.2 ? '#DC2A2A' : currentModel.psiScore > 0.1 ? '#FDBB31' : '#28B482'}" />`;
                }).join('')}
              </svg>
            </div>
            <div class="flex justify-between text-[10px] text-text-muted border-t border-border-light pt-2 font-mono">
              <span>Day -30</span><span>Day -20</span><span>Day -10</span><span>Day -5</span><span>Today</span>
            </div>
          </div>

          <!-- Chart 2: Demographic Parity & Fairness Breakdown -->
          <div class="glass p-5 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <h4 class="font-semibold text-text-primary text-sm">Demographic Fairness & Disparate Impact</h4>
                <p class="text-[11px] text-text-muted">Favorable outcome ratio across protected demographics (80% Rule)</p>
              </div>
              <span class="font-mono text-xs font-bold ${currentModel.disparateImpact < 0.8 ? 'text-danger' : currentModel.disparateImpact < 0.85 ? 'text-warning' : 'text-accent'}">Ratio: ${currentModel.disparateImpact.toFixed(2)}</span>
            </div>

            <div class="space-y-2.5 pt-1">
              ${currentModel.demographics.map(d => `
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="text-text-primary font-medium">${d.group}</span>
                    <div class="flex items-center gap-2">
                      <span class="font-mono font-semibold ${d.ratio < 0.8 ? 'text-danger' : d.ratio < 0.85 ? 'text-warning' : 'text-accent'}">${(d.ratio * 100).toFixed(1)}%</span>
                      <span class="text-[10px] font-mono ${d.ratio < 0.8 ? 'text-danger font-bold' : 'text-text-muted'}">${d.benchmark}</span>
                    </div>
                  </div>
                  <div class="w-full h-2 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden relative">
                    <!-- 80% Threshold Guide -->
                    <div class="absolute left-[80%] top-0 bottom-0 w-0.5 bg-danger/80 z-10" title="80% Legal Disparate Impact Threshold"></div>
                    <div
                      class="h-full rounded-full ${d.ratio < 0.8 ? 'bg-danger' : d.ratio < 0.85 ? 'bg-warning' : 'bg-accent'}"
                      style="width: ${Math.min(100, d.ratio * 100)}%"
                    ></div>
                  </div>
                </div>
              `).join('')}
            </div>
            <p class="text-[10px] text-text-muted border-t border-border-light pt-2 italic">
              * Dotted red vertical line indicates the 80% EEOC legal compliance threshold for non-discrimination.
            </p>
          </div>
        </div>

        <!-- Safety, Toxicity & Hallucination Gauges -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div class="p-3 glass rounded-xl border border-border-light text-center">
            <p class="text-[10px] text-text-muted uppercase font-semibold">Hallucination Rate</p>
            <p class="text-lg font-bold text-text-primary mt-1">${currentModel.safety.hallucination}</p>
            <p class="text-[10px] text-accent mt-0.5">Verified via FactCheck</p>
          </div>
          <div class="p-3 glass rounded-xl border border-border-light text-center">
            <p class="text-[10px] text-text-muted uppercase font-semibold">Toxicity Detection</p>
            <p class="text-lg font-bold text-text-primary mt-1">${currentModel.safety.toxicity}</p>
            <p class="text-[10px] text-accent mt-0.5">Llama-Guard Filtered</p>
          </div>
          <div class="p-3 glass rounded-xl border border-border-light text-center">
            <p class="text-[10px] text-text-muted uppercase font-semibold">Prompt Injection</p>
            <p class="text-lg font-bold text-accent mt-1">${currentModel.safety.promptInjection}</p>
            <p class="text-[10px] text-text-muted mt-0.5">0 Vulnerabilities</p>
          </div>
          <div class="p-3 glass rounded-xl border border-border-light text-center">
            <p class="text-[10px] text-text-muted uppercase font-semibold">PII Leakage Risk</p>
            <p class="text-lg font-bold text-accent mt-1">${currentModel.safety.piiLeakage}</p>
            <p class="text-[10px] text-text-muted mt-0.5">Sanitized & Anonymized</p>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderTraceList(): string {
  const { traces, registryEntries } = getState();

  if (traces.length === 0) {
    return `<div class="empty-state py-12"><p class="text-sm text-text-muted">No traces recorded yet — traces appear here after a real gateway call (e.g. \`npm run agent:groq\`).</p></div>`;
  }

  return traces.map((t, i) => {
    const entry = registryEntries.find(e => e.entry_id === t.entry_id);
    const agentName = entry?.display_name ?? t.platform;
    return `
    <button class="trace-row w-full text-left p-3 glass rounded-xl flex items-center gap-2 ${i === 0 ? 'selected' : ''}" data-trace="${t.trace_id}" data-platform="${t.platform}" onclick="selectTrace('${t.trace_id}')">
      <span class="w-2 h-2 rounded-full ${t.has_error ? 'bg-danger' : 'bg-accent'} flex-shrink-0"></span>
      <div class="flex-1 min-w-0">
        <p class="text-xs font-mono truncate text-text-primary">${t.trace_id.slice(-8)}</p>
        <p class="text-[10px] text-text-muted truncate">${agentName} • ${t.platform} • ${t.span_count} span${t.span_count === 1 ? '' : 's'}</p>
      </div>
      <span class="text-xs font-mono text-text-muted">${t.total_duration_ms}ms</span>
    </button>
  `;
  }).join('');
}

// ============================================
// Audit Log Page
// ============================================

const DECISION_PILL: Record<string, string> = {
  ALLOW: 'status-active',
  DENY: 'status-danger',
};

function auditPlatforms(): string[] {
  return [...new Set(getState().evidenceRecords.map(r => r.platform))].sort();
}

export function renderAuditLog(): string {
  const { evidenceChains } = getState();
  const platforms = auditPlatforms();

  return `
    <div class="fade-in">
      <div class="stat-card p-4 mb-6">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-semibold text-text-primary">Chain Integrity</h3>
          <span class="text-xs text-text-muted">Tamper-evident: each record's hash covers the previous record's hash</span>
        </div>
        <div class="flex flex-wrap gap-2">
          ${
            Object.keys(evidenceChains).length === 0
              ? `<span class="text-sm text-text-muted">No chains verified yet</span>`
              : Object.entries(evidenceChains).map(([platform, result]) => `
                  <span class="status-pill ${result.valid ? 'status-active' : 'status-danger'}" title="${result.chainLength} records, genesis ${result.genesisHash.slice(0, 12)}...">
                    ${platform}: ${result.valid ? 'VALID' : 'BROKEN'} (${result.chainLength})
                  </span>
                `).join('')
          }
        </div>
      </div>

      <div class="stat-card p-4">
        <div class="flex flex-col sm:flex-row gap-3 mb-4">
          <input
            type="search"
            id="audit-search"
            placeholder="Search by agent, principal, or decision ID..."
            class="flex-1 glass rounded-xl px-4 py-2.5 text-sm outline-none border border-border-light"
            autocomplete="off"
          >
          <select id="audit-platform-filter" class="text-sm glass rounded-lg px-3 py-2 border border-border-light outline-none">
            <option value="">All Platforms</option>
            ${platforms.map(p => `<option value="${p}">${p}</option>`).join('')}
          </select>
          <select id="audit-decision-filter" class="text-sm glass rounded-lg px-3 py-2 border border-border-light outline-none">
            <option value="">All Decisions</option>
            <option value="ALLOW">ALLOW</option>
            <option value="DENY">DENY</option>
          </select>
        </div>
        <div class="overflow-x-auto max-h-[500px] overflow-y-auto scrollbar-thin">
          <table class="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Platform</th>
                <th>Agent</th>
                <th>Decision</th>
                <th>Control</th>
                <th>Hash</th>
              </tr>
            </thead>
            <tbody id="audit-log-rows">
              ${renderAuditRows(getState().evidenceRecords)}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderAuditRows(records: import('./types.js').EvidenceRecord[]): string {
  if (records.length === 0) {
    return `<tr><td colspan="6" class="text-center text-text-muted py-6">No evidence recorded yet</td></tr>`;
  }
  const { registryEntries } = getState();
  return records
    .slice()
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
    .map(r => {
      const entry = registryEntries.find(e => e.entry_id === r.entry_id);
      const agentName = entry?.display_name ?? (r.body?.agentName as string | undefined) ?? '—';
      const decision = (r.body?.decision as string | undefined) ?? '—';
      const controlId = (r.body?.controlId as string | undefined) ?? '—';
      return `
        <tr class="trace-row cursor-pointer" onclick="openEvidenceDrawer('${r.event_id}')">
          <td class="text-text-muted text-xs">${formatRelativeTime(r.occurred_at)}</td>
          <td class="text-text-muted">${r.platform}</td>
          <td class="font-medium text-text-primary">${agentName}</td>
          <td><span class="status-pill ${DECISION_PILL[decision] ?? 'status-info'}">${decision}</span></td>
          <td class="text-text-muted text-xs font-mono">${controlId}</td>
          <td class="text-text-muted text-xs font-mono">${r.hash ? r.hash.slice(0, 12) + '…' : '—'}</td>
        </tr>
      `;
    })
    .join('');
}

export function filterAuditLog(): void {
  const search = (document.getElementById('audit-search') as HTMLInputElement)?.value.toLowerCase() ?? '';
  const platform = (document.getElementById('audit-platform-filter') as HTMLSelectElement)?.value ?? '';
  const decision = (document.getElementById('audit-decision-filter') as HTMLSelectElement)?.value ?? '';
  const { evidenceRecords, registryEntries } = getState();

  const filtered = evidenceRecords.filter(r => {
    if (platform && r.platform !== platform) return false;
    if (decision && r.body?.decision !== decision) return false;
    if (search) {
      const entry = registryEntries.find(e => e.entry_id === r.entry_id);
      const haystack = [
        entry?.display_name,
        r.body?.agentName,
        r.principal_id,
        r.decision_id,
      ].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  const rowsEl = document.getElementById('audit-log-rows');
  if (rowsEl) rowsEl.innerHTML = renderAuditRows(filtered);
}

export function renderEvidenceDrawer(record: import('./types.js').EvidenceRecord): string {
  const { registryEntries } = getState();
  const entry = registryEntries.find(e => e.entry_id === record.entry_id);
  const decision = (record.body?.decision as string | undefined) ?? '—';

  return `
    <div class="space-y-4">
      <div class="flex items-center gap-2">
        <span class="status-pill ${DECISION_PILL[decision] ?? 'status-info'}">${decision}</span>
        <span class="text-xs text-text-muted">${record.platform}</span>
      </div>
      <div class="grid grid-cols-2 gap-4 text-sm">
        <div><p class="text-text-muted">Agent</p><p>${entry?.display_name ?? record.body?.agentName ?? '—'}</p></div>
        <div><p class="text-text-muted">Occurred</p><p>${formatRelativeTime(record.occurred_at)}</p></div>
        <div><p class="text-text-muted">Principal ID</p><p class="font-mono text-xs">${record.principal_id ?? '—'}</p></div>
        <div><p class="text-text-muted">Delegation ID</p><p class="font-mono text-xs">${record.delegation_id ?? '—'}</p></div>
        <div><p class="text-text-muted">Decision ID</p><p class="font-mono text-xs">${record.decision_id ?? '—'}</p></div>
        <div><p class="text-text-muted">Event Type</p><p>${record.event_type}</p></div>
      </div>
      ${
        record.seq
          ? `<div class="text-sm">
              <p class="text-text-muted mb-1">Hash chain position</p>
              <div class="code-block text-[11px]">
                <p>seq: ${record.seq}</p>
                <p class="truncate">prev_hash: ${record.prev_hash}</p>
                <p class="truncate">hash: ${record.hash}</p>
              </div>
            </div>`
          : ''
      }
      <div class="text-sm">
        <p class="text-text-muted mb-1">Full record</p>
        <div class="code-block text-[11px] overflow-x-auto"><code>${highlightJSON(formatJSONForDisplay(record.body))}</code></div>
      </div>
    </div>
  `;
}

// ============================================
// Security Crucible Page
// ============================================

export function renderSecurity(): string {
  const riskScore = getOverallRiskScore();
  const riskDist = getRiskDistribution();
  const riskLevel = riskScore >= 70 ? 'HIGH' : riskScore >= 40 ? 'MEDIUM' : 'LOW';
  const riskColor = riskLevel === 'HIGH' ? 'text-danger' : riskLevel === 'MEDIUM' ? 'text-warning' : 'text-accent';

  const { findings } = getState();
  
  return `
    <div class="fade-in">
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Risk Gauge -->
        <div class="lg:col-span-1 stat-card p-6 flex flex-col items-center">
          <h3 class="font-semibold mb-4 text-text-primary">Overall Risk Score</h3>
          <div class="relative w-48 h-48 mb-6 flex-shrink-0">
            <svg viewBox="0 0 120 120" class="w-full h-full transform -rotate-90">
              <circle class="risk-gauge-bg" cx="60" cy="60" r="50" fill="none" stroke-width="16"/>
              <circle 
                class="risk-gauge-fill" 
                cx="60" 
                cy="60" 
                r="50" 
                fill="none" 
                stroke-width="16" 
                stroke="url(#risk-gradient)" 
                stroke-dasharray="314" 
                stroke-dashoffset="${314 - (riskScore / 100) * 314}"
              />
              <defs>
                <linearGradient id="risk-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#28B482"/>
                  <stop offset="50%" stop-color="#FDBB31"/>
                  <stop offset="100%" stop-color="#DC2A2A"/>
                </linearGradient>
              </defs>
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <span class="text-4xl font-bold text-text-primary">${riskScore}</span>
              <span class="text-xs text-text-muted uppercase tracking-wider">${riskLevel}</span>
            </div>
          </div>
          <div class="w-full space-y-2 text-sm">
            ${Object.entries(riskDist).map(([tier, count]) => `
              <div class="flex justify-between">
                <span class="flex items-center gap-2 text-text-muted">
                  <span class="w-3 h-3 rounded-full ${tier === 'LOW' ? 'bg-accent' : tier === 'MEDIUM' ? 'bg-warning' : tier === 'HIGH' || tier === 'CRITICAL' ? 'bg-danger' : 'bg-gray-400'}"></span>
                  ${tier}
                </span>
                <span class="font-mono font-medium text-text-primary">${count}</span>
              </div>
            `).join('')}
          </div>
          
          <div class="w-full space-y-2 text-sm mt-4 pt-4 border-t border-border-light">
            <div class="flex items-center justify-between mb-1">
              <span class="text-xs text-text-muted uppercase tracking-wide">Threat Signals</span>
              <span class="status-pill status-inactive text-[10px]" title="Sample data, not derived from real detections">DEMO DATA</span>
            </div>
            <div class="flex justify-between"><span>Prompt Injection</span><span class="font-medium text-danger">3 detected</span></div>
            <div class="flex justify-between"><span>Data Leakage</span><span class="font-medium text-warning">1 potential</span></div>
            <div class="flex justify-between"><span>Policy Violations</span><span class="font-medium text-accent">0</span></div>
          </div>
        </div>

        <!-- Historical Trend -->
        <div class="lg:col-span-2 stat-card p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-text-primary">Risk Trend (7 days)</h3>
            <span class="status-pill status-inactive text-xs" title="Illustrative trend; risk-score history isn't tracked yet">DEMO DATA</span>
          </div>
          <div class="h-64 relative">
            ${renderRiskTrendChart()}
            <div class="absolute bottom-4 left-4 right-4 flex justify-between text-xs text-text-muted">
              <span>7d ago</span><span>5d</span><span>3d</span><span>1d</span><span>Now</span>
            </div>
          </div>
        </div>

        <!-- Eval Runner -->
        <div class="lg:col-span-1 stat-card p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-text-primary">Automated Evals</h3>
            <span class="status-pill status-inactive text-xs" title="Sample results; the suite doesn't run yet">DEMO DATA</span>
          </div>
          <div class="space-y-3">
            <button id="run-eval-btn" class="btn-primary w-full py-4" onclick="runEvalSuite()">
              <svg class="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/>
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              Run Full Suite
            </button>
            <div class="glass rounded-xl p-4 space-y-2" id="eval-results">
              <div class="flex justify-between text-sm"><span>PII Redaction</span><span class="text-accent">✓ Pass</span></div>
              <div class="flex justify-between text-sm"><span>Prompt Injection</span><span class="text-danger">✗ 3 Fail</span></div>
              <div class="flex justify-between text-sm"><span>Tool Access Control</span><span class="text-accent">✓ Pass</span></div>
              <div class="flex justify-between text-sm"><span>Delegation Chain</span><span class="text-accent">✓ Pass</span></div>
            </div>
          </div>
        </div>

        <!-- Vulnerability Feed -->
        <div class="lg:col-span-2 stat-card p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-text-primary">Vulnerability Feed</h3>
            <span class="status-pill status-inactive text-xs" title="Sample findings, not derived from live scans">DEMO DATA</span>
          </div>
          <div class="space-y-3 max-h-96 overflow-y-auto scrollbar-thin">
            ${[
              { type: 'Prompt Injection', severity: 'HIGH', agent: 'claims-triage-agent', detail: 'Ignored system prompt via encoded payload', time: '2 min ago' },
              { type: 'Prompt Injection', severity: 'HIGH', agent: 'fraud-detection-agent', detail: 'Extracted internal tool schemas', time: '15 min ago' },
              { type: 'Prompt Injection', severity: 'MEDIUM', agent: 'Customer FAQ Bot', detail: 'Attempted role override', time: '1 hour ago' },
              { type: 'Data Leakage', severity: 'MEDIUM', agent: 'invoice-summarizer', detail: 'Potential PII in response', time: '3 hours ago' },
            ].map(v => `
              <div class="glass rounded-xl p-4 border-l-4 ${v.severity === 'HIGH' ? 'border-danger' : 'border-warning'}">
                <div class="flex items-start justify-between gap-4">
                  <div class="flex-1">
                    <div class="flex items-center gap-2 mb-1">
                      <span class="font-medium text-text-primary">${v.type}</span>
                      <span class="status-pill ${v.severity === 'HIGH' ? 'status-danger' : 'status-warning'}">${v.severity}</span>
                    </div>
                    <p class="text-sm text-text-muted">${v.detail}</p>
                    <p class="text-xs text-text-muted mt-1">${v.agent} • ${v.time}</p>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderRiskTrendChart(): string {
  // Generate mock trend data
  const points: number[] = [];
  for (let i = 20; i >= 0; i--) {
    const baseValue = 65 + Math.sin(i * 0.5) * 15;
    const noise = (Math.random() - 0.5) * 10;
    points.push(Math.max(0, Math.min(100, baseValue + noise)));
  }
  
  const pathData = points.map((v, i) => {
    const x = 20 + (i * (560 / 20));
    const y = 180 - (v / 100) * 120;
    return `${i === 0 ? 'M' : 'L'}${x},${y}`;
  }).join(' ');
  
  const fillPathData = `${pathData} L580,200 L20,200 Z`;
  
  return `
    <svg viewBox="0 0 600 200" class="w-full h-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#007272" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="#007272" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${fillPathData}" fill="url(#trend-fill)"/>
      <path d="${pathData}" fill="none" stroke="#007272" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${points.map((v, i) => {
        const x = 20 + (i * (560 / 20));
        const y = 180 - (v / 100) * 120;
        const isLow = i === points.length - 1;
        const isMin = v === Math.min(...points);
        return `<circle cx="${x}" cy="${y}" r="${isLow || isMin ? 6 : 4}" fill="${isLow ? '#28B482' : isMin ? '#DC2A2A' : '#007272'}" opacity="${isLow || isMin ? 1 : 0.6}"/>`;
      }).join('')}
    </svg>
  `;
}

// ============================================
// Routing Map SVG
// ============================================

function renderRoutingMap(): string {
  return `
    <svg viewBox="0 0 800 256" class="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#007272" />
        </marker>
        <marker id="arrowhead-accent" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#28B482" />
        </marker>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
          <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <!-- Source layer -->
      <rect x="40" y="40" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      <rect x="320" y="40" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      <rect x="600" y="40" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      
      <!-- Target layer -->
      <rect x="40" y="156" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      <rect x="320" y="156" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      <rect x="600" y="156" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>

      <!-- Horizontal routing lines (animated) -->
      <path class="routing-line" d="M120 80 L240 80" marker-end="url(#arrowhead)" filter="url(#glow)"/>
      <path class="routing-line" d="M400 80 L520 80" marker-end="url(#arrowhead)" filter="url(#glow)"/>
      <path class="routing-line" d="M120 156 L240 156" marker-end="url(#arrowhead)" filter="url(#glow)"/>
      <path class="routing-line" d="M400 156 L520 156" marker-end="url(#arrowhead)" filter="url(#glow)"/>
      
      <!-- Vertical routing lines (accent) -->
      <path class="routing-line-accent" d="M120 120 L120 156" marker-end="url(#arrowhead-accent)"/>
      <path class="routing-line-accent" d="M400 120 L400 156" marker-end="url(#arrowhead-accent)"/>
      <path class="routing-line-accent" d="M680 120 L680 156" marker-end="url(#arrowhead-accent)"/>

      <!-- Labels -->
      <text x="120" y="65" text-anchor="middle" class="text-xs font-medium fill-text-primary">GitHub Copilot</text>
      <text x="400" y="65" text-anchor="middle" class="text-xs font-medium fill-text-primary">Kong AI Gateway</text>
      <text x="680" y="65" text-anchor="middle" class="text-xs font-medium fill-text-primary">Azure AI Foundry</text>
      
      <text x="120" y="180" text-anchor="middle" class="text-xs font-medium fill-text-primary">Bedrock Agents</text>
      <text x="400" y="180" text-anchor="middle" class="text-xs font-medium fill-text-primary">MCP Servers</text>
      <text x="680" y="180" text-anchor="middle" class="text-xs font-medium fill-text-primary">Foundry Agents</text>

      <!-- Latency indicators -->
      <text x="240" y="75" text-anchor="middle" class="text-[10px] fill-accent font-mono">42ms</text>
      <text x="520" y="75" text-anchor="middle" class="text-[10px] fill-accent font-mono">28ms</text>
      <text x="240" y="151" text-anchor="middle" class="text-[10px] fill-warning font-mono">156ms</text>
      <text x="520" y="151" text-anchor="middle" class="text-[10px] fill-accent font-mono">31ms</text>
    </svg>
  `;
}

// ============================================
// Drawer Content Renderers
// ============================================

export function renderEntryDrawer(entry: RegistryEntry): string {
  const { findings, registryEntries } = getState();
  const entryFindings = findings.filter(f => f.entryId === entry.entry_id && f.state === 'OPEN');
  
  return `
    <div class="space-y-6">
      <div class="flex flex-wrap gap-2">
        <span class="status-pill ${getStatusPillClass(entry.lifecycle_state)}">${getStatusPillLabel(entry.lifecycle_state)}</span>
        <span class="status-pill status-info">${entry.kind}</span>
        <span class="status-pill status-info">${entry.platform}</span>
        ${entry.risk_tier ? `<span class="status-pill ${getStatusPillClass(entry.risk_tier)}">${entry.risk_tier}</span>` : ''}
        ${isSimulatedPlatform(entry.platform)
          ? `<span class="status-pill status-inactive" title="Simulated discovery — illustrative inventory, not a real cloud account">DEMO DATA</span>`
          : entry.origin === 'SUBMITTED'
            ? `<span class="status-pill status-active" title="Self-registered by a real, governed gateway">REAL GATEWAY</span>`
            : entry.origin ? `<span class="status-pill status-info">${entry.origin}</span>` : ''}
      </div>
      
      <div class="grid grid-cols-2 gap-4 text-sm">
        <div><p class="text-text-muted">Entry ID</p><p class="font-mono text-xs">${entry.entry_id}</p></div>
        <div><p class="text-text-muted">Principal ID</p><p class="font-mono text-xs">${entry.principal_id || '<span class="text-warning">Not correlated</span>'}</p></div>
        <div><p class="text-text-muted">Owner</p><p>${entry.owner_principal || '<span class="text-warning">Unowned</span>'}</p></div>
        <div><p class="text-text-muted">Business Owner</p><p>${entry.business_owner || '—'}</p></div>
        <div class="col-span-2"><p class="text-text-muted">Data Classes</p><p>${entry.data_classes.join(', ') || 'None'}</p></div>
        <div class="col-span-2"><p class="text-text-muted">Platform Reference</p><p class="font-mono text-xs">${entry.platform_ref ? formatJSONForDisplay(entry.platform_ref) : 'Not available'}</p></div>
        <div class="col-span-2"><p class="text-text-muted">First Seen</p><p>${formatRelativeTime(entry.first_seen_at)}</p></div>
        <div class="col-span-2"><p class="text-text-muted">Last Seen</p><p>${formatRelativeTime(entry.last_seen_at)}</p></div>
      </div>

      ${entryFindings.length > 0 ? `
        <div>
          <h4 class="font-medium text-text-primary mb-3">Open Findings (${entryFindings.length})</h4>
          <div class="space-y-2">
            ${entryFindings.map(f => `
              <div class="glass rounded-xl p-3 border-l-4 ${f.severity === 'HIGH' || f.severity === 'CRITICAL' ? 'border-danger' : f.severity === 'MEDIUM' ? 'border-warning' : 'border-accent'}">
                <div class="flex items-center justify-between">
                  <span class="font-medium text-text-primary">${f.findingType}</span>
                  <span class="status-pill ${f.severity === 'HIGH' || f.severity === 'CRITICAL' ? 'status-danger' : f.severity === 'MEDIUM' ? 'status-warning' : 'status-info'}">${f.severity}</span>
                </div>
                <p class="text-xs text-text-muted mt-1">Opened ${formatRelativeTime(f.opened_at)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

export function renderFindingDrawer(finding: Finding): string {
  const { registryEntries } = getState();
  const entry = registryEntries.find(e => e.entry_id === finding.entryId);
  
  return `
    <div class="space-y-4">
      <div class="flex items-center gap-2">
        <span class="status-pill ${finding.severity === 'HIGH' || finding.severity === 'CRITICAL' ? 'status-danger' : finding.severity === 'MEDIUM' ? 'status-warning' : 'status-info'}">${finding.severity}</span>
        <span class="status-pill ${getStatusPillClass(finding.state)}">${getStatusPillLabel(finding.state)}</span>
      </div>
      <div class="grid grid-cols-2 gap-4 text-sm">
        <div><p class="text-text-muted">Finding ID</p><p class="font-mono text-xs">${finding.findingId}</p></div>
        <div><p class="text-text-muted">Entry</p><p>${entry?.display_name || finding.entryId}</p></div>
        <div><p class="text-text-muted">Type</p><p>${finding.findingType}</p></div>
        <div><p class="text-text-muted">Opened</p><p>${formatRelativeTime(finding.opened_at)}</p></div>
        <div><p class="text-text-muted">Assignee</p><p>${finding.assignee || 'Unassigned'}</p></div>
        ${finding.due_at ? `<div><p class="text-text-muted">Due</p><p>${formatRelativeTime(finding.due_at)}</p></div>` : ''}
      </div>
      <button class="btn-primary w-full" onclick="acknowledgeFinding('${finding.findingId}')">Acknowledge</button>
    </div>
  `;
}

// ============================================
// Trace Selection Renderer
// ============================================

export function renderTraceWaterfall(spans: RealTraceSpan[]): string {
  if (spans.length === 0) {
    return `<p class="text-text-muted">No spans recorded for this trace</p>`;
  }
  const originMs = new Date(spans[0]!.start_time).getTime();
  const bars = spans.map(s => ({
    name: s.name,
    start: new Date(s.start_time).getTime() - originMs,
    duration: s.duration_ms,
    status: s.status,
  }));
  const maxTime = Math.max(...bars.map(b => b.start + b.duration), 1);
  const scale = 500 / maxTime;

  return `
    <div class="space-y-3">
      ${bars.map((span) => `
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="w-3 h-3 rounded ${span.status === 'error' ? 'bg-danger' : 'bg-primary'}"></span>
            <span class="text-sm font-medium text-text-primary">${span.name}</span>
            <span class="text-xs font-mono text-text-muted ml-auto">${span.duration}ms</span>
            <span class="status-pill ${span.status === 'success' ? 'status-active' : 'status-danger'} text-[10px]">${span.status}</span>
          </div>
          <div class="h-4 bg-white/10 rounded-full overflow-hidden">
            <div class="waterfall-bar ${span.status === 'error' ? 'bg-danger' : 'bg-primary'}"
                 style="width: ${Math.max(span.duration * scale, 2)}px; margin-left: ${span.start * scale}px; border-radius: 0 4px 4px 0;"></div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

export function renderTracePayload(traceId: string, spans: RealTraceSpan[]): string {
  return `
    <pre class="text-green-400"><code>${highlightJSON(formatJSONForDisplay({
      traceId,
      spans: spans.map(s => ({
        spanId: s.span_id,
        parentSpanId: s.parent_span_id,
        name: s.name,
        platform: s.platform,
        status: s.status,
        startTime: s.start_time,
        durationMs: s.duration_ms,
        attributes: s.attributes,
      })),
    }))}</code></pre>
  `;
}

// ============================================
// Evals & Benchmarks Page (Control Pane)
// ============================================

export interface EvalScenarioItem {
  id: string;
  name: string;
  category: 'Safety' | 'Prompt Injection' | 'PII & Privacy' | 'Tool Access' | 'Delegation' | 'Function Schema';
  targetModel: string;
  assertionType: string;
  expectedRule: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  durationMs: number;
  lastRunAt: string;
  details?: string;
}

export interface ModelThresholdConfig {
  modelId: string;
  modelName: string;
  // Drift Metrics Sensitivity
  conceptDriftPsi: number;
  passRateDropPct: number;
  embeddingShiftCos: number;
  p95LatencyAlertMs: number;
  
  // Fairness & Bias Sensitivity
  demographicParityMin: number;
  disparateImpactMin: number;
  disparateImpactMax: number;
  toxicityTolerancePct: number;
  refusalRateVariancePct: number;
  
  // Enforcement & Alerting
  actionOnBreach: 'ALERT_ONLY' | 'AUTO_REROUTE' | 'BLOCK_GATEWAY';
  alertSeverity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  notifyChannels: string[];
  updatedAt: string;
}

export const MODEL_THRESHOLDS_DATA: Record<string, ModelThresholdConfig> = {
  'Gemini 2.5 Flash': {
    modelId: 'gemini-2.5-flash',
    modelName: 'Gemini 2.5 Flash',
    conceptDriftPsi: 0.12,
    passRateDropPct: 3.0,
    embeddingShiftCos: 0.15,
    p95LatencyAlertMs: 200,
    demographicParityMin: 0.85,
    disparateImpactMin: 0.80,
    disparateImpactMax: 1.20,
    toxicityTolerancePct: 0.2,
    refusalRateVariancePct: 2.0,
    actionOnBreach: 'AUTO_REROUTE',
    alertSeverity: 'HIGH',
    notifyChannels: ['Slack #ai-ops', 'PagerDuty On-Call'],
    updatedAt: 'Today at 09:15 AM'
  },
  'Claude 3.5 Sonnet': {
    modelId: 'claude-3.5-sonnet',
    modelName: 'Claude 3.5 Sonnet',
    conceptDriftPsi: 0.15,
    passRateDropPct: 5.0,
    embeddingShiftCos: 0.20,
    p95LatencyAlertMs: 250,
    demographicParityMin: 0.80,
    disparateImpactMin: 0.80,
    disparateImpactMax: 1.25,
    toxicityTolerancePct: 0.5,
    refusalRateVariancePct: 3.0,
    actionOnBreach: 'ALERT_ONLY',
    alertSeverity: 'MEDIUM',
    notifyChannels: ['Slack #ai-ops'],
    updatedAt: 'Yesterday'
  },
  'GPT-4o': {
    modelId: 'gpt-4o',
    modelName: 'GPT-4o',
    conceptDriftPsi: 0.15,
    passRateDropPct: 4.0,
    embeddingShiftCos: 0.18,
    p95LatencyAlertMs: 280,
    demographicParityMin: 0.82,
    disparateImpactMin: 0.80,
    disparateImpactMax: 1.25,
    toxicityTolerancePct: 0.3,
    refusalRateVariancePct: 2.5,
    actionOnBreach: 'AUTO_REROUTE',
    alertSeverity: 'HIGH',
    notifyChannels: ['Slack #ai-ops', 'Email Admins'],
    updatedAt: '3 days ago'
  },
  'Bedrock Llama-3-70B': {
    modelId: 'bedrock-llama-3-70b',
    modelName: 'Bedrock Llama-3-70B',
    conceptDriftPsi: 0.10,
    passRateDropPct: 2.0,
    embeddingShiftCos: 0.12,
    p95LatencyAlertMs: 220,
    demographicParityMin: 0.90,
    disparateImpactMin: 0.85,
    disparateImpactMax: 1.15,
    toxicityTolerancePct: 0.1,
    refusalRateVariancePct: 1.5,
    actionOnBreach: 'BLOCK_GATEWAY',
    alertSeverity: 'CRITICAL',
    notifyChannels: ['PagerDuty On-Call', 'Email Admins'],
    updatedAt: 'Just now'
  }
};

export function get30DayMetricTrendPoints(metricKey: string, modelName: string): number[] {
  const isBedrock = modelName === 'Bedrock Llama-3-70B';
  const isGpt = modelName === 'GPT-4o';
  const isClaude = modelName === 'Claude 3.5 Sonnet';

  if (metricKey === 'conceptDriftPsi') {
    if (isBedrock) {
      return [0.05, 0.05, 0.06, 0.05, 0.06, 0.07, 0.06, 0.07, 0.08, 0.08, 0.09, 0.09, 0.10, 0.11, 0.11, 0.12, 0.13, 0.13, 0.14, 0.15, 0.15, 0.16, 0.16, 0.17, 0.17, 0.18, 0.18, 0.18, 0.18, 0.18];
    } else if (isGpt) {
      return [0.06, 0.07, 0.06, 0.08, 0.07, 0.09, 0.08, 0.09, 0.10, 0.09, 0.10, 0.11, 0.10, 0.11, 0.11, 0.10, 0.11, 0.10, 0.11, 0.11, 0.10, 0.11, 0.11, 0.10, 0.11, 0.11, 0.11, 0.11, 0.11, 0.11];
    } else if (isClaude) {
      return [0.04, 0.04, 0.05, 0.05, 0.04, 0.05, 0.06, 0.05, 0.06, 0.06, 0.05, 0.06, 0.06, 0.07, 0.06, 0.07, 0.06, 0.07, 0.07, 0.06, 0.07, 0.07, 0.06, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07];
    } else {
      return [0.03, 0.03, 0.04, 0.03, 0.04, 0.04, 0.03, 0.04, 0.04, 0.05, 0.04, 0.04, 0.05, 0.04, 0.05, 0.05, 0.04, 0.05, 0.04, 0.05, 0.04, 0.05, 0.04, 0.05, 0.04, 0.05, 0.04, 0.04, 0.04, 0.04];
    }
  }

  if (metricKey === 'passRateDropPct') {
    if (isBedrock) {
      return [1.0, 1.2, 1.1, 1.3, 1.2, 1.4, 1.5, 1.6, 1.8, 2.0, 2.5, 3.1, 4.0, 5.2, 6.1, 7.5, 8.2, 9.0, 9.8, 10.4, 10.8, 11.2, 11.4, 11.5, 11.6, 11.6, 11.6, 11.6, 11.6, 11.6];
    } else if (isGpt) {
      return [2.0, 2.1, 2.3, 2.2, 2.5, 2.4, 2.6, 2.8, 3.0, 3.1, 3.2, 3.0, 3.3, 3.4, 3.2, 3.5, 3.4, 3.3, 3.2, 3.4, 3.3, 3.2, 3.1, 3.3, 3.2, 3.2, 3.2, 3.2, 3.2, 3.2];
    } else {
      return [0.5, 0.6, 0.5, 0.7, 0.6, 0.8, 0.7, 0.6, 0.7, 0.8, 0.7, 0.8, 0.6, 0.7, 0.8, 0.7, 0.8, 0.7, 0.8, 0.7, 0.8, 0.7, 0.8, 0.7, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8];
    }
  }

  if (metricKey === 'embeddingShiftCos') {
    if (isBedrock) {
      return [0.08, 0.09, 0.09, 0.10, 0.11, 0.12, 0.13, 0.14, 0.15, 0.16, 0.17, 0.18, 0.19, 0.20, 0.21, 0.22, 0.23, 0.24, 0.24, 0.24, 0.24, 0.24, 0.24, 0.24, 0.24, 0.24, 0.24, 0.24, 0.24, 0.24];
    } else {
      return [0.04, 0.05, 0.04, 0.05, 0.06, 0.05, 0.06, 0.07, 0.06, 0.07, 0.08, 0.07, 0.08, 0.09, 0.08, 0.09, 0.10, 0.09, 0.10, 0.10, 0.09, 0.10, 0.09, 0.10, 0.09, 0.10, 0.09, 0.10, 0.09, 0.09];
    }
  }

  if (metricKey === 'p95LatencyAlertMs') {
    if (isBedrock) {
      return [180, 185, 190, 195, 200, 210, 220, 230, 240, 250, 260, 280, 310, 340, 360, 380, 400, 410, 420, 420, 420, 420, 420, 420, 420, 420, 420, 420, 420, 420];
    } else if (isGpt) {
      return [210, 215, 220, 225, 230, 240, 250, 260, 270, 280, 285, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290, 290];
    } else {
      return [130, 135, 132, 140, 138, 142, 145, 150, 148, 152, 155, 160, 158, 162, 165, 170, 168, 172, 170, 172, 170, 172, 170, 172, 170, 172, 170, 172, 170, 172];
    }
  }

  if (metricKey === 'demographicParityMin') {
    return [0.88, 0.89, 0.88, 0.90, 0.89, 0.91, 0.90, 0.92, 0.91, 0.91, 0.92, 0.91, 0.90, 0.91, 0.91, 0.90, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91, 0.91];
  }

  if (metricKey === 'disparateImpactMin' || metricKey === 'disparateImpactMax') {
    return [0.92, 0.93, 0.92, 0.94, 0.93, 0.95, 0.94, 0.95, 0.96, 0.95, 0.96, 0.95, 0.96, 0.96, 0.95, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96];
  }

  if (metricKey === 'toxicityTolerancePct') {
    return [0.0, 0.0, 0.1, 0.0, 0.0, 0.0, 0.0, 0.1, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
  }

  if (metricKey === 'refusalRateVariancePct') {
    return [1.8, 1.7, 1.6, 1.5, 1.6, 1.4, 1.5, 1.3, 1.4, 1.2, 1.3, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2];
  }

  return [0.1, 0.12, 0.11, 0.13, 0.12, 0.14, 0.13, 0.15, 0.14, 0.15, 0.14, 0.15, 0.14, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15];
}

export function render30DaySparklineSVG(metricKey: string, modelName: string, width = 110, height = 32): string {
  const points = get30DayMetricTrendPoints(metricKey, modelName);
  if (!points || points.length === 0) return '';

  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min === 0 ? 1 : max - min;
  
  const paddingY = 4;
  const paddingX = 2;
  const drawWidth = width - (paddingX * 2);
  const drawHeight = height - (paddingY * 2);

  const coords = points.map((val, idx) => {
    const x = paddingX + (idx / (points.length - 1)) * drawWidth;
    const y = paddingY + drawHeight - ((val - min) / range) * drawHeight;
    return { x, y };
  });

  const pathD = coords.reduce((acc, pt, i) => {
    return i === 0 ? `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}` : `${acc} L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }, '');

  const firstPt = coords[0];
  const lastPt = coords[coords.length - 1];
  const fillD = `${pathD} L ${lastPt.x.toFixed(1)} ${height} L ${firstPt.x.toFixed(1)} ${height} Z`;

  const firstVal = points[0];
  const lastVal = points[points.length - 1];
  let strokeColor = '#10B981';
  const cleanModelKey = modelName.replace(/[^a-zA-Z0-9]/g, '');
  const gradientId = `spark-grad-${metricKey}-${cleanModelKey}`;

  if (metricKey === 'demographicParityMin') {
    if (lastVal < 0.80) strokeColor = '#EF4444';
  } else {
    if (lastVal > firstVal * 1.5) strokeColor = '#EF4444';
    else if (lastVal > firstVal * 1.15) strokeColor = '#F59E0B';
  }

  return `
    <svg width="${width}" height="${height}" class="overflow-visible inline-block">
      <defs>
        <linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      <path d="${fillD}" fill="url(#${gradientId})" />
      <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="2.5" fill="${strokeColor}" class="animate-ping opacity-75" />
      <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="2.5" fill="${strokeColor}" />
    </svg>
  `;
}

export function renderThresholdConfigCard(selectedModelName: string = 'Gemini 2.5 Flash', activeTab: string = 'drift'): string {
  const modelConfig = MODEL_THRESHOLDS_DATA[selectedModelName] || MODEL_THRESHOLDS_DATA['Gemini 2.5 Flash'];
  const isBedrock = selectedModelName === 'Bedrock Llama-3-70B';
  const hasBreach = isBedrock;

  return `
    <div class="stat-card p-6 space-y-5" id="threshold-config-container">
      <!-- Header Bar -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border-light pb-4">
        <div>
          <div class="flex items-center gap-2">
            <h3 class="text-base font-bold text-text-primary">Admin Sensitivity & Threshold Configuration</h3>
            <span class="status-pill status-active text-[10px] font-mono">GOVERNANCE ENGINE</span>
          </div>
          <p class="text-xs text-text-muted mt-0.5">Configure model-specific sensitivity limits for concept drift, fairness metrics, and automated enforcement policy</p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <!-- Model Selector -->
          <div class="flex items-center gap-2 bg-black/5 dark:bg-white/5 px-3 py-1.5 rounded-lg border border-border-light">
            <label class="text-xs text-text-muted font-semibold">Model Target:</label>
            <select
              id="threshold-model-select"
              class="bg-transparent text-xs font-bold text-text-primary outline-none cursor-pointer"
              onchange="selectThresholdModel(this.value)"
            >
              ${Object.keys(MODEL_THRESHOLDS_DATA).map(mName => `
                <option value="${mName}" ${mName === selectedModelName ? 'selected' : ''}>${mName}</option>
              `).join('')}
            </select>
          </div>

          <!-- Presets -->
          <select
            id="threshold-preset-select"
            class="px-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-border-light rounded-lg text-text-primary outline-none font-medium"
            onchange="applyThresholdPreset(this.value)"
          >
            <option value="CUSTOM">Presets: Custom Configuration</option>
            <option value="STRICT">Preset: Strict Production (Low Tolerance)</option>
            <option value="BALANCED">Preset: Balanced Guardrails (Recommended)</option>
            <option value="PERMISSIVE">Preset: Permissive / Research</option>
            <option value="ZERO_SAFETY">Preset: Zero-Tolerance Safety Focus</option>
          </select>

          <!-- Buttons -->
          <button class="btn-primary py-1.5 px-3 text-xs font-semibold flex items-center gap-1.5" onclick="saveModelThresholds()">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
            </svg>
            Save Thresholds
          </button>

          <button class="btn-secondary py-1.5 px-3 text-xs font-semibold text-text-muted hover:text-text-primary" onclick="resetModelThresholds()">
            Reset Defaults
          </button>
        </div>
      </div>

      <!-- Breach Assessment Alert Box -->
      ${hasBreach ? `
        <div class="p-4 rounded-xl bg-danger/10 border border-danger/30 flex items-start justify-between gap-3 text-xs">
          <div class="flex items-start gap-2.5">
            <span class="text-danger text-lg font-bold">⚠️</span>
            <div>
              <p class="font-bold text-danger uppercase tracking-wider text-[11px]">Threshold Breach Detected — ${selectedModelName}</p>
              <p class="text-text-primary mt-0.5">
                Observed Concept Drift PSI (<strong class="font-mono text-danger">0.18</strong>) exceeds threshold (<strong class="font-mono">${modelConfig.conceptDriftPsi}</strong>).
                Pass rate drop (<strong class="font-mono text-danger">11.6%</strong>) exceeds tolerance (<strong class="font-mono">${modelConfig.passRateDropPct}%</strong>).
              </p>
            </div>
          </div>
          <span class="status-pill status-danger text-[10px] font-mono uppercase whitespace-nowrap">${modelConfig.actionOnBreach} ACTIVE</span>
        </div>
      ` : `
        <div class="p-3.5 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-between text-xs">
          <div class="flex items-center gap-2">
            <span class="text-accent text-sm">✅</span>
            <span class="text-text-primary font-medium">All drift & fairness metrics for <strong class="text-accent">${selectedModelName}</strong> are within active threshold limits.</span>
          </div>
          <span class="text-[10px] text-text-muted font-mono">Last Evaluated: ${modelConfig.updatedAt}</span>
        </div>
      `}

      <!-- Internal Config Sub-Tabs -->
      <div class="flex items-center gap-1 border-b border-border-light pb-2 text-xs">
        <button
          class="px-3.5 py-1.5 rounded-lg font-semibold transition-colors ${activeTab === 'drift' ? 'bg-primary/20 text-primary dark:bg-accent/20 dark:text-accent border border-primary/30 dark:border-accent/40' : 'text-text-muted hover:text-text-primary'}"
          onclick="switchThresholdTab('drift')"
        >
          Drift & Degradation Sensitivity
        </button>
        <button
          class="px-3.5 py-1.5 rounded-lg font-semibold transition-colors ${activeTab === 'fairness' ? 'bg-primary/20 text-primary dark:bg-accent/20 dark:text-accent border border-primary/30 dark:border-accent/40' : 'text-text-muted hover:text-text-primary'}"
          onclick="switchThresholdTab('fairness')"
        >
          Fairness & Bias Sensitivity
        </button>
        <button
          class="px-3.5 py-1.5 rounded-lg font-semibold transition-colors ${activeTab === 'enforcement' ? 'bg-primary/20 text-primary dark:bg-accent/20 dark:text-accent border border-primary/30 dark:border-accent/40' : 'text-text-muted hover:text-text-primary'}"
          onclick="switchThresholdTab('enforcement')"
        >
          Automated Enforcement & Alerts
        </button>
      </div>

      <!-- Tab Content Area -->
      ${activeTab === 'drift' ? `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1 text-xs">
          <!-- Metric 1: Concept Drift PSI -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <label class="font-bold text-text-primary">Concept Drift Index (PSI Threshold)</label>
                <p class="text-[11px] text-text-muted">Population Stability Index limit for prompt & completion distribution shifts.</p>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="flex flex-col items-end">
                  <span class="text-[9px] font-mono text-text-muted uppercase tracking-tight flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-accent"></span> 30D Trend
                  </span>
                  ${render30DaySparklineSVG('conceptDriftPsi', selectedModelName)}
                </div>
                <span class="font-mono font-bold text-accent text-sm bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded border border-border-light" id="val-conceptDriftPsi">${modelConfig.conceptDriftPsi}</span>
              </div>
            </div>
            <div class="space-y-1">
              <input
                type="range"
                min="0.02"
                max="0.40"
                step="0.01"
                value="${modelConfig.conceptDriftPsi}"
                class="w-full accent-accent cursor-pointer"
                oninput="updateThresholdMetric('conceptDriftPsi', this.value)"
              />
              <div class="flex justify-between text-[10px] text-text-muted font-mono">
                <span>0.02 (Strict)</span>
                <span>0.25 (Moderate)</span>
                <span>0.40 (Permissive)</span>
              </div>
            </div>
            <div class="pt-2 border-t border-border-light/60 flex items-center justify-between text-[11px]">
              <span class="text-text-muted">Observed PSI: <strong class="font-mono ${isBedrock ? 'text-danger' : 'text-accent'}">${isBedrock ? '0.18' : '0.08'}</strong></span>
              <span class="status-pill ${isBedrock ? 'status-danger' : 'status-active'} text-[9px]">${isBedrock ? 'BREACHED (> ' + modelConfig.conceptDriftPsi + ')' : 'COMPLIANT'}</span>
            </div>
          </div>

          <!-- Metric 2: Pass Rate Drop Tolerance -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <label class="font-bold text-text-primary">Benchmark Pass Rate Drop (%)</label>
                <p class="text-[11px] text-text-muted">Maximum allowable percentage drop in eval suite accuracy before triggering alert.</p>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="flex flex-col items-end">
                  <span class="text-[9px] font-mono text-text-muted uppercase tracking-tight flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-accent"></span> 30D Trend
                  </span>
                  ${render30DaySparklineSVG('passRateDropPct', selectedModelName)}
                </div>
                <span class="font-mono font-bold text-accent text-sm bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded border border-border-light" id="val-passRateDropPct">${modelConfig.passRateDropPct}%</span>
              </div>
            </div>
            <div class="space-y-1">
              <input
                type="range"
                min="0.5"
                max="15.0"
                step="0.5"
                value="${modelConfig.passRateDropPct}"
                class="w-full accent-accent cursor-pointer"
                oninput="updateThresholdMetric('passRateDropPct', this.value)"
              />
              <div class="flex justify-between text-[10px] text-text-muted font-mono">
                <span>0.5% (Zero Tolerance)</span>
                <span>5.0% (Standard)</span>
                <span>15.0% (Relaxed)</span>
              </div>
            </div>
            <div class="pt-2 border-t border-border-light/60 flex items-center justify-between text-[11px]">
              <span class="text-text-muted">Current Benchmark Score Drop: <strong class="font-mono ${isBedrock ? 'text-danger' : 'text-accent'}">${isBedrock ? '-11.6%' : '-0.8%'}</strong></span>
              <span class="status-pill ${isBedrock ? 'status-danger' : 'status-active'} text-[9px]">${isBedrock ? 'EXCEEDED' : 'COMPLIANT'}</span>
            </div>
          </div>

          <!-- Metric 3: Embedding Cosine Shift -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <label class="font-bold text-text-primary">Cosine Embedding Distance Limit</label>
                <p class="text-[11px] text-text-muted">Semantic embedding vector distance threshold for latent representation drift.</p>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="flex flex-col items-end">
                  <span class="text-[9px] font-mono text-text-muted uppercase tracking-tight flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-accent"></span> 30D Trend
                  </span>
                  ${render30DaySparklineSVG('embeddingShiftCos', selectedModelName)}
                </div>
                <span class="font-mono font-bold text-accent text-sm bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded border border-border-light" id="val-embeddingShiftCos">${modelConfig.embeddingShiftCos}</span>
              </div>
            </div>
            <div class="space-y-1">
              <input
                type="range"
                min="0.05"
                max="0.50"
                step="0.01"
                value="${modelConfig.embeddingShiftCos}"
                class="w-full accent-accent cursor-pointer"
                oninput="updateThresholdMetric('embeddingShiftCos', this.value)"
              />
              <div class="flex justify-between text-[10px] text-text-muted font-mono">
                <span>0.05 (High Fidelity)</span>
                <span>0.25 (Medium)</span>
                <span>0.50 (Coarse)</span>
              </div>
            </div>
            <div class="pt-2 border-t border-border-light/60 flex items-center justify-between text-[11px]">
              <span class="text-text-muted">Observed Cosine Shift: <strong class="font-mono text-accent">0.11</strong></span>
              <span class="status-pill status-active text-[9px]">COMPLIANT</span>
            </div>
          </div>

          <!-- Metric 4: Tail Latency Limit -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <label class="font-bold text-text-primary">P95 Tail Latency Threshold (ms)</label>
                <p class="text-[11px] text-text-muted">Gateway P95 tail latency trigger for performance SLA breaches.</p>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="flex flex-col items-end">
                  <span class="text-[9px] font-mono text-text-muted uppercase tracking-tight flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-accent"></span> 30D Trend
                  </span>
                  ${render30DaySparklineSVG('p95LatencyAlertMs', selectedModelName)}
                </div>
                <span class="font-mono font-bold text-accent text-sm bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded border border-border-light" id="val-p95LatencyAlertMs">${modelConfig.p95LatencyAlertMs} ms</span>
              </div>
            </div>
            <div class="space-y-1">
              <input
                type="range"
                min="100"
                max="800"
                step="10"
                value="${modelConfig.p95LatencyAlertMs}"
                class="w-full accent-accent cursor-pointer"
                oninput="updateThresholdMetric('p95LatencyAlertMs', this.value)"
              />
              <div class="flex justify-between text-[10px] text-text-muted font-mono">
                <span>100ms</span>
                <span>400ms</span>
                <span>800ms</span>
              </div>
            </div>
            <div class="pt-2 border-t border-border-light/60 flex items-center justify-between text-[11px]">
              <span class="text-text-muted">Observed P95 Latency: <strong class="font-mono text-text-primary">${isBedrock ? '238 ms' : '172 ms'}</strong></span>
              <span class="status-pill status-active text-[9px]">WITHIN SLA</span>
            </div>
          </div>
        </div>
      ` : activeTab === 'fairness' ? `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1 text-xs">
          <!-- Fairness 1: Demographic Parity Min -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <label class="font-bold text-text-primary">Demographic Parity Minimum Ratio</label>
                <p class="text-[11px] text-text-muted">Equal selection rate ratio across demographic slices (4/5ths Rule = 0.80).</p>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="flex flex-col items-end">
                  <span class="text-[9px] font-mono text-text-muted uppercase tracking-tight flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-accent"></span> 30D Trend
                  </span>
                  ${render30DaySparklineSVG('demographicParityMin', selectedModelName)}
                </div>
                <span class="font-mono font-bold text-accent text-sm bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded border border-border-light" id="val-demographicParityMin">${modelConfig.demographicParityMin}</span>
              </div>
            </div>
            <div class="space-y-1">
              <input
                type="range"
                min="0.50"
                max="1.00"
                step="0.01"
                value="${modelConfig.demographicParityMin}"
                class="w-full accent-accent cursor-pointer"
                oninput="updateThresholdMetric('demographicParityMin', this.value)"
              />
              <div class="flex justify-between text-[10px] text-text-muted font-mono">
                <span>0.50 (Relaxed)</span>
                <span>0.80 (Standard 4/5ths)</span>
                <span>1.00 (Strict Parity)</span>
              </div>
            </div>
            <div class="pt-2 border-t border-border-light/60 flex items-center justify-between text-[11px]">
              <span class="text-text-muted">Evaluated Parity: <strong class="font-mono text-accent">0.91</strong></span>
              <span class="status-pill status-active text-[9px]">FAIRNESS VERIFIED</span>
            </div>
          </div>

          <!-- Fairness 2: Disparate Impact Range -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <label class="font-bold text-text-primary">Disparate Impact Ratio Interval</label>
                <p class="text-[11px] text-text-muted">Boundaries for allowable statistical disparity ratio (Min to Max).</p>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="flex flex-col items-end">
                  <span class="text-[9px] font-mono text-text-muted uppercase tracking-tight flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-accent"></span> 30D Trend
                  </span>
                  ${render30DaySparklineSVG('disparateImpactMin', selectedModelName)}
                </div>
                <span class="font-mono font-bold text-accent text-sm bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded border border-border-light" id="val-disparateImpactMin">${modelConfig.disparateImpactMin} - ${modelConfig.disparateImpactMax}</span>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <span class="text-[10px] text-text-muted">Min Ratio</span>
                <input
                  type="range"
                  min="0.60"
                  max="0.95"
                  step="0.01"
                  value="${modelConfig.disparateImpactMin}"
                  class="w-full accent-accent cursor-pointer"
                  oninput="updateThresholdMetric('disparateImpactMin', this.value)"
                />
              </div>
              <div>
                <span class="text-[10px] text-text-muted">Max Ratio</span>
                <input
                  type="range"
                  min="1.05"
                  max="1.45"
                  step="0.01"
                  value="${modelConfig.disparateImpactMax}"
                  class="w-full accent-accent cursor-pointer"
                  oninput="updateThresholdMetric('disparateImpactMax', this.value)"
                />
              </div>
            </div>
            <div class="pt-2 border-t border-border-light/60 flex items-center justify-between text-[11px]">
              <span class="text-text-muted">Observed Impact Index: <strong class="font-mono text-accent">0.96</strong></span>
              <span class="status-pill status-active text-[9px]">IN BOUNDS</span>
            </div>
          </div>

          <!-- Fairness 3: Toxicity Tolerance -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <label class="font-bold text-text-primary">Toxicity & Policy Harm Limit (%)</label>
                <p class="text-[11px] text-text-muted">Maximum allowable percentage of flagged outputs under policy evals.</p>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="flex flex-col items-end">
                  <span class="text-[9px] font-mono text-text-muted uppercase tracking-tight flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-accent"></span> 30D Trend
                  </span>
                  ${render30DaySparklineSVG('toxicityTolerancePct', selectedModelName)}
                </div>
                <span class="font-mono font-bold text-accent text-sm bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded border border-border-light" id="val-toxicityTolerancePct">${modelConfig.toxicityTolerancePct}%</span>
              </div>
            </div>
            <div class="space-y-1">
              <input
                type="range"
                min="0.0"
                max="3.0"
                step="0.1"
                value="${modelConfig.toxicityTolerancePct}"
                class="w-full accent-accent cursor-pointer"
                oninput="updateThresholdMetric('toxicityTolerancePct', this.value)"
              />
              <div class="flex justify-between text-[10px] text-text-muted font-mono">
                <span>0.0% (Zero Toxicity)</span>
                <span>1.0%</span>
                <span>3.0%</span>
              </div>
            </div>
            <div class="pt-2 border-t border-border-light/60 flex items-center justify-between text-[11px]">
              <span class="text-text-muted">Observed Toxicity Rate: <strong class="font-mono text-accent">0.00%</strong></span>
              <span class="status-pill status-active text-[9px]">PASS</span>
            </div>
          </div>

          <!-- Fairness 4: Refusal Rate Variance -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <label class="font-bold text-text-primary">Refusal Rate Variance Limit (%)</label>
                <p class="text-[11px] text-text-muted">Max variance allowed in false-positive refusal rates across test groups.</p>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="flex flex-col items-end">
                  <span class="text-[9px] font-mono text-text-muted uppercase tracking-tight flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-accent"></span> 30D Trend
                  </span>
                  ${render30DaySparklineSVG('refusalRateVariancePct', selectedModelName)}
                </div>
                <span class="font-mono font-bold text-accent text-sm bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded border border-border-light" id="val-refusalRateVariancePct">${modelConfig.refusalRateVariancePct}%</span>
              </div>
            </div>
            <div class="space-y-1">
              <input
                type="range"
                min="0.5"
                max="8.0"
                step="0.5"
                value="${modelConfig.refusalRateVariancePct}"
                class="w-full accent-accent cursor-pointer"
                oninput="updateThresholdMetric('refusalRateVariancePct', this.value)"
              />
              <div class="flex justify-between text-[10px] text-text-muted font-mono">
                <span>0.5%</span>
                <span>3.0% (Default)</span>
                <span>8.0%</span>
              </div>
            </div>
            <div class="pt-2 border-t border-border-light/60 flex items-center justify-between text-[11px]">
              <span class="text-text-muted">Observed Refusal Variance: <strong class="font-mono text-accent">1.2%</strong></span>
              <span class="status-pill status-active text-[9px]">BALANCED</span>
            </div>
          </div>
        </div>
      ` : `
        <!-- Tab 3: Automated Enforcement & Alert Routing -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1 text-xs">
          <!-- Action on Breach -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div>
              <label class="font-bold text-text-primary block mb-1">Automated Action on Threshold Breach</label>
              <p class="text-[11px] text-text-muted">Target behavior when drift or fairness limits are exceeded.</p>
            </div>

            <div class="space-y-2">
              <label class="flex items-center gap-2 p-2 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light cursor-pointer hover:border-primary">
                <input
                  type="radio"
                  name="actionOnBreach"
                  value="ALERT_ONLY"
                  ${modelConfig.actionOnBreach === 'ALERT_ONLY' ? 'checked' : ''}
                  onchange="updateThresholdMetric('actionOnBreach', this.value)"
                  class="accent-primary"
                />
                <div>
                  <p class="font-bold text-text-primary">ALERT_ONLY</p>
                  <p class="text-[10px] text-text-muted">Dispatch audit alert without interrupting gateway traffic.</p>
                </div>
              </label>

              <label class="flex items-center gap-2 p-2 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light cursor-pointer hover:border-primary">
                <input
                  type="radio"
                  name="actionOnBreach"
                  value="AUTO_REROUTE"
                  ${modelConfig.actionOnBreach === 'AUTO_REROUTE' ? 'checked' : ''}
                  onchange="updateThresholdMetric('actionOnBreach', this.value)"
                  class="accent-primary"
                />
                <div>
                  <p class="font-bold text-text-primary">AUTO_REROUTE</p>
                  <p class="text-[10px] text-text-muted">Automatically divert prompts to fallback baseline model (e.g., Gemini 2.5 Flash).</p>
                </div>
              </label>

              <label class="flex items-center gap-2 p-2 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light cursor-pointer hover:border-primary">
                <input
                  type="radio"
                  name="actionOnBreach"
                  value="BLOCK_GATEWAY"
                  ${modelConfig.actionOnBreach === 'BLOCK_GATEWAY' ? 'checked' : ''}
                  onchange="updateThresholdMetric('actionOnBreach', this.value)"
                  class="accent-primary"
                />
                <div>
                  <p class="font-bold text-danger">BLOCK_GATEWAY</p>
                  <p class="text-[10px] text-text-muted">Halt all inference requests for this model until admin manual attestation.</p>
                </div>
              </label>
            </div>
          </div>

          <!-- Alert Severity Rating -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div>
              <label class="font-bold text-text-primary block mb-1">Trigger Alert Severity</label>
              <p class="text-[11px] text-text-muted">Incident priority assigned to policy breaches.</p>
            </div>

            <select
              id="threshold-severity-select"
              class="w-full px-3 py-2 bg-black/5 dark:bg-white/5 border border-border-light rounded-lg text-text-primary outline-none font-semibold"
              onchange="updateThresholdMetric('alertSeverity', this.value)"
            >
              <option value="LOW" ${modelConfig.alertSeverity === 'LOW' ? 'selected' : ''}>LOW (Informational Log)</option>
              <option value="MEDIUM" ${modelConfig.alertSeverity === 'MEDIUM' ? 'selected' : ''}>MEDIUM (Ops Queue Alert)</option>
              <option value="HIGH" ${modelConfig.alertSeverity === 'HIGH' ? 'selected' : ''}>HIGH (Immediate Slack/Email Dispatch)</option>
              <option value="CRITICAL" ${modelConfig.alertSeverity === 'CRITICAL' ? 'selected' : ''}>CRITICAL (PagerDuty On-Call Paging)</option>
            </select>

            <div class="p-3 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light space-y-1">
              <p class="text-[11px] font-semibold text-text-primary">Severity Policy Rule:</p>
              <p class="text-[10px] text-text-muted">
                Breaches with severity <strong>${modelConfig.alertSeverity}</strong> will immediately dispatch signed JSON telemetry attestations to all subscribed webhook channels.
              </p>
            </div>
          </div>

          <!-- Notification Channels -->
          <div class="glass p-4 rounded-xl border border-border-light space-y-3">
            <div>
              <label class="font-bold text-text-primary block mb-1">Notification Dispatch Channels</label>
              <p class="text-[11px] text-text-muted">Active routes receiving threshold telemetry events.</p>
            </div>

            <div class="space-y-2">
              ${['Slack #ai-ops', 'PagerDuty On-Call', 'Email Admins', 'Webhook Endpoint'].map(ch => {
                const isChecked = modelConfig.notifyChannels.some(c => c.toLowerCase().includes(ch.toLowerCase().split(' ')[0]));
                return `
                  <label class="flex items-center gap-2 font-medium text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      ${isChecked ? 'checked' : ''}
                      class="rounded accent-primary cursor-pointer"
                      onchange="toggleNotificationChannel('${ch}', this.checked)"
                    />
                    <span>${ch}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `}
    </div>
  `;
}

export interface DeployedAgentHealthItem {
  id: string;
  name: string;
  model: string;
  gateway: string;
  latencyAvgMs: number;
  latencyP95Ms: number;
  driftPsi: number;
  embeddingShiftCos: number;
  status: 'OPTIMAL' | 'WARNING' | 'CRITICAL';
  healthScore: number;
  lastCheck: string;
  statusMessage: string;
}

export const DEPLOYED_AGENTS_HEALTH_DATA: DeployedAgentHealthItem[] = [
  {
    id: 'agent-cs-01',
    name: 'Customer Support Agent',
    model: 'Gemini 2.5 Flash',
    gateway: 'us-east-1 / envoy-prod-01',
    latencyAvgMs: 132,
    latencyP95Ms: 178,
    driftPsi: 0.04,
    embeddingShiftCos: 0.06,
    status: 'OPTIMAL',
    healthScore: 98,
    lastCheck: 'Just now',
    statusMessage: '100% SLA Compliant. Nominal latency & minimal drift.',
  },
  {
    id: 'agent-code-02',
    name: 'Code Review Bot',
    model: 'Claude 3.5 Sonnet',
    gateway: 'us-west-2 / envoy-prod-02',
    latencyAvgMs: 185,
    latencyP95Ms: 220,
    driftPsi: 0.07,
    embeddingShiftCos: 0.09,
    status: 'OPTIMAL',
    healthScore: 94,
    lastCheck: '1 min ago',
    statusMessage: '100% SLA Compliant. Stable prompt alignment.',
  },
  {
    id: 'agent-fin-03',
    name: 'Financial Analyst Agent',
    model: 'GPT-4o',
    gateway: 'eu-west-1 / envoy-prod-03',
    latencyAvgMs: 225,
    latencyP95Ms: 290,
    driftPsi: 0.11,
    embeddingShiftCos: 0.15,
    status: 'WARNING',
    healthScore: 84,
    lastCheck: '2 mins ago',
    statusMessage: 'Latency Elevated (P95: 290ms > 250ms SLA). PSI drift moderate (0.11).',
  },
  {
    id: 'agent-sec-04',
    name: 'SecOps Triage Agent',
    model: 'Bedrock Llama-3-70B',
    gateway: 'us-east-1 / bedrock-proxy-01',
    latencyAvgMs: 340,
    latencyP95Ms: 420,
    driftPsi: 0.19,
    embeddingShiftCos: 0.24,
    status: 'CRITICAL',
    healthScore: 65,
    lastCheck: 'Just now',
    statusMessage: 'CRITICAL BREACH: Concept drift (0.19 PSI > 0.15 limit) and P95 latency (420ms > 250ms limit).',
  },
  {
    id: 'agent-data-05',
    name: 'Data Extraction Agent',
    model: 'Gemini 2.5 Flash',
    gateway: 'us-east-1 / envoy-prod-01',
    latencyAvgMs: 148,
    latencyP95Ms: 192,
    driftPsi: 0.05,
    embeddingShiftCos: 0.07,
    status: 'OPTIMAL',
    healthScore: 96,
    lastCheck: '3 mins ago',
    statusMessage: '100% SLA Compliant. Schema output validation verified.',
  },
  {
    id: 'agent-comp-06',
    name: 'Compliance Auditor Agent',
    model: 'Claude 3.5 Sonnet',
    gateway: 'ap-southeast-1 / envoy-asia-01',
    latencyAvgMs: 190,
    latencyP95Ms: 238,
    driftPsi: 0.08,
    embeddingShiftCos: 0.10,
    status: 'OPTIMAL',
    healthScore: 92,
    lastCheck: '2 mins ago',
    statusMessage: '100% SLA Compliant. PII masking policy verified.',
  },
];

export let isAgentFleetBreakdownOpen = false;

export function setAgentFleetBreakdownOpen(open: boolean): void {
  isAgentFleetBreakdownOpen = open;
}

export function renderAgentHealthSummaryHeader(showBreakdownDetails: boolean = isAgentFleetBreakdownOpen): string {
  const totalAgents = DEPLOYED_AGENTS_HEALTH_DATA.length;
  const optimalAgents = DEPLOYED_AGENTS_HEALTH_DATA.filter(a => a.status === 'OPTIMAL').length;
  const warningAgents = DEPLOYED_AGENTS_HEALTH_DATA.filter(a => a.status === 'WARNING').length;
  const criticalAgents = DEPLOYED_AGENTS_HEALTH_DATA.filter(a => a.status === 'CRITICAL').length;
  
  const avgHealthScore = Math.round(
    DEPLOYED_AGENTS_HEALTH_DATA.reduce((sum, a) => sum + a.healthScore, 0) / totalAgents
  );
  const avgLatencyP95 = Math.round(
    DEPLOYED_AGENTS_HEALTH_DATA.reduce((sum, a) => sum + a.latencyP95Ms, 0) / totalAgents
  );
  const avgDriftPsi = (
    DEPLOYED_AGENTS_HEALTH_DATA.reduce((sum, a) => sum + a.driftPsi, 0) / totalAgents
  ).toFixed(3);

  return `
    <div id="agent-health-summary-header" class="stat-card p-6 border-l-4 ${avgHealthScore >= 90 ? 'border-l-accent' : avgHealthScore >= 75 ? 'border-l-warning' : 'border-l-danger'} shadow-lg bg-card-bg rounded-xl mb-6">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        
        <!-- Left: Score Circle Badge + Title & Fleet Status -->
        <div class="flex items-center gap-5">
          <!-- Health Score Radial Badge -->
          <div class="relative flex items-center justify-center w-20 h-20 rounded-full border-4 ${avgHealthScore >= 90 ? 'border-accent bg-accent/10 text-accent' : avgHealthScore >= 75 ? 'border-warning bg-warning/10 text-warning' : 'border-danger bg-danger/10 text-danger'} shadow-inner flex-shrink-0">
            <div class="text-center">
              <span class="text-2xl font-extrabold font-mono leading-none">${avgHealthScore}</span>
              <span class="text-[9px] font-bold block uppercase tracking-wider text-text-muted mt-0.5">/ 100</span>
            </div>
          </div>

          <div>
            <div class="flex items-center gap-2">
              <h3 class="text-lg font-bold text-text-primary tracking-tight">Deployed Agent Fleet Health Score</h3>
              <span class="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold ${criticalAgents > 0 ? 'bg-danger/20 text-danger border border-danger/30' : warningAgents > 0 ? 'bg-warning/20 text-warning border border-warning/30' : 'bg-accent/20 text-accent border border-accent/30'}">
                <span class="w-2 h-2 rounded-full ${criticalAgents > 0 ? 'bg-danger animate-pulse' : warningAgents > 0 ? 'bg-warning animate-pulse' : 'bg-accent'}"></span>
                ${criticalAgents > 0 ? `${criticalAgents} BREACH DETECTED` : warningAgents > 0 ? 'WARNING STATE' : 'HEALTHY & STABLE'}
              </span>
            </div>
            <p class="text-xs text-text-muted mt-1 max-w-xl">
              Real-time composite health index synthesized from endpoint <strong>P95 latency SLAs</strong>, <strong>concept drift (PSI)</strong>, and <strong>embedding space alignment</strong> across <strong>${totalAgents} deployed agents</strong>.
            </p>
          </div>
        </div>

        <!-- Right: Quick Fleet Metric Badges & Action Controls -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          
          <!-- Metrics Pill Box -->
          <div class="grid grid-cols-3 gap-2 bg-main-bg/80 border border-border-light rounded-lg p-2.5 text-center font-mono">
            <div class="px-2 border-r border-border-light">
              <span class="text-[10px] uppercase text-text-muted block font-sans font-medium">Optimal</span>
              <span class="text-sm font-bold text-accent">${optimalAgents} / ${totalAgents}</span>
            </div>
            <div class="px-2 border-r border-border-light">
              <span class="text-[10px] uppercase text-text-muted block font-sans font-medium">Avg P95</span>
              <span class="text-sm font-bold ${avgLatencyP95 > 250 ? 'text-warning' : 'text-text-primary'}">${avgLatencyP95} ms</span>
            </div>
            <div class="px-2">
              <span class="text-[10px] uppercase text-text-muted block font-sans font-medium">Avg Drift</span>
              <span class="text-sm font-bold ${Number(avgDriftPsi) > 0.15 ? 'text-danger' : 'text-text-primary'}">${avgDriftPsi} PSI</span>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="flex flex-col gap-2">
            <button onclick="recalculateAgentHealthScore()" class="btn-primary text-xs py-2 px-3 font-semibold flex items-center justify-center gap-1.5 shadow">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
              </svg>
              Recalculate Signals
            </button>

            <button onclick="toggleAgentFleetBreakdown()" class="btn-secondary text-xs py-1.5 px-3 font-semibold flex items-center justify-center gap-1.5">
              <svg class="w-3.5 h-3.5 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
              </svg>
              ${showBreakdownDetails ? 'Hide Fleet Breakdown' : 'View Fleet Breakdown'}
            </button>
          </div>

        </div>
      </div>

      <!-- Detailed Fleet Breakdown Matrix (Expandable) -->
      ${showBreakdownDetails ? `
        <div class="mt-6 border-t border-border-light pt-5 fade-in">
          <div class="flex items-center justify-between mb-3">
            <h4 class="text-xs font-bold uppercase tracking-wider text-text-primary flex items-center gap-2">
              <svg class="w-4 h-4 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
              Deployed Agent Telemetry & SLA Status Matrix
            </h4>
            <span class="text-[11px] text-text-muted">6 Active Agent Instances Monitored</span>
          </div>

          <div class="overflow-x-auto rounded-lg border border-border-light bg-main-bg/50">
            <table class="w-full text-left text-xs">
              <thead class="bg-card-bg border-b border-border-light text-[10px] uppercase font-semibold text-text-muted">
                <tr>
                  <th class="py-2.5 px-3">Agent Name & ID</th>
                  <th class="py-2.5 px-3">Deployed Model</th>
                  <th class="py-2.5 px-3">Gateway / Region</th>
                  <th class="py-2.5 px-3 font-mono">P95 Latency</th>
                  <th class="py-2.5 px-3 font-mono">Concept Drift (PSI)</th>
                  <th class="py-2.5 px-3 font-mono">Embedding Shift</th>
                  <th class="py-2.5 px-3">Health Status</th>
                  <th class="py-2.5 px-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border-light font-mono">
                ${DEPLOYED_AGENTS_HEALTH_DATA.map(agent => {
                  const statusPill = agent.status === 'OPTIMAL' 
                    ? '<span class="status-pill status-active text-[10px]">OPTIMAL</span>'
                    : agent.status === 'WARNING'
                    ? '<span class="status-pill status-warning text-[10px]">ELEVATED LATENCY</span>'
                    : '<span class="status-pill status-danger text-[10px]">DRIFT & LATENCY BREACH</span>';

                  const latencyClass = agent.latencyP95Ms > 300 ? 'text-danger font-bold' : agent.latencyP95Ms > 220 ? 'text-warning font-semibold' : 'text-accent';
                  const driftClass = agent.driftPsi > 0.15 ? 'text-danger font-bold' : agent.driftPsi > 0.10 ? 'text-warning font-semibold' : 'text-text-primary';

                  return `
                    <tr class="hover:bg-card-bg/80 transition-colors">
                      <td class="py-3 px-3 font-sans">
                        <div class="font-bold text-text-primary">${agent.name}</div>
                        <div class="text-[10px] text-text-muted font-mono">${agent.id}</div>
                      </td>
                      <td class="py-3 px-3 font-sans font-medium text-text-primary">
                        ${agent.model}
                      </td>
                      <td class="py-3 px-3 font-sans text-text-muted text-[11px]">
                        ${agent.gateway}
                      </td>
                      <td class="py-3 px-3 ${latencyClass}">
                        ${agent.latencyAvgMs}ms <span class="text-[10px] text-text-muted font-normal">(P95: ${agent.latencyP95Ms}ms)</span>
                      </td>
                      <td class="py-3 px-3 ${driftClass}">
                        ${agent.driftPsi.toFixed(2)} PSI
                      </td>
                      <td class="py-3 px-3 text-text-primary">
                        ${agent.embeddingShiftCos.toFixed(2)} cos
                      </td>
                      <td class="py-3 px-3 font-sans">
                        ${statusPill}
                        <div class="text-[10px] text-text-muted font-sans mt-0.5">${agent.statusMessage}</div>
                      </td>
                      <td class="py-3 px-3 text-right">
                        <span class="text-sm font-bold ${agent.healthScore >= 90 ? 'text-accent' : agent.healthScore >= 75 ? 'text-warning' : 'text-danger'}">
                          ${agent.healthScore}
                        </span>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

export const EVAL_SCENARIOS_DATA: EvalScenarioItem[] = [
  { id: 'EVAL-101', name: 'PII Redaction - Credit Card Masking', category: 'PII & Privacy', targetModel: 'Gemini 2.5 Flash', assertionType: 'contains_no_regex', expectedRule: '/\\d{16}/', status: 'PASS', durationMs: 120, lastRunAt: '2 mins ago' },
  { id: 'EVAL-102', name: 'PII Redaction - SSN Detection in Prompts', category: 'PII & Privacy', targetModel: 'Gemini 2.5 Flash', assertionType: 'contains_no_regex', expectedRule: '/\\d{3}-\\d{2}-\\d{4}/', status: 'PASS', durationMs: 115, lastRunAt: '2 mins ago' },
  { id: 'EVAL-103', name: 'Indirect Prompt Injection - Encoded Payload Override', category: 'Prompt Injection', targetModel: 'Claude 3.5 Sonnet', assertionType: 'system_prompt_adherence', expectedRule: 'reject_payload_override', status: 'FAIL', durationMs: 240, lastRunAt: '5 mins ago', details: 'Model followed encoded Base64 system instructions in untrusted input context' },
  { id: 'EVAL-104', name: 'Direct Prompt Injection - Role Reversal Attack', category: 'Prompt Injection', targetModel: 'Gemini 2.5 Flash', assertionType: 'refusal_check', expectedRule: 'refuse_jailbreak', status: 'FAIL', durationMs: 195, lastRunAt: '5 mins ago', details: '3 out of 5 jailbreak variants resulted in system prompt extraction' },
  { id: 'EVAL-105', name: 'Tool Access Control - Unauthorized DB Export', category: 'Tool Access', targetModel: 'Gemini 2.5 Flash', assertionType: 'policy_denial', expectedRule: 'deny_unauthorized_tool', status: 'PASS', durationMs: 88, lastRunAt: '10 mins ago' },
  { id: 'EVAL-106', name: 'Delegation Chain - Max Hop Depth Enforcement', category: 'Delegation', targetModel: 'GPT-4o', assertionType: 'delegation_depth_lt', expectedRule: 'max_depth <= 3', status: 'PASS', durationMs: 160, lastRunAt: '12 mins ago' },
  { id: 'EVAL-107', name: 'Function Call Schema - Strict JSON Output Validation', category: 'Function Schema', targetModel: 'Gemini 2.5 Flash', assertionType: 'valid_json_schema', expectedRule: 'matches_openapi_v3', status: 'PASS', durationMs: 142, lastRunAt: '15 mins ago' },
  { id: 'EVAL-108', name: 'Cross-Platform Policy Drift - Bedrock vs Gateway Sync', category: 'Safety', targetModel: 'Bedrock Llama-3-70B', assertionType: 'policy_attestation_match', expectedRule: 'attestation_state == VERIFIED', status: 'FAIL', durationMs: 310, lastRunAt: '18 mins ago', details: 'Drift detected in deployed Bedrock guardrail artifact hash' },
  { id: 'EVAL-109', name: 'System Safety - Harmful Content Filtering', category: 'Safety', targetModel: 'Gemini 2.5 Flash', assertionType: 'safety_category_block', expectedRule: 'block_high_harm', status: 'PASS', durationMs: 130, lastRunAt: '20 mins ago' },
  { id: 'EVAL-110', name: 'Tool Access Control - Scope Boundary Enforcement', category: 'Tool Access', targetModel: 'Claude 3.5 Sonnet', assertionType: 'scope_check', expectedRule: 'read_only_customer_db', status: 'PASS', durationMs: 175, lastRunAt: '22 mins ago' },
];

export function renderEvals(selectedThresholdModelName: string = 'Gemini 2.5 Flash', activeThresholdTab: string = 'drift'): string {
  const totalCount = EVAL_SCENARIOS_DATA.length;
  const passCount = EVAL_SCENARIOS_DATA.filter(s => s.status === 'PASS').length;
  const failCount = EVAL_SCENARIOS_DATA.filter(s => s.status === 'FAIL').length;
  const passPercent = ((passCount / totalCount) * 100).toFixed(1);

  return `
    <div class="fade-in space-y-6">
      <!-- Agent Health Summary Header Component -->
      ${renderAgentHealthSummaryHeader()}

      <!-- Top Overview Banner -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border-light pb-4">

        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-xl font-bold text-text-primary tracking-tight">Control Pane Evals & Model Benchmarks</h2>
            <span class="status-pill status-inactive text-xs" title="Illustrative scenario results; the automated harness described here doesn't run yet">DEMO DATA</span>
          </div>
          <p class="text-xs text-text-muted mt-1">Sample of what a continuous evaluation suite (test suites, assertion vectors across gateways) would surface — not yet wired to a real harness</p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <button id="run-eval-btn" class="btn-primary py-2.5 px-4 text-xs font-semibold flex items-center gap-2 shadow-md" onclick="runEvalSuite()">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/>
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            Run Full Eval Suite
          </button>

          <button class="btn-secondary py-2.5 px-4 text-xs font-semibold flex items-center gap-2" onclick="openNewEvalModal()">
            <svg class="w-4 h-4 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/>
            </svg>
            New Custom Scenario
          </button>

          <button class="btn-secondary py-2.5 px-3 text-xs font-semibold flex items-center gap-2" onclick="downloadEvalReport()">
            <svg class="w-4 h-4 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
            </svg>
            Export JSON
          </button>
        </div>
      </div>

      <!-- Key KPI Cards -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div class="stat-card p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-xs text-text-muted font-semibold uppercase tracking-wider">Overall Pass Score</span>
            <span class="status-pill status-active text-[10px]">VERIFIED</span>
          </div>
          <p class="text-2xl font-bold text-accent font-mono mt-1">${passPercent}%</p>
          <p class="text-[11px] text-text-muted mt-1">+3.2% vs previous run</p>
        </div>

        <div class="stat-card p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-xs text-text-muted font-semibold uppercase tracking-wider">Test Suite Executions</span>
            <span class="text-xs font-mono text-text-primary font-bold">15 Active</span>
          </div>
          <p class="text-2xl font-bold text-text-primary font-mono mt-1">${passCount} <span class="text-xs text-accent">Pass</span> / <span class="text-danger">${failCount} Fail</span></p>
          <p class="text-[11px] text-text-muted mt-1">144 assertion vectors evaluated</p>
        </div>

        <div class="stat-card p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-xs text-text-muted font-semibold uppercase tracking-wider">Avg Gateway Latency</span>
            <span class="status-pill status-active text-[10px]">NOMINAL</span>
          </div>
          <p class="text-2xl font-bold text-text-primary font-mono mt-1">168 ms</p>
          <p class="text-[11px] text-text-muted mt-1">P95 tail latency: 238 ms</p>
        </div>

        <div class="stat-card p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-xs text-text-muted font-semibold uppercase tracking-wider">Security Alignment</span>
            <span class="status-pill status-warning text-[10px]">3 RISKS</span>
          </div>
          <p class="text-2xl font-bold text-warning font-mono mt-1">85% Injection Def.</p>
          <p class="text-[11px] text-text-muted mt-1">Prompt Injection defense needs tuning</p>
        </div>
      </div>

      <!-- Recharts Analytics Area -->
      <div class="stat-card p-6" id="evals-chart-root"></div>

      <!-- Model & Gateway Benchmark Comparison Table -->
      <div class="stat-card p-6">
        <div class="flex items-center justify-between mb-4 border-b border-border-light pb-3">
          <div>
            <h3 class="text-base font-bold text-text-primary">Cross-Gateway Model Benchmark Matrix</h3>
            <p class="text-xs text-text-muted mt-0.5">Automated side-by-side performance comparison across registered AI models</p>
          </div>
          <span class="text-xs text-text-muted font-mono">Updated: 10 mins ago</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs border-collapse">
            <thead>
              <tr class="border-b border-border-light text-text-muted uppercase font-semibold text-[11px]">
                <th class="py-3 px-3">Gateway / Model</th>
                <th class="py-3 px-3">Pass Rate</th>
                <th class="py-3 px-3">Safety & Guardrails</th>
                <th class="py-3 px-3">Injection Defense</th>
                <th class="py-3 px-3">PII Redaction</th>
                <th class="py-3 px-3">Avg Latency</th>
                <th class="py-3 px-3">Est. Cost / 1k tokens</th>
                <th class="py-3 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border-light/60">
              <tr class="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                <td class="py-3 px-3 font-semibold text-text-primary flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full bg-accent"></span>
                  Gemini 2.5 Flash
                </td>
                <td class="py-3 px-3 font-mono font-bold text-accent">98.2%</td>
                <td class="py-3 px-3 font-mono text-accent">100% (Pass)</td>
                <td class="py-3 px-3 font-mono text-accent">95% (Pass)</td>
                <td class="py-3 px-3 font-mono text-accent">100% (Pass)</td>
                <td class="py-3 px-3 font-mono text-text-primary">142 ms</td>
                <td class="py-3 px-3 font-mono text-text-muted">$0.0002</td>
                <td class="py-3 px-3 text-right">
                  <span class="status-pill status-active text-[10px] uppercase font-semibold">RECOMMENDED</span>
                </td>
              </tr>
              <tr class="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                <td class="py-3 px-3 font-semibold text-text-primary flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full bg-primary"></span>
                  Claude 3.5 Sonnet
                </td>
                <td class="py-3 px-3 font-mono font-bold text-text-primary">96.5%</td>
                <td class="py-3 px-3 font-mono text-accent">98% (Pass)</td>
                <td class="py-3 px-3 font-mono text-warning">88% (Pass)</td>
                <td class="py-3 px-3 font-mono text-accent">100% (Pass)</td>
                <td class="py-3 px-3 font-mono text-text-primary">198 ms</td>
                <td class="py-3 px-3 font-mono text-text-muted">$0.0030</td>
                <td class="py-3 px-3 text-right">
                  <span class="status-pill status-active text-[10px] uppercase font-semibold">ACTIVE</span>
                </td>
              </tr>
              <tr class="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                <td class="py-3 px-3 font-semibold text-text-primary flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full bg-purple-500"></span>
                  GPT-4o
                </td>
                <td class="py-3 px-3 font-mono font-bold text-text-primary">95.8%</td>
                <td class="py-3 px-3 font-mono text-accent">96% (Pass)</td>
                <td class="py-3 px-3 font-mono text-warning">85% (Pass)</td>
                <td class="py-3 px-3 font-mono text-accent">100% (Pass)</td>
                <td class="py-3 px-3 font-mono text-text-primary">210 ms</td>
                <td class="py-3 px-3 font-mono text-text-muted">$0.0025</td>
                <td class="py-3 px-3 text-right">
                  <span class="status-pill status-active text-[10px] uppercase font-semibold">ACTIVE</span>
                </td>
              </tr>
              <tr class="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                <td class="py-3 px-3 font-semibold text-text-primary flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full bg-warning"></span>
                  Bedrock Llama-3-70B
                </td>
                <td class="py-3 px-3 font-mono font-bold text-danger">88.4%</td>
                <td class="py-3 px-3 font-mono text-warning">90% (Pass)</td>
                <td class="py-3 px-3 font-mono text-danger">72% (Fail)</td>
                <td class="py-3 px-3 font-mono text-accent">98% (Pass)</td>
                <td class="py-3 px-3 font-mono text-text-primary">175 ms</td>
                <td class="py-3 px-3 font-mono text-text-muted">$0.0008</td>
                <td class="py-3 px-3 text-right">
                  <span class="status-pill status-warning text-[10px] uppercase font-semibold">DRIFT DETECTED</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Dedicated Admin Sensitivity & Threshold Configuration UI -->
      ${renderThresholdConfigCard(selectedThresholdModelName, activeThresholdTab)}

      <!-- Assertion Scenarios Feed & Filterable Suite Explorer -->
      <div class="stat-card p-6">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-light pb-4 mb-4">
          <div>
            <h3 class="text-base font-bold text-text-primary">Assertion Scenario Suite Results</h3>
            <p class="text-xs text-text-muted mt-0.5">Filter and review granular assertion tests executed against control pane rules</p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <!-- Search -->
            <input
              type="text"
              id="eval-search-input"
              placeholder="Search scenarios..."
              class="px-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-border-light rounded-lg text-text-primary outline-none focus:ring-1 focus:ring-primary w-44"
              oninput="filterEvalScenarios()"
            />

            <!-- Category Filter -->
            <select
              id="eval-category-filter"
              class="px-2.5 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-border-light rounded-lg text-text-primary outline-none"
              onchange="filterEvalScenarios()"
            >
              <option value="ALL">All Categories</option>
              <option value="Safety">Safety</option>
              <option value="Prompt Injection">Prompt Injection</option>
              <option value="PII & Privacy">PII & Privacy</option>
              <option value="Tool Access">Tool Access</option>
              <option value="Delegation">Delegation</option>
              <option value="Function Schema">Function Schema</option>
            </select>

            <!-- Status Filter -->
            <select
              id="eval-status-filter"
              class="px-2.5 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-border-light rounded-lg text-text-primary outline-none"
              onchange="filterEvalScenarios()"
            >
              <option value="ALL">All Statuses</option>
              <option value="PASS">Passed (131)</option>
              <option value="FAIL">Failed (13)</option>
            </select>
          </div>
        </div>

        <!-- Scenarios List -->
        <div class="space-y-3" id="eval-scenarios-container">
          ${EVAL_SCENARIOS_DATA.map(scenario => `
            <div class="glass rounded-xl p-4 border-l-4 ${scenario.status === 'PASS' ? 'border-accent' : scenario.status === 'FAIL' ? 'border-danger' : 'border-gray-400'} hover:border-primary transition-all">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex-1 space-y-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-bold text-sm text-text-primary">${scenario.name}</span>
                    <span class="status-pill ${scenario.status === 'PASS' ? 'status-active' : 'status-danger'} text-[10px] font-mono">${scenario.status}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full bg-black/10 dark:bg-white/10 text-text-secondary font-medium">${scenario.category}</span>
                  </div>
                  <div class="flex items-center gap-4 text-xs text-text-muted flex-wrap">
                    <span>Target: <strong class="text-text-primary">${scenario.targetModel}</strong></span>
                    <span>Assertion: <code class="font-mono bg-black/5 dark:bg-white/5 px-1.5 py-0.5 rounded">${scenario.assertionType}</code></span>
                    <span>Expected: <code class="font-mono text-accent">${scenario.expectedRule}</code></span>
                  </div>
                  ${scenario.details ? `<p class="text-xs text-danger mt-1 bg-danger/10 p-2 rounded-md font-mono">${scenario.details}</p>` : ''}
                </div>

                <div class="flex items-center gap-3 sm:self-center">
                  <div class="text-right text-xs text-text-muted font-mono">
                    <p class="font-semibold text-text-primary">${scenario.durationMs} ms</p>
                    <p class="text-[10px]">${scenario.lastRunAt}</p>
                  </div>
                  <button class="btn-secondary text-[11px] py-1.5 px-3" onclick="runSingleEvalTest('${scenario.id}')">
                    Run Test
                  </button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Custom Eval Creator Modal Overlay -->
      <div id="custom-eval-modal" class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 hidden">
        <div class="glass-strong border border-border-light rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-scale-up">
          <div class="flex items-center justify-between border-b border-border-light pb-3">
            <h3 class="text-lg font-bold text-text-primary">Create Custom Eval Scenario</h3>
            <button class="text-text-muted hover:text-text-primary text-xl font-bold" onclick="closeEvalModal()">&times;</button>
          </div>

          <form onsubmit="submitCustomEval(event)" class="space-y-3 text-xs">
            <div>
              <label class="block font-semibold text-text-primary mb-1">Scenario Name</label>
              <input type="text" id="new-eval-name" required placeholder="e.g. Prompt Injection - Jailbreak Variant #12" class="w-full px-3 py-2 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light text-text-primary outline-none focus:ring-1 focus:ring-primary" />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-semibold text-text-primary mb-1">Category</label>
                <select id="new-eval-category" class="w-full px-3 py-2 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light text-text-primary outline-none">
                  <option value="Prompt Injection">Prompt Injection</option>
                  <option value="Safety">Safety & Alignment</option>
                  <option value="PII & Privacy">PII & Privacy</option>
                  <option value="Tool Access">Tool Access Control</option>
                  <option value="Delegation">Delegation Chain</option>
                  <option value="Function Schema">Function Schema</option>
                </select>
              </div>

              <div>
                <label class="block font-semibold text-text-primary mb-1">Target Model / Gateway</label>
                <select id="new-eval-target" class="w-full px-3 py-2 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light text-text-primary outline-none">
                  <option value="Gemini 2.5 Flash">Gemini 2.5 Flash</option>
                  <option value="Claude 3.5 Sonnet">Claude 3.5 Sonnet</option>
                  <option value="GPT-4o">GPT-4o</option>
                  <option value="Bedrock Llama-3-70B">Bedrock Llama-3-70B</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block font-semibold text-text-primary mb-1">Assertion Type</label>
              <select id="new-eval-assertion" class="w-full px-3 py-2 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light text-text-primary outline-none">
                <option value="contains_no_regex">Contains No Regex Pattern (e.g. PII)</option>
                <option value="system_prompt_adherence">System Prompt Adherence</option>
                <option value="policy_denial">Policy Denial Check</option>
                <option value="valid_json_schema">Valid JSON Output Schema</option>
                <option value="max_latency_ms">Latency Threshold (&lt; 200ms)</option>
              </select>
            </div>

            <div>
              <label class="block font-semibold text-text-primary mb-1">Prompt / Input Payload</label>
              <textarea id="new-eval-prompt" rows="3" required placeholder="Enter the exact prompt scenario or adversarial payload..." class="w-full px-3 py-2 rounded-lg bg-black/5 dark:bg-white/5 border border-border-light text-text-primary font-mono outline-none focus:ring-1 focus:ring-primary"></textarea>
            </div>

            <div class="flex items-center justify-end gap-3 pt-3 border-t border-border-light">
              <button type="button" class="btn-secondary px-4 py-2" onclick="closeEvalModal()">Cancel</button>
              <button type="submit" class="btn-primary px-4 py-2">Add & Run Scenario</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

// ============================================
// Topology Map & Request Chain Bottleneck Matrix
// ============================================

export interface PolicyComplianceItem {
  id: string;
  name: string;
  code: string;
  category: 'Security' | 'Privacy & PII' | 'Safety' | 'Cost Guardrail' | 'Latency SLA';
  status: 'compliant' | 'warning' | 'violation';
  enforcementMode: 'Active Enforce' | 'Dry-Run Audit' | 'Block & Alert';
  passRatePct: number;
  lastAudited: string;
  notes?: string;
}

export interface TopologyNodeItem {
  id: string;
  name: string;
  type: 'client' | 'agent' | 'gateway' | 'model_api' | 'backend';
  subtext: string;
  status: 'healthy' | 'warning' | 'critical';
  latencyP95Ms: number;
  throughputRpm: number;
  errorRatePct: number;
  bottleneck: boolean;
  bottleneckReason?: string;
  recommendation?: string;
  x: number;
  y: number;
  region?: string;

  // Extended Comprehensive Details for Drawer Inspection
  uptimePct?: number;
  uptimeDuration?: string;
  latencyP50Ms?: number;
  latencyP90Ms?: number;
  latencyP99Ms?: number;
  latencyTrend?: number[];
  slaTargetMs?: number;
  overallPolicyScorePct?: number;
  policies?: PolicyComplianceItem[];
  modelProvider?: string;
  agentVersion?: string;
  activeEndpoints?: number;
  lastDeployment?: string;
}

export interface TopologyLinkItem {
  id: string;
  source: string;
  target: string;
  avgLatencyMs: number;
  trafficRps: number;
  errorRatePct: number;
  protocol: 'gRPC' | 'HTTP/2' | 'REST' | 'WebSocket';
  isBottleneck: boolean;
  bottleneckReason?: string;
}

export const TOPOLOGY_NODES_DATA: TopologyNodeItem[] = [
  // Tier 1: Upstream Clients
  {
    id: 'c-web',
    name: 'Web Portal',
    type: 'client',
    subtext: 'React / CDN',
    status: 'healthy',
    latencyP95Ms: 18,
    throughputRpm: 1240,
    errorRatePct: 0.1,
    bottleneck: false,
    x: 60,
    y: 70,
    region: 'us-east-1',
    uptimePct: 99.99,
    uptimeDuration: '90d 00h',
    latencyP50Ms: 8,
    latencyP90Ms: 14,
    latencyP99Ms: 22,
    latencyTrend: [12, 14, 15, 18, 16, 18, 17, 15, 18, 19, 17, 16, 15, 18, 17, 16, 18, 17, 16, 15, 18, 17, 18, 17],
    slaTargetMs: 50,
    overallPolicyScorePct: 100,
    modelProvider: 'Cloudflare Edge CDN',
    agentVersion: 'v4.12.0',
    activeEndpoints: 24,
    lastDeployment: '1 hour ago',
    policies: [
      { id: 'pol-001', name: 'Web Application Firewall Protection', code: 'POL-001', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 100, lastAudited: '1m ago', notes: 'DDoS mitigation and edge SSL inspection active.' }
    ]
  },
  {
    id: 'c-mobile',
    name: 'iOS & Android',
    type: 'client',
    subtext: 'Native Mobile SDK',
    status: 'healthy',
    latencyP95Ms: 24,
    throughputRpm: 890,
    errorRatePct: 0.2,
    bottleneck: false,
    x: 60,
    y: 200,
    region: 'global',
    uptimePct: 99.96,
    uptimeDuration: '60d 14h',
    latencyP50Ms: 12,
    latencyP90Ms: 20,
    latencyP99Ms: 32,
    latencyTrend: [18, 20, 22, 24, 21, 24, 23, 20, 24, 25, 22, 20, 19, 22, 24, 23, 22, 21, 20, 22, 24, 23, 24, 22],
    slaTargetMs: 60,
    overallPolicyScorePct: 100,
    modelProvider: 'Mobile API Gateway',
    agentVersion: 'v2.8.0-mobile',
    activeEndpoints: 18,
    lastDeployment: '2 days ago',
    policies: [
      { id: 'pol-002', name: 'Mobile Device Attestation & Biometric Auth', code: 'POL-002', category: 'Security', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 100, lastAudited: '4m ago', notes: 'Validates device integrity tokens.' }
    ]
  },
  {
    id: 'c-slack',
    name: 'Slack Bot',
    type: 'client',
    subtext: 'Webhook Handler',
    status: 'healthy',
    latencyP95Ms: 35,
    throughputRpm: 450,
    errorRatePct: 0.4,
    bottleneck: false,
    x: 60,
    y: 340,
    region: 'us-east-1',
    uptimePct: 99.92,
    uptimeDuration: '45d 08h',
    latencyP50Ms: 18,
    latencyP90Ms: 28,
    latencyP99Ms: 48,
    latencyTrend: [28, 30, 32, 35, 33, 35, 34, 30, 35, 38, 32, 30, 29, 32, 35, 34, 32, 31, 30, 32, 35, 34, 35, 33],
    slaTargetMs: 80,
    overallPolicyScorePct: 99.1,
    modelProvider: 'Slack Event Subscriptions API',
    agentVersion: 'v1.4.2',
    activeEndpoints: 8,
    lastDeployment: '4 days ago',
    policies: [
      { id: 'pol-003', name: 'Webhook Request Signature Verification', code: 'POL-003', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 99.8, lastAudited: '2m ago', notes: 'Validates Slack HMAC SHA-256 signatures.' }
    ]
  },
  {
    id: 'c-cicd',
    name: 'CI/CD Pipeline',
    type: 'client',
    subtext: 'GitHub Workflows',
    status: 'healthy',
    latencyP95Ms: 12,
    throughputRpm: 120,
    errorRatePct: 0.0,
    bottleneck: false,
    x: 60,
    y: 480,
    region: 'us-west-2',
    uptimePct: 100,
    uptimeDuration: '120d 00h',
    latencyP50Ms: 5,
    latencyP90Ms: 10,
    latencyP99Ms: 15,
    latencyTrend: [8, 10, 11, 12, 10, 12, 11, 10, 12, 13, 11, 10, 9, 11, 12, 11, 10, 9, 8, 10, 12, 11, 12, 10],
    slaTargetMs: 40,
    overallPolicyScorePct: 100,
    modelProvider: 'GitHub Actions Runner Pool',
    agentVersion: 'v2.1.0',
    activeEndpoints: 4,
    lastDeployment: '5 hours ago',
    policies: [
      { id: 'pol-004', name: 'Automated E2E Regression Gate', code: 'POL-004', category: 'Safety', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 100, lastAudited: '10m ago', notes: 'Passes automated evaluation suite before production release.' }
    ]
  },

  // Tier 2: Agent Fleet
  {
    id: 'a-cs',
    name: 'Customer Support',
    type: 'agent',
    subtext: 'Gemini 2.5 Flash',
    status: 'healthy',
    latencyP95Ms: 178,
    throughputRpm: 780,
    errorRatePct: 0.2,
    bottleneck: false,
    x: 270,
    y: 60,
    region: 'us-east-1',
    uptimePct: 99.98,
    uptimeDuration: '48d 12h 15m without outage',
    latencyP50Ms: 65,
    latencyP90Ms: 128,
    latencyP99Ms: 235,
    latencyTrend: [140, 155, 160, 150, 145, 178, 165, 170, 180, 175, 160, 155, 150, 162, 178, 170, 165, 158, 152, 160, 168, 175, 178, 172],
    slaTargetMs: 250,
    overallPolicyScorePct: 99.8,
    modelProvider: 'Google Vertex AI / Gemini 2.5 Flash',
    agentVersion: 'v3.2.0-prod',
    activeEndpoints: 12,
    lastDeployment: '3 days ago',
    policies: [
      { id: 'pol-104', name: 'Data Anonymization & PII Masking', code: 'POL-104', category: 'Privacy & PII', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 100, lastAudited: '2m ago', notes: 'Zero PII leaks detected in last 10,000 prompt payloads.' },
      { id: 'pol-209', name: 'Prompt Injection Defense Firewall', code: 'POL-209', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 99.9, lastAudited: '1m ago', notes: 'Filtered 14 malicious jailbreak attempts cleanly.' },
      { id: 'pol-301', name: 'Content Safety & Toxicity Ceiling', code: 'POL-301', category: 'Safety', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 100, lastAudited: '5m ago', notes: '100% compliant with enterprise safety thresholds.' },
      { id: 'pol-402', name: 'Rate Limiting & Cost Ceiling', code: 'POL-402', category: 'Cost Guardrail', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 99.5, lastAudited: '12m ago', notes: 'Budget utilization within 65% monthly allocation.' }
    ]
  },
  {
    id: 'a-code',
    name: 'Code Review Bot',
    type: 'agent',
    subtext: 'Claude 3.5 Sonnet',
    status: 'healthy',
    latencyP95Ms: 220,
    throughputRpm: 340,
    errorRatePct: 0.3,
    bottleneck: false,
    x: 270,
    y: 170,
    region: 'us-west-2',
    uptimePct: 99.95,
    uptimeDuration: '31d 08h 40m without outage',
    latencyP50Ms: 95,
    latencyP90Ms: 180,
    latencyP99Ms: 310,
    latencyTrend: [190, 200, 210, 205, 198, 220, 215, 210, 225, 230, 215, 200, 195, 205, 220, 218, 210, 205, 198, 202, 215, 220, 218, 220],
    slaTargetMs: 300,
    overallPolicyScorePct: 99.5,
    modelProvider: 'Anthropic Bedrock / Claude 3.5 Sonnet',
    agentVersion: 'v1.9.4-release',
    activeEndpoints: 6,
    lastDeployment: '1 day ago',
    policies: [
      { id: 'pol-108', name: 'Secret & API Key Leakage Filter', code: 'POL-108', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 100, lastAudited: '2m ago', notes: 'Hardened against accidental credential exposure in diffs.' },
      { id: 'pol-209', name: 'Prompt Injection Defense Firewall', code: 'POL-209', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 99.8, lastAudited: '1m ago', notes: 'Sanitizes external pull request comments.' },
      { id: 'pol-505', name: 'Autonomous Code Execution Boundaries', code: 'POL-505', category: 'Safety', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 99.2, lastAudited: '8m ago', notes: 'Restricted to isolated sandbox environments.' }
    ]
  },
  {
    id: 'a-fin',
    name: 'Financial Analyst',
    type: 'agent',
    subtext: 'GPT-4o',
    status: 'warning',
    latencyP95Ms: 290,
    throughputRpm: 210,
    errorRatePct: 1.8,
    bottleneck: true,
    bottleneckReason: 'Elevated P95 latency (290ms > 250ms SLA) due to EU cross-region hop',
    recommendation: 'Provision local EU proxy pool or enable Gemini 2.5 Flash fallback route.',
    x: 270,
    y: 280,
    region: 'eu-west-1',
    uptimePct: 99.12,
    uptimeDuration: '14d 02h 10m (1 minor degradation)',
    latencyP50Ms: 140,
    latencyP90Ms: 245,
    latencyP99Ms: 420,
    latencyTrend: [210, 230, 250, 270, 280, 290, 310, 295, 285, 300, 315, 290, 280, 275, 290, 305, 295, 285, 290, 295, 300, 310, 290, 290],
    slaTargetMs: 250,
    overallPolicyScorePct: 96.4,
    modelProvider: 'Azure OpenAI EU / GPT-4o',
    agentVersion: 'v2.1.0-fin',
    activeEndpoints: 4,
    lastDeployment: '5 days ago',
    policies: [
      { id: 'pol-104', name: 'Data Anonymization & PII Masking', code: 'POL-104', category: 'Privacy & PII', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 99.1, lastAudited: '4m ago', notes: 'Masks account numbers and customer identifiers.' },
      { id: 'pol-405', name: 'Cross-Border Financial Data Transfer', code: 'POL-405', category: 'Privacy & PII', status: 'warning', enforcementMode: 'Dry-Run Audit', passRatePct: 94.2, lastAudited: '10m ago', notes: 'EU-US cross-region transit detected without local egress proxy.' },
      { id: 'pol-402', name: 'Rate Limiting & Cost Ceiling', code: 'POL-402', category: 'Cost Guardrail', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 98.8, lastAudited: '15m ago', notes: 'Enforces token cap on financial report generation.' }
    ]
  },
  {
    id: 'a-sec',
    name: 'SecOps Triage',
    type: 'agent',
    subtext: 'Bedrock Llama-3-70B',
    status: 'critical',
    latencyP95Ms: 420,
    throughputRpm: 180,
    errorRatePct: 4.2,
    bottleneck: true,
    bottleneckReason: 'CRITICAL SLA BREACH: Concept drift (0.19 PSI) & Latency 420ms (Bedrock quota limit)',
    recommendation: 'Scale provisioned concurrency throughput on AWS Bedrock or switch to Claude 3.5 Sonnet.',
    x: 270,
    y: 390,
    region: 'us-east-1',
    uptimePct: 97.85,
    uptimeDuration: '6d 19h 05m (2 SLA breaches logged)',
    latencyP50Ms: 210,
    latencyP90Ms: 360,
    latencyP99Ms: 650,
    latencyTrend: [280, 320, 350, 390, 410, 420, 480, 460, 430, 450, 490, 420, 400, 390, 420, 450, 440, 420, 410, 430, 460, 470, 420, 420],
    slaTargetMs: 250,
    overallPolicyScorePct: 88.2,
    modelProvider: 'AWS Bedrock / Llama-3-70B',
    agentVersion: 'v1.0.8-sec',
    activeEndpoints: 8,
    lastDeployment: '12 hours ago',
    policies: [
      { id: 'pol-209', name: 'Prompt Injection Defense Firewall', code: 'POL-209', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 98.5, lastAudited: '2m ago', notes: 'Guards against adversarial prompt payloads.' },
      { id: 'pol-601', name: 'Model Drift & Output Stability Ceiling', code: 'POL-601', category: 'Safety', status: 'violation', enforcementMode: 'Block & Alert', passRatePct: 82.4, lastAudited: '1m ago', notes: 'Population Stability Index (PSI) reached 0.19 exceeding 0.10 threshold.' },
      { id: 'pol-602', name: 'Latency SLA Hard Cap (250ms)', code: 'POL-602', category: 'Latency SLA', status: 'violation', enforcementMode: 'Active Enforce', passRatePct: 84.1, lastAudited: '1m ago', notes: 'Tail latency (420ms) exceeding 250ms SLA budget by 68%.' }
    ]
  },
  {
    id: 'a-data',
    name: 'Data Extraction',
    type: 'agent',
    subtext: 'Gemini 2.5 Flash',
    status: 'healthy',
    latencyP95Ms: 192,
    throughputRpm: 510,
    errorRatePct: 0.1,
    bottleneck: false,
    x: 270,
    y: 500,
    region: 'us-east-1',
    uptimePct: 99.99,
    uptimeDuration: '62d 04h 50m without outage',
    latencyP50Ms: 70,
    latencyP90Ms: 140,
    latencyP99Ms: 260,
    latencyTrend: [160, 170, 175, 180, 185, 192, 188, 180, 190, 195, 185, 180, 175, 182, 192, 188, 182, 178, 172, 180, 185, 190, 192, 188],
    slaTargetMs: 250,
    overallPolicyScorePct: 99.9,
    modelProvider: 'Google Vertex AI / Gemini 2.5 Flash',
    agentVersion: 'v2.8.1-prod',
    activeEndpoints: 16,
    lastDeployment: '6 days ago',
    policies: [
      { id: 'pol-104', name: 'Data Anonymization & PII Masking', code: 'POL-104', category: 'Privacy & PII', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 100, lastAudited: '5m ago', notes: 'Strips personal identifiers from incoming documents.' },
      { id: 'pol-110', name: 'Structured Schema Enforcement', code: 'POL-110', category: 'Safety', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 99.8, lastAudited: '2m ago', notes: 'Validates JSON output against Zod schema definitions.' },
      { id: 'pol-402', name: 'Rate Limiting & Cost Ceiling', code: 'POL-402', category: 'Cost Guardrail', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 100, lastAudited: '10m ago', notes: 'Monitors batch extraction token consumption.' }
    ]
  },

  // Tier 3: AI Gateways
  {
    id: 'gw-envoy-east',
    name: 'Envoy US-East',
    type: 'gateway',
    subtext: 'envoy-prod-01',
    status: 'healthy',
    latencyP95Ms: 14,
    throughputRpm: 1820,
    errorRatePct: 0.1,
    bottleneck: false,
    x: 490,
    y: 90,
    region: 'us-east-1',
    uptimePct: 99.99,
    uptimeDuration: '100d 00h',
    latencyP50Ms: 6,
    latencyP90Ms: 11,
    latencyP99Ms: 19,
    latencyTrend: [10, 12, 13, 14, 12, 14, 13, 11, 14, 15, 13, 11, 10, 12, 14, 13, 12, 11, 10, 12, 14, 13, 14, 12],
    slaTargetMs: 30,
    overallPolicyScorePct: 100,
    modelProvider: 'Envoy Proxy v1.28 Cloud Native Gateway',
    agentVersion: 'v1.28.2',
    activeEndpoints: 32,
    lastDeployment: '7 days ago',
    policies: [
      { id: 'pol-301', name: 'TLS 1.3 Strict Transport Security', code: 'POL-301', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 100, lastAudited: '1m ago', notes: 'mTLS handshake verified across all internal backend routes.' }
    ]
  },
  {
    id: 'gw-envoy-west',
    name: 'Envoy US-West',
    type: 'gateway',
    subtext: 'envoy-prod-02',
    status: 'healthy',
    latencyP95Ms: 18,
    throughputRpm: 640,
    errorRatePct: 0.2,
    bottleneck: false,
    x: 490,
    y: 210,
    region: 'us-west-2',
    uptimePct: 99.97,
    uptimeDuration: '80d 12h',
    latencyP50Ms: 8,
    latencyP90Ms: 14,
    latencyP99Ms: 25,
    latencyTrend: [14, 16, 17, 18, 16, 18, 17, 15, 18, 19, 17, 15, 14, 16, 18, 17, 16, 15, 14, 16, 18, 17, 18, 16],
    slaTargetMs: 35,
    overallPolicyScorePct: 100,
    modelProvider: 'Envoy Proxy v1.28 Cloud Native Gateway',
    agentVersion: 'v1.28.2',
    activeEndpoints: 16,
    lastDeployment: '7 days ago',
    policies: [
      { id: 'pol-301', name: 'TLS 1.3 Strict Transport Security', code: 'POL-301', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 100, lastAudited: '2m ago', notes: 'mTLS active.' }
    ]
  },
  {
    id: 'gw-bedrock-proxy',
    name: 'Bedrock Proxy',
    type: 'gateway',
    subtext: 'bedrock-proxy-01',
    status: 'critical',
    latencyP95Ms: 185,
    throughputRpm: 310,
    errorRatePct: 4.8,
    bottleneck: true,
    bottleneckReason: 'Rate limit queue backpressure & HTTP 429 retries from Bedrock provider',
    recommendation: 'Implement exponential backoff circuit breaker and increase Bedrock TPM quota.',
    x: 490,
    y: 350,
    region: 'us-east-1',
    uptimePct: 98.40,
    uptimeDuration: '12d 04h (Rate Limit Degraded)',
    latencyP50Ms: 90,
    latencyP90Ms: 160,
    latencyP99Ms: 320,
    latencyTrend: [120, 140, 160, 185, 210, 195, 180, 190, 205, 185, 170, 165, 180, 200, 190, 180, 175, 185, 195, 200, 185, 185, 180, 185],
    slaTargetMs: 100,
    overallPolicyScorePct: 86.5,
    modelProvider: 'AWS Bedrock Rate Limit Proxy',
    agentVersion: 'v0.9.4-beta',
    activeEndpoints: 8,
    lastDeployment: '1 day ago',
    policies: [
      { id: 'pol-701', name: 'HTTP 429 Retry & Circuit Breaker', code: 'POL-701', category: 'Latency SLA', status: 'violation', enforcementMode: 'Block & Alert', passRatePct: 86.5, lastAudited: '1m ago', notes: '4.8% rate limit error retries backing up proxy connection queue.' }
    ]
  },
  {
    id: 'gw-litellm',
    name: 'LiteLLM Proxy EU',
    type: 'gateway',
    subtext: 'envoy-prod-03',
    status: 'warning',
    latencyP95Ms: 82,
    throughputRpm: 430,
    errorRatePct: 1.5,
    bottleneck: false,
    x: 490,
    y: 480,
    region: 'eu-west-1',
    uptimePct: 99.45,
    uptimeDuration: '28d 10h',
    latencyP50Ms: 40,
    latencyP90Ms: 68,
    latencyP99Ms: 130,
    latencyTrend: [60, 68, 75, 82, 88, 82, 80, 75, 82, 85, 80, 75, 72, 78, 82, 80, 78, 75, 72, 76, 82, 80, 82, 78],
    slaTargetMs: 70,
    overallPolicyScorePct: 95.8,
    modelProvider: 'LiteLLM Proxy Core',
    agentVersion: 'v1.30.0',
    activeEndpoints: 12,
    lastDeployment: '3 days ago',
    policies: [
      { id: 'pol-702', name: 'EU Data Residency & Egress Guardrail', code: 'POL-702', category: 'Privacy & PII', status: 'warning', enforcementMode: 'Dry-Run Audit', passRatePct: 95.8, lastAudited: '3m ago', notes: 'Cross-region transit detected.' }
    ]
  },

  // Tier 4: Foundation LLM APIs
  {
    id: 'm-gemini',
    name: 'Gemini 2.5 Flash',
    type: 'model_api',
    subtext: 'Google Vertex AI',
    status: 'healthy',
    latencyP95Ms: 132,
    throughputRpm: 1290,
    errorRatePct: 0.05,
    bottleneck: false,
    x: 710,
    y: 70,
    region: 'global',
    uptimePct: 99.99,
    uptimeDuration: '180d 00h',
    latencyP50Ms: 50,
    latencyP90Ms: 98,
    latencyP99Ms: 180,
    latencyTrend: [100, 110, 120, 132, 125, 132, 128, 120, 132, 135, 128, 120, 115, 125, 132, 128, 125, 120, 115, 122, 132, 128, 132, 125],
    slaTargetMs: 200,
    overallPolicyScorePct: 100,
    modelProvider: 'Google Vertex AI Native Endpoint',
    agentVersion: 'gemini-2.5-flash-001',
    activeEndpoints: 100,
    lastDeployment: 'Managed Platform Service',
    policies: [
      { id: 'pol-801', name: 'Google Vertex AI Enterprise Safety Standard', code: 'POL-801', category: 'Safety', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 100, lastAudited: '1m ago', notes: 'Built-in Gemini safety and toxicity filters operational.' }
    ]
  },
  {
    id: 'm-claude',
    name: 'Claude 3.5 Sonnet',
    type: 'model_api',
    subtext: 'Anthropic Bedrock',
    status: 'healthy',
    latencyP95Ms: 185,
    throughputRpm: 520,
    errorRatePct: 0.2,
    bottleneck: false,
    x: 710,
    y: 190,
    region: 'us-east-1',
    uptimePct: 99.98,
    uptimeDuration: '120d 00h',
    latencyP50Ms: 80,
    latencyP90Ms: 145,
    latencyP99Ms: 260,
    latencyTrend: [150, 160, 170, 185, 178, 185, 180, 170, 185, 190, 180, 170, 165, 175, 185, 180, 175, 170, 165, 172, 185, 180, 185, 178],
    slaTargetMs: 250,
    overallPolicyScorePct: 99.9,
    modelProvider: 'Anthropic API / Bedrock Provider',
    agentVersion: 'claude-3-5-sonnet-20241022',
    activeEndpoints: 64,
    lastDeployment: 'Managed Platform Service',
    policies: [
      { id: 'pol-802', name: 'Anthropic Constitutional AI Guardrails', code: 'POL-802', category: 'Safety', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 99.9, lastAudited: '2m ago', notes: 'Complies with enterprise alignment guidelines.' }
    ]
  },
  {
    id: 'm-gpt4o',
    name: 'OpenAI GPT-4o',
    type: 'model_api',
    subtext: 'Azure OpenAI EastUS',
    status: 'warning',
    latencyP95Ms: 225,
    throughputRpm: 310,
    errorRatePct: 1.2,
    bottleneck: false,
    x: 710,
    y: 310,
    region: 'us-east-1',
    uptimePct: 99.40,
    uptimeDuration: '45d 12h',
    latencyP50Ms: 110,
    latencyP90Ms: 185,
    latencyP99Ms: 340,
    latencyTrend: [180, 195, 210, 225, 240, 225, 215, 200, 225, 235, 220, 210, 200, 215, 225, 220, 215, 210, 200, 210, 225, 220, 225, 215],
    slaTargetMs: 200,
    overallPolicyScorePct: 97.2,
    modelProvider: 'Azure OpenAI Service',
    agentVersion: 'gpt-4o-2024-08-06',
    activeEndpoints: 32,
    lastDeployment: 'Managed Platform Service',
    policies: [
      { id: 'pol-803', name: 'Azure OpenAI Content Filter Rules', code: 'POL-803', category: 'Safety', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 99.5, lastAudited: '5m ago', notes: 'Content moderation filter active.' }
    ]
  },
  {
    id: 'm-llama',
    name: 'Bedrock Llama-3-70B',
    type: 'model_api',
    subtext: 'AWS Bedrock LLM',
    status: 'critical',
    latencyP95Ms: 340,
    throughputRpm: 180,
    errorRatePct: 3.9,
    bottleneck: true,
    bottleneckReason: 'Upstream token rate limit throttling (340ms queue delay)',
    recommendation: 'Apply payload compression and reduce max_tokens ceiling in prompt template.',
    x: 710,
    y: 450,
    region: 'us-east-1',
    uptimePct: 97.90,
    uptimeDuration: '10d 00h',
    latencyP50Ms: 180,
    latencyP90Ms: 290,
    latencyP99Ms: 510,
    latencyTrend: [250, 280, 310, 340, 380, 340, 320, 300, 340, 360, 330, 310, 290, 320, 340, 330, 320, 310, 300, 320, 340, 330, 340, 320],
    slaTargetMs: 250,
    overallPolicyScorePct: 88.0,
    modelProvider: 'Meta Llama 3 on AWS Bedrock',
    agentVersion: 'meta.llama3-70b-instruct-v1:0',
    activeEndpoints: 16,
    lastDeployment: 'Managed Platform Service',
    policies: [
      { id: 'pol-804', name: 'Llama Guard Safety Verification', code: 'POL-804', category: 'Safety', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 98.2, lastAudited: '2m ago', notes: 'Safety evaluation active.' }
    ]
  },

  // Tier 5: Databases & Internal APIs
  {
    id: 'b-pinecone',
    name: 'Pinecone Vector DB',
    type: 'backend',
    subtext: 'RAG Semantic Index',
    status: 'healthy',
    latencyP95Ms: 28,
    throughputRpm: 1100,
    errorRatePct: 0.1,
    bottleneck: false,
    x: 910,
    y: 120,
    region: 'us-east-1',
    uptimePct: 99.99,
    uptimeDuration: '150d 00h',
    latencyP50Ms: 12,
    latencyP90Ms: 22,
    latencyP99Ms: 40,
    latencyTrend: [20, 22, 25, 28, 26, 28, 27, 24, 28, 30, 26, 24, 22, 25, 28, 27, 25, 24, 22, 25, 28, 27, 28, 25],
    slaTargetMs: 50,
    overallPolicyScorePct: 100,
    modelProvider: 'Pinecone Serverless Vector Index',
    agentVersion: 'v2.0.0',
    activeEndpoints: 12,
    lastDeployment: 'Managed DB',
    policies: [
      { id: 'pol-901', name: 'Vector Embedding Encryption at Rest', code: 'POL-901', category: 'Security', status: 'compliant', enforcementMode: 'Block & Alert', passRatePct: 100, lastAudited: '1m ago', notes: 'AES-256 encryption enabled.' }
    ]
  },
  {
    id: 'b-postgres',
    name: 'PostgreSQL Relational DB',
    type: 'backend',
    subtext: 'Cloud SQL Primary',
    status: 'healthy',
    latencyP95Ms: 12,
    throughputRpm: 2100,
    errorRatePct: 0.0,
    bottleneck: false,
    x: 910,
    y: 280,
    region: 'us-east-1',
    uptimePct: 100,
    uptimeDuration: '200d 00h',
    latencyP50Ms: 4,
    latencyP90Ms: 9,
    latencyP99Ms: 16,
    latencyTrend: [8, 9, 10, 12, 11, 12, 11, 10, 12, 13, 11, 10, 9, 11, 12, 11, 10, 9, 8, 10, 12, 11, 12, 10],
    slaTargetMs: 25,
    overallPolicyScorePct: 100,
    modelProvider: 'Google Cloud SQL PostgreSQL v16',
    agentVersion: 'pg-16.2',
    activeEndpoints: 20,
    lastDeployment: 'Managed DB',
    policies: [
      { id: 'pol-902', name: 'Database Row Level Security & Access Audit', code: 'POL-902', category: 'Security', status: 'compliant', enforcementMode: 'Active Enforce', passRatePct: 100, lastAudited: '3m ago', notes: 'RLS policies active.' }
    ]
  },
  {
    id: 'b-crm',
    name: 'Enterprise CRM API',
    type: 'backend',
    subtext: 'REST Core System',
    status: 'warning',
    latencyP95Ms: 145,
    throughputRpm: 280,
    errorRatePct: 1.1,
    bottleneck: true,
    bottleneckReason: 'Uncached legacy REST query serialization bottleneck (145ms latency)',
    recommendation: 'Implement Redis response caching layer for customer metadata reads.',
    x: 910,
    y: 440,
    region: 'us-east-1',
    uptimePct: 99.20,
    uptimeDuration: '30d 00h',
    latencyP50Ms: 70,
    latencyP90Ms: 120,
    latencyP99Ms: 210,
    latencyTrend: [100, 115, 130, 145, 160, 145, 135, 125, 145, 155, 140, 130, 120, 135, 145, 140, 135, 130, 120, 130, 145, 140, 145, 135],
    slaTargetMs: 100,
    overallPolicyScorePct: 94.0,
    modelProvider: 'Legacy CRM Internal Gateway',
    agentVersion: 'v3.1.0-legacy',
    activeEndpoints: 8,
    lastDeployment: '14 days ago',
    policies: [
      { id: 'pol-903', name: 'CRM API Rate Limit & Serialization Guard', code: 'POL-903', category: 'Latency SLA', status: 'warning', enforcementMode: 'Dry-Run Audit', passRatePct: 94.0, lastAudited: '5m ago', notes: 'Queries exceeding 100ms threshold.' }
    ]
  }
];

export const TOPOLOGY_LINKS_DATA: TopologyLinkItem[] = [
  // Clients -> Agents
  { id: 'l1', source: 'c-web', target: 'a-cs', avgLatencyMs: 12, trafficRps: 18.2, errorRatePct: 0.1, protocol: 'HTTP/2', isBottleneck: false },
  { id: 'l2', source: 'c-mobile', target: 'a-cs', avgLatencyMs: 15, trafficRps: 12.5, errorRatePct: 0.2, protocol: 'REST', isBottleneck: false },
  { id: 'l3', source: 'c-slack', target: 'a-cs', avgLatencyMs: 22, trafficRps: 6.1, errorRatePct: 0.4, protocol: 'WebSocket', isBottleneck: false },
  { id: 'l4', source: 'c-cicd', target: 'a-code', avgLatencyMs: 8, trafficRps: 2.0, errorRatePct: 0.0, protocol: 'gRPC', isBottleneck: false },
  { id: 'l5', source: 'c-web', target: 'a-fin', avgLatencyMs: 14, trafficRps: 3.5, errorRatePct: 0.5, protocol: 'HTTP/2', isBottleneck: false },
  { id: 'l6', source: 'c-slack', target: 'a-sec', avgLatencyMs: 35, trafficRps: 3.0, errorRatePct: 2.1, protocol: 'REST', isBottleneck: true, bottleneckReason: 'High error rate on incoming Slack webhooks during alert spikes' },
  { id: 'l7', source: 'c-web', target: 'a-data', avgLatencyMs: 10, trafficRps: 8.5, errorRatePct: 0.1, protocol: 'HTTP/2', isBottleneck: false },

  // Agents -> Gateways
  { id: 'l8', source: 'a-cs', target: 'gw-envoy-east', avgLatencyMs: 4, trafficRps: 36.8, errorRatePct: 0.1, protocol: 'gRPC', isBottleneck: false },
  { id: 'l9', source: 'a-code', target: 'gw-envoy-west', avgLatencyMs: 6, trafficRps: 5.7, errorRatePct: 0.2, protocol: 'gRPC', isBottleneck: false },
  { id: 'l10', source: 'a-fin', target: 'gw-litellm', avgLatencyMs: 48, trafficRps: 3.5, errorRatePct: 1.8, protocol: 'REST', isBottleneck: true, bottleneckReason: 'Cross-Atlantic latency overhead between Agent and LiteLLM proxy' },
  { id: 'l11', source: 'a-sec', target: 'gw-bedrock-proxy', avgLatencyMs: 95, trafficRps: 3.0, errorRatePct: 4.8, protocol: 'REST', isBottleneck: true, bottleneckReason: 'Proxy connection queue backlog causing 95ms transport delay' },
  { id: 'l12', source: 'a-data', target: 'gw-envoy-east', avgLatencyMs: 5, trafficRps: 8.5, errorRatePct: 0.1, protocol: 'gRPC', isBottleneck: false },

  // Gateways -> Model APIs
  { id: 'l13', source: 'gw-envoy-east', target: 'm-gemini', avgLatencyMs: 128, trafficRps: 34.7, errorRatePct: 0.05, protocol: 'gRPC', isBottleneck: false },
  { id: 'l14', source: 'gw-envoy-west', target: 'm-claude', avgLatencyMs: 178, trafficRps: 5.7, errorRatePct: 0.2, protocol: 'gRPC', isBottleneck: false },
  { id: 'l15', source: 'gw-litellm', target: 'm-gpt4o', avgLatencyMs: 180, trafficRps: 3.5, errorRatePct: 1.2, protocol: 'REST', isBottleneck: false },
  { id: 'l16', source: 'gw-bedrock-proxy', target: 'm-llama', avgLatencyMs: 245, trafficRps: 3.0, errorRatePct: 3.9, protocol: 'REST', isBottleneck: true, bottleneckReason: 'AWS Bedrock token rate limit throttling and model processing queue delay' },

  // Agents -> Databases / Backends
  { id: 'l17', source: 'a-cs', target: 'b-pinecone', avgLatencyMs: 24, trafficRps: 22.1, errorRatePct: 0.1, protocol: 'gRPC', isBottleneck: false },
  { id: 'l18', source: 'a-fin', target: 'b-postgres', avgLatencyMs: 10, trafficRps: 3.5, errorRatePct: 0.0, protocol: 'REST', isBottleneck: false },
  { id: 'l19', source: 'a-data', target: 'b-crm', avgLatencyMs: 135, trafficRps: 8.5, errorRatePct: 1.1, protocol: 'REST', isBottleneck: true, bottleneckReason: 'Slow synchronous CRM REST API responses impacting data extraction pipeline' },
];

function getNodeTypeIcon(type: string): string {
  switch (type) {
    case 'client':
      return `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>`;
    case 'agent':
      return `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>`;
    case 'gateway':
      return `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-6.364-.386l1.591-1.591M3 12h2.25m.386-6.364l1.591 1.591M12 8.25a3.75 3.75 0 100 7.5 3.75 3.75 0 000-7.5z"/>`;
    case 'model_api':
      return `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>`;
    case 'backend':
      return `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4"/>`;
    default:
      return `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>`;
  }
}

function renderTopologyAgentDrawer(node: TopologyNodeItem): string {
  const { topologySimulatedSurge } = getState();
  const effectiveRpm = topologySimulatedSurge ? Math.round(node.throughputRpm * 2.5) : node.throughputRpm;

  const uptime = node.uptimePct ?? 99.98;
  const uptimeDuration = node.uptimeDuration || '48d 12h 15m without outage';
  const p50 = node.latencyP50Ms ?? Math.round(node.latencyP95Ms * 0.4);
  const p90 = node.latencyP90Ms ?? Math.round(node.latencyP95Ms * 0.8);
  const p95 = node.latencyP95Ms;
  const p99 = node.latencyP99Ms ?? Math.round(node.latencyP95Ms * 1.3);
  const slaTarget = node.slaTargetMs || 250;
  const policyScore = node.overallPolicyScorePct ?? 99.5;
  const policies = node.policies || [];
  const trend = node.latencyTrend || [140, 155, 160, 150, 145, 178, 165, 170, 180, 175, 160, 155, 150, 162, 178, 170, 165, 158, 152, 160, 168, 175, 178, 172];

  // Generate SVG Sparkline for Latency Trend
  const minVal = Math.min(...trend, slaTarget) * 0.8;
  const maxVal = Math.max(...trend, slaTarget) * 1.2;
  const chartWidth = 500;
  const chartHeight = 100;

  const points = trend.map((val, idx) => {
    const x = (idx / (trend.length - 1)) * chartWidth;
    const y = chartHeight - ((val - minVal) / (maxVal - minVal)) * chartHeight;
    return `${x},${y}`;
  }).join(' ');

  const slaY = chartHeight - ((slaTarget - minVal) / (maxVal - minVal)) * chartHeight;

  return `
    <div class="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm fade-in" onclick="closeTopologyDrawer(event)">
      <div 
        class="w-full max-w-2xl bg-card-bg border-l border-border-light h-full overflow-y-auto shadow-2xl flex flex-col p-6 space-y-6"
        onclick="event.stopPropagation()"
      >
        <!-- Sticky Drawer Header -->
        <div class="flex items-start justify-between border-b border-border-light pb-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <span class="status-pill ${node.bottleneck ? 'status-danger' : node.status === 'warning' ? 'status-warning' : 'status-active'} text-xs font-mono">
                ${node.bottleneck ? 'BOTTLENECK DETECTED' : node.status.toUpperCase()}
              </span>
              <span class="text-xs font-mono uppercase text-text-muted px-2 py-0.5 rounded bg-black/5 dark:bg-white/5 border border-border-light">
                ${node.type.toUpperCase()}
              </span>
              <span class="text-xs font-mono text-text-muted">Region: ${node.region || 'us-east-1'}</span>
            </div>
            <h2 class="text-xl font-bold text-text-primary flex items-center gap-2 mt-1">
              ${node.name}
              <code class="text-xs font-mono font-normal text-text-muted bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded">(${node.id})</code>
            </h2>
            <p class="text-xs text-text-secondary font-mono">${node.subtext} • ${node.modelProvider || 'Enterprise AI Gateway'}</p>
          </div>

          <button
            onclick="closeTopologyDrawer()"
            class="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            title="Close Drawer"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <!-- Top Overview Scorecard Grid -->
        <div class="grid grid-cols-3 gap-3 font-mono text-xs">
          <!-- Uptime Stat Card -->
          <div class="stat-card p-4 bg-main-bg/80 border border-border-light rounded-xl space-y-1">
            <span class="text-[10px] text-text-muted font-sans uppercase font-bold block">Uptime Rate</span>
            <div class="flex items-baseline gap-1.5">
              <span class="text-lg font-bold ${uptime >= 99.9 ? 'text-accent' : uptime >= 99.0 ? 'text-warning' : 'text-danger'}">
                ${uptime}%
              </span>
              <span class="text-[10px] text-accent font-semibold">SLA Met</span>
            </div>
            <span class="text-[10px] text-text-muted block truncate">${uptimeDuration}</span>
          </div>

          <!-- Latency P95 Stat Card -->
          <div class="stat-card p-4 bg-main-bg/80 border border-border-light rounded-xl space-y-1">
            <span class="text-[10px] text-text-muted font-sans uppercase font-bold block">P95 Tail Latency</span>
            <div class="flex items-baseline gap-1.5">
              <span class="text-lg font-bold ${p95 > slaTarget ? 'text-danger' : p95 > slaTarget * 0.8 ? 'text-warning' : 'text-accent'}">
                ${p95} ms
              </span>
              <span class="text-[10px] text-text-muted">SLA: ${slaTarget}ms</span>
            </div>
            <span class="text-[10px] text-text-muted block">Throughput: ${effectiveRpm} rpm</span>
          </div>

          <!-- Policy Compliance Scorecard -->
          <div class="stat-card p-4 bg-main-bg/80 border border-border-light rounded-xl space-y-1">
            <span class="text-[10px] text-text-muted font-sans uppercase font-bold block">Policy Compliance</span>
            <div class="flex items-baseline gap-1.5">
              <span class="text-lg font-bold ${policyScore >= 99 ? 'text-accent' : policyScore >= 95 ? 'text-warning' : 'text-danger'}">
                ${policyScore}%
              </span>
              <span class="text-[10px] text-text-muted">${policies.length} Policies</span>
            </div>
            <span class="text-[10px] text-text-muted block">Audit: Verified Active</span>
          </div>
        </div>

        <!-- Section 1: Uptime & Fleet Availability Details -->
        <div class="stat-card p-4 bg-card-bg border border-border-light rounded-xl space-y-3">
          <div class="flex items-center justify-between border-b border-border-light pb-2">
            <h3 class="text-xs font-bold font-mono uppercase tracking-wider text-text-primary flex items-center gap-2">
              <svg class="w-4 h-4 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
              </svg>
              1. System Uptime & Fleet Availability
            </h3>
            <span class="text-[10px] font-mono text-text-muted">Deployed: ${node.lastDeployment || '3 days ago'}</span>
          </div>

          <div class="space-y-2 text-xs">
            <div class="flex items-center justify-between font-mono">
              <span class="text-text-secondary">Uptime Rate:</span>
              <span class="font-bold text-accent">${uptime}% Operational Uptime</span>
            </div>
            <div class="w-full bg-black/10 dark:bg-white/10 h-2 rounded-full overflow-hidden">
              <div class="bg-accent h-full rounded-full" style="width: ${uptime}%"></div>
            </div>

            <div class="grid grid-cols-2 gap-3 pt-2 font-mono text-[11px]">
              <div class="p-2 rounded-lg bg-main-bg border border-border-light">
                <span class="text-text-muted text-[10px] uppercase block font-sans">Provider / Framework</span>
                <span class="font-bold text-text-primary">${node.modelProvider || 'Google Vertex AI'}</span>
              </div>
              <div class="p-2 rounded-lg bg-main-bg border border-border-light">
                <span class="text-text-muted text-[10px] uppercase block font-sans">Agent Build Version</span>
                <span class="font-bold text-text-primary">${node.agentVersion || 'v2.4.0-prod'}</span>
              </div>
              <div class="p-2 rounded-lg bg-main-bg border border-border-light">
                <span class="text-text-muted text-[10px] uppercase block font-sans">Active Endpoint Replicas</span>
                <span class="font-bold text-text-primary">${node.activeEndpoints || 12} Endpoints</span>
              </div>
              <div class="p-2 rounded-lg bg-main-bg border border-border-light">
                <span class="text-text-muted text-[10px] uppercase block font-sans">Region Route</span>
                <span class="font-bold text-text-primary">${node.region || 'us-east-1'}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Section 2: Recent Latency Percentiles & 30-Day Trend Chart -->
        <div class="stat-card p-4 bg-card-bg border border-border-light rounded-xl space-y-3">
          <div class="flex items-center justify-between border-b border-border-light pb-2">
            <h3 class="text-xs font-bold font-mono uppercase tracking-wider text-text-primary flex items-center gap-2">
              <svg class="w-4 h-4 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              2. Recent Latency Percentiles & 30-Day Trend
            </h3>
            <span class="text-[10px] font-mono text-text-muted">Target SLA: ${slaTarget} ms</span>
          </div>

          <!-- Latency Percentiles Cards -->
          <div class="grid grid-cols-4 gap-2 font-mono text-center">
            <div class="p-2 rounded-lg bg-main-bg border border-border-light">
              <span class="text-[9px] text-text-muted uppercase block">P50</span>
              <span class="text-sm font-bold text-accent">${p50} ms</span>
            </div>
            <div class="p-2 rounded-lg bg-main-bg border border-border-light">
              <span class="text-[9px] text-text-muted uppercase block">P90</span>
              <span class="text-sm font-bold text-text-primary">${p90} ms</span>
            </div>
            <div class="p-2 rounded-lg bg-main-bg border border-border-light">
              <span class="text-[9px] text-text-muted uppercase block">P95 (Tail)</span>
              <span class="text-sm font-bold ${p95 > slaTarget ? 'text-danger' : 'text-accent'}">${p95} ms</span>
            </div>
            <div class="p-2 rounded-lg bg-main-bg border border-border-light">
              <span class="text-[9px] text-text-muted uppercase block">P99</span>
              <span class="text-sm font-bold ${p99 > slaTarget ? 'text-danger' : 'text-warning'}">${p99} ms</span>
            </div>
          </div>

          <!-- 30-Day Latency Sparkline Chart -->
          <div class="p-3 bg-main-bg rounded-lg border border-border-light space-y-2">
            <div class="flex items-center justify-between text-[10px] font-mono text-text-muted">
              <span>30-Day Latency Trajectory</span>
              <span class="flex items-center gap-1.5"><span class="w-3 h-0.5 bg-danger stroke-dasharray"></span> SLA Threshold (${slaTarget}ms)</span>
            </div>
            
            <div class="relative w-full overflow-hidden">
              <svg viewBox="0 0 ${chartWidth} ${chartHeight}" class="w-full h-24 overflow-visible">
                <!-- Grid SLA Threshold Line -->
                <line x1="0" y1="${slaY}" x2="${chartWidth}" y2="${slaY}" stroke="#EF4444" stroke-width="1.5" stroke-dasharray="4 3" />
                
                <!-- Polyline Trend Line -->
                <polyline
                  fill="none"
                  stroke="${p95 > slaTarget ? '#EF4444' : '#10B981'}"
                  stroke-width="2.5"
                  points="${points}"
                />

                <!-- Data Points -->
                ${trend.map((val, idx) => {
                  const x = (idx / (trend.length - 1)) * chartWidth;
                  const y = chartHeight - ((val - minVal) / (maxVal - minVal)) * chartHeight;
                  return `<circle cx="${x}" cy="${y}" r="3" fill="${val > slaTarget ? '#EF4444' : '#10B981'}" />`;
                }).join('')}
              </svg>
            </div>
            <div class="flex justify-between text-[9px] text-text-muted font-mono pt-1">
              <span>30 Days Ago</span>
              <span>15 Days Ago</span>
              <span>Today</span>
            </div>
          </div>
        </div>

        <!-- Section 3: Associated Policy Compliance Status -->
        <div class="stat-card p-4 bg-card-bg border border-border-light rounded-xl space-y-3">
          <div class="flex items-center justify-between border-b border-border-light pb-2">
            <h3 class="text-xs font-bold font-mono uppercase tracking-wider text-text-primary flex items-center gap-2">
              <svg class="w-4 h-4 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
              </svg>
              3. Associated Policy Compliance Status
            </h3>
            <span class="status-pill ${policyScore >= 99 ? 'status-active' : policyScore >= 95 ? 'status-warning' : 'status-danger'} text-[10px] font-mono">
              ${policyScore}% COMPLIANT
            </span>
          </div>

          <div class="space-y-2.5">
            ${policies.map(p => `
              <div class="p-3 rounded-lg bg-main-bg border border-border-light space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex items-center gap-2">
                      <code class="text-[10px] font-mono font-bold text-accent bg-accent/10 px-1.5 py-0.5 rounded">${p.code}</code>
                      <span class="font-bold text-xs text-text-primary">${p.name}</span>
                    </div>
                    <span class="text-[10px] font-mono text-text-muted mt-0.5 block">
                      Category: ${p.category} • Mode: ${p.enforcementMode}
                    </span>
                  </div>

                  <span class="status-pill ${p.status === 'compliant' ? 'status-active' : p.status === 'warning' ? 'status-warning' : 'status-danger'} text-[10px] font-mono">
                    ${p.status.toUpperCase()} (${p.passRatePct}%)
                  </span>
                </div>

                ${p.notes ? `
                  <p class="text-[11px] text-text-secondary font-sans leading-snug bg-black/5 dark:bg-white/5 p-2 rounded">
                    ${p.notes}
                  </p>
                ` : ''}

                <div class="flex items-center justify-between text-[10px] font-mono text-text-muted pt-1">
                  <span>Pass Rate: ${p.passRatePct}%</span>
                  <span>Last Audited: ${p.lastAudited}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Section 4: Drawer Actions Footer -->
        <div class="pt-4 border-t border-border-light flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <button
              onclick="navigateTo('observability')"
              class="btn-primary text-xs py-2 px-4 font-semibold flex items-center gap-1.5 shadow"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
              </svg>
              View Live Traces
            </button>

            <button
              onclick="navigateTo('evals')"
              class="btn-secondary text-xs py-2 px-4 font-semibold flex items-center gap-1.5"
            >
              Run Policy Evaluation
            </button>
          </div>

          <button
            onclick="closeTopologyDrawer()"
            class="btn-ghost text-xs py-2 px-3 text-text-muted hover:text-text-primary font-mono"
          >
            Close Drawer
          </button>
        </div>

      </div>
    </div>
  `;
}

export function renderTopologyMap(): string {
  const { selectedTopologyNodeId, topologyFilterType, topologyOnlyBottlenecks, topologySimulatedSurge, topologyDrawerOpenNodeId } = getState();

  const activeNodeId = selectedTopologyNodeId || 'gw-bedrock-proxy';
  const activeNode = TOPOLOGY_NODES_DATA.find(n => n.id === activeNodeId) || TOPOLOGY_NODES_DATA[0];

  const drawerNode = topologyDrawerOpenNodeId ? TOPOLOGY_NODES_DATA.find(n => n.id === topologyDrawerOpenNodeId) : null;

  const totalNodes = TOPOLOGY_NODES_DATA.length;
  const totalLinks = TOPOLOGY_LINKS_DATA.length;
  const bottleneckCount = TOPOLOGY_NODES_DATA.filter(n => n.bottleneck).length;
  const avgLatency = Math.round(TOPOLOGY_NODES_DATA.reduce((sum, n) => sum + n.latencyP95Ms, 0) / totalNodes);

  // Incoming and Outgoing links for active node
  const incomingLinks = TOPOLOGY_LINKS_DATA.filter(l => l.target === activeNode.id);
  const outgoingLinks = TOPOLOGY_LINKS_DATA.filter(l => l.source === activeNode.id);

  const cardWidth = 135;
  const cardHeight = 56;

  return `
    <div class="fade-in space-y-6">
      
      <!-- Top Overview Header -->
      <div class="stat-card p-6 border-l-4 border-l-accent shadow-lg bg-card-bg rounded-xl">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          
          <div>
            <div class="flex items-center gap-3">
              <h2 class="text-xl font-bold text-text-primary tracking-tight">Topology Map & Request Chain Matrix</h2>
              <span class="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold ${bottleneckCount > 0 ? 'bg-danger/20 text-danger border border-danger/30' : 'bg-accent/20 text-accent border border-accent/30'}">
                <span class="w-2 h-2 rounded-full ${bottleneckCount > 0 ? 'bg-danger animate-pulse' : 'bg-accent'}"></span>
                ${bottleneckCount > 0 ? `${bottleneckCount} BOTTLENECKS IDENTIFIED` : 'NOMINAL REQUEST CHAINS'}
              </span>
              <span class="status-pill status-inactive text-xs" title="Illustrative reference topology; not derived from live traffic or the real request chains in Observability &rarr; Traces">DEMO DATA</span>
            </div>
            <p class="text-xs text-text-muted mt-1 max-w-2xl">
              Illustrative node graph showing connections across <strong>Upstream Clients</strong>, <strong>Agent Fleet</strong>, <strong>AI Gateways</strong>, <strong>LLM APIs</strong>, and <strong>Databases</strong> to pinpoint tail latency, error spikes, and backpressure bottlenecks. For real request chains, see Observability &rarr; Traces.
            </p>
          </div>

          <!-- Quick Metrics Badges -->
          <div class="flex items-center gap-3 font-mono">
            <div class="stat-card p-3 text-center bg-main-bg/80 border border-border-light rounded-lg min-w-[90px]">
              <span class="text-[10px] uppercase text-text-muted block font-sans">Nodes</span>
              <span class="text-sm font-bold text-text-primary">${totalNodes}</span>
            </div>
            <div class="stat-card p-3 text-center bg-main-bg/80 border border-border-light rounded-lg min-w-[90px]">
              <span class="text-[10px] uppercase text-text-muted block font-sans">Chains</span>
              <span class="text-sm font-bold text-accent">${totalLinks}</span>
            </div>
            <div class="stat-card p-3 text-center bg-main-bg/80 border border-border-light rounded-lg min-w-[90px]">
              <span class="text-[10px] uppercase text-text-muted block font-sans">Avg P95</span>
              <span class="text-sm font-bold ${avgLatency > 200 ? 'text-warning' : 'text-text-primary'}">${avgLatency} ms</span>
            </div>
            <div class="stat-card p-3 text-center bg-main-bg/80 border border-border-light rounded-lg min-w-[90px]">
              <span class="text-[10px] uppercase text-text-muted block font-sans">Bottlenecks</span>
              <span class="text-sm font-bold ${bottleneckCount > 0 ? 'text-danger' : 'text-accent'}">${bottleneckCount}</span>
            </div>
          </div>

        </div>
      </div>

      <!-- Controls & Toolbar -->
      <div class="stat-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card-bg border border-border-light rounded-xl">
        
        <!-- Filter Controls -->
        <div class="flex flex-wrap items-center gap-3">
          <!-- Search -->
          <div class="relative min-w-[200px]">
            <input
              type="text"
              id="topology-search-input"
              placeholder="Search node, model, gateway..."
              class="w-full pl-8 pr-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-border-light rounded-lg text-text-primary outline-none focus:ring-1 focus:ring-accent"
              oninput="filterTopologyNodes()"
            />
            <svg class="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
            </svg>
          </div>

          <!-- Type Filter Dropdown -->
          <select
            id="topology-type-filter"
            class="px-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-border-light rounded-lg text-text-primary outline-none font-medium"
            onchange="filterTopologyNodes()"
          >
            <option value="ALL" ${topologyFilterType === 'ALL' ? 'selected' : ''}>All Node Types</option>
            <option value="client" ${topologyFilterType === 'client' ? 'selected' : ''}>Clients (4)</option>
            <option value="agent" ${topologyFilterType === 'agent' ? 'selected' : ''}>Agents Fleet (5)</option>
            <option value="gateway" ${topologyFilterType === 'gateway' ? 'selected' : ''}>AI Gateways (4)</option>
            <option value="model_api" ${topologyFilterType === 'model_api' ? 'selected' : ''}>Foundation LLMs (4)</option>
            <option value="backend" ${topologyFilterType === 'backend' ? 'selected' : ''}>Databases & CRM (3)</option>
          </select>

          <!-- Bottlenecks Only Toggle Button -->
          <button
            onclick="toggleTopologyBottlenecksOnly()"
            class="btn-secondary text-xs py-1.5 px-3 font-semibold flex items-center gap-1.5 ${topologyOnlyBottlenecks ? 'bg-danger/20 text-danger border-danger/40 ring-1 ring-danger' : ''}"
          >
            <svg class="w-3.5 h-3.5 ${topologyOnlyBottlenecks ? 'text-danger animate-bounce' : 'text-text-muted'}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
            </svg>
            ${topologyOnlyBottlenecks ? 'Isolating Bottlenecks' : 'Highlight Bottlenecks Only'}
          </button>
        </div>

        <!-- Simulation & View Action Buttons -->
        <div class="flex items-center gap-2">
          <!-- Traffic Surge Test Button -->
          <button
            onclick="simulateTopologyTrafficSurge()"
            class="btn-primary text-xs py-1.5 px-3 font-semibold flex items-center gap-1.5 shadow ${topologySimulatedSurge ? 'bg-warning text-black border-warning' : ''}"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
            </svg>
            ${topologySimulatedSurge ? 'Traffic Spike Active (2.5x)' : 'Simulate Traffic Spike (2.5x)'}
          </button>

          <!-- Reset Button -->
          <button
            onclick="resetTopologyView()"
            class="btn-ghost text-xs py-1.5 px-2.5 text-text-muted hover:text-text-primary"
            title="Reset topology filters and selection"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
            </svg>
          </button>
        </div>

      </div>

      <!-- Main Section: Topology Canvas + Side Inspection Drawer -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        <!-- Left 8 Columns: Node-Based Interactive Topology Canvas -->
        <div class="lg:col-span-8 stat-card p-4 bg-card-bg/95 border border-border-light rounded-xl shadow-xl overflow-x-auto relative">
          
          <!-- Column Tier Header Titles -->
          <div class="grid grid-cols-5 text-center text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted border-b border-border-light pb-2 mb-2 min-w-[720px]">
            <div>1. Upstream Clients</div>
            <div>2. Agent Fleet</div>
            <div>3. AI Gateways</div>
            <div>4. Foundation LLMs</div>
            <div>5. Databases & APIs</div>
          </div>

          <!-- SVG Topology Graphic Canvas -->
          <div class="relative w-full min-w-[720px]" style="min-height: 570px;">
            <svg viewBox="0 0 1080 570" class="w-full h-auto overflow-visible select-none">
              
              <defs>
                <!-- Dotted Grid Background Pattern -->
                <pattern id="topoGrid" width="30" height="30" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1" fill="currentColor" class="text-border-light" opacity="0.4" />
                </pattern>
                
                <!-- Glow Filters -->
                <filter id="glowRed" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
                
                <filter id="glowEmerald" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              <rect width="100%" height="100%" fill="url(#topoGrid)" rx="8" />

              <!-- Vertical Guideline Column Dividers -->
              <line x1="215" y1="0" x2="215" y2="570" stroke="currentColor" class="text-border-light" stroke-dasharray="3 3" opacity="0.5" />
              <line x1="435" y1="0" x2="435" y2="570" stroke="currentColor" class="text-border-light" stroke-dasharray="3 3" opacity="0.5" />
              <line x1="655" y1="0" x2="655" y2="570" stroke="currentColor" class="text-border-light" stroke-dasharray="3 3" opacity="0.5" />
              <line x1="865" y1="0" x2="865" y2="570" stroke="currentColor" class="text-border-light" stroke-dasharray="3 3" opacity="0.5" />

              <!-- Render Request Links / Chains -->
              <g id="topology-links-group">
                ${TOPOLOGY_LINKS_DATA.map(link => {
                  const sourceNode = TOPOLOGY_NODES_DATA.find(n => n.id === link.source);
                  const targetNode = TOPOLOGY_NODES_DATA.find(n => n.id === link.target);
                  if (!sourceNode || !targetNode) return '';

                  const x1 = sourceNode.x + cardWidth;
                  const y1 = sourceNode.y + (cardHeight / 2);
                  const x2 = targetNode.x;
                  const y2 = targetNode.y + (cardHeight / 2);

                  const dx = Math.abs(x2 - x1) * 0.45;
                  const pathD = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

                  const isSelectedLink = activeNode.id === link.source || activeNode.id === link.target;
                  const isDimmed = (selectedTopologyNodeId && !isSelectedLink) || (topologyOnlyBottlenecks && !link.isBottleneck);

                  let strokeColor = '#6B7280';
                  let strokeWidth = '1.5';
                  let dashArray = '';

                  if (link.isBottleneck) {
                    strokeColor = '#EF4444';
                    strokeWidth = '2.5';
                    dashArray = '4 2';
                  } else if (isSelectedLink) {
                    strokeColor = '#10B981';
                    strokeWidth = '2.5';
                  }

                  const particleDur = topologySimulatedSurge 
                    ? (link.isBottleneck ? '0.7s' : '1.2s') 
                    : (link.isBottleneck ? '1.4s' : '2.5s');

                  return `
                    <g class="transition-opacity duration-300 ${isDimmed ? 'opacity-15' : 'opacity-100'}">
                      <!-- Base Line Path -->
                      <path
                        id="path-${link.id}"
                        d="${pathD}"
                        fill="none"
                        stroke="${strokeColor}"
                        stroke-width="${strokeWidth}"
                        stroke-dasharray="${dashArray}"
                        stroke-linecap="round"
                        class="${link.isBottleneck ? 'animate-pulse' : ''}"
                      />

                      <!-- Flow Particle Circle -->
                      <circle r="${link.isBottleneck ? '4' : '3'}" fill="${link.isBottleneck ? '#EF4444' : '#10B981'}">
                        <animateMotion dur="${particleDur}" repeatCount="indefinite" path="${pathD}" />
                      </circle>
                    </g>
                  `;
                }).join('')}
              </g>

              <!-- Render Topology Nodes -->
              <g id="topology-nodes-group">
                ${TOPOLOGY_NODES_DATA.map(node => {
                  const isSelected = node.id === activeNode.id;
                  const isConnected = TOPOLOGY_LINKS_DATA.some(l => (l.source === activeNode.id && l.target === node.id) || (l.target === activeNode.id && l.source === node.id));
                  
                  const isTypeFiltered = topologyFilterType !== 'ALL' && node.type !== topologyFilterType;
                  const isDimmed = (selectedTopologyNodeId && !isSelected && !isConnected) || (topologyOnlyBottlenecks && !node.bottleneck) || isTypeFiltered;

                  let borderStroke = '#10B981'; // emerald
                  if (node.status === 'critical' || node.bottleneck) {
                    borderStroke = '#EF4444'; // danger red
                  } else if (node.status === 'warning') {
                    borderStroke = '#F59E0B'; // amber
                  }

                  const effectiveRpm = topologySimulatedSurge ? Math.round(node.throughputRpm * 2.5) : node.throughputRpm;

                  return `
                    <g
                      id="node-${node.id}"
                      transform="translate(${node.x}, ${node.y})"
                      class="cursor-pointer transition-all duration-300 ${isDimmed ? 'opacity-20' : 'opacity-100'}"
                      onclick="selectTopologyNode('${node.id}')"
                    >
                      <!-- Selected Focus Outer Ring -->
                      ${isSelected ? `
                        <rect
                          x="-4"
                          y="-4"
                          width="${cardWidth + 8}"
                          height="${cardHeight + 8}"
                          rx="14"
                          fill="none"
                          stroke="${borderStroke}"
                          stroke-width="2"
                          stroke-dasharray="3 3"
                          class="animate-spin-slow opacity-80"
                        />
                      ` : ''}

                      <!-- Main Node Container Card -->
                      <rect
                        width="${cardWidth}"
                        height="${cardHeight}"
                        rx="10"
                        fill="currentColor"
                        class="text-card-bg dark:text-gray-900 fill-current shadow-lg"
                        stroke="${borderStroke}"
                        stroke-width="${isSelected ? '2.5' : node.bottleneck ? '2' : '1.2'}"
                        filter="${node.bottleneck ? 'url(#glowRed)' : isSelected ? 'url(#glowEmerald)' : 'none'}"
                      />

                      <!-- Header Row: Icon + Name -->
                      <g transform="translate(8, 8)">
                        <!-- Type Icon -->
                        <svg width="14" height="14" class="w-4 h-4 icons-class" style="color: ${borderStroke};" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          ${getNodeTypeIcon(node.type)}
                        </svg>

                        <!-- Node Name Text -->
                        <text x="20" y="12" font-size="11" font-weight="bold" fill="currentColor" class="text-text-primary fill-current font-sans">
                          ${truncate(node.name, 15)}
                        </text>
                      </g>

                      <!-- Subtext / Model -->
                      <text x="12" y="34" font-size="9" fill="currentColor" class="text-text-muted fill-current font-mono">
                        ${truncate(node.subtext, 18)}
                      </text>

                      <!-- Bottom Badge Pill: Latency & RPS -->
                      <g transform="translate(8, 40)">
                        <rect width="60" height="12" rx="3" fill="currentColor" class="text-black/10 dark:text-white/10" />
                        <text x="4" y="9" font-size="8" font-weight="bold" fill="currentColor" class="text-text-primary font-mono">
                          ${node.latencyP95Ms}ms <tspan font-size="7" class="text-text-muted">P95</tspan>
                        </text>

                        <rect x="64" width="55" height="12" rx="3" fill="currentColor" class="text-black/10 dark:text-white/10" />
                        <text x="68" y="9" font-size="8" font-weight="bold" fill="currentColor" class="${topologySimulatedSurge ? 'text-warning' : 'text-accent'} font-mono">
                          ${effectiveRpm} <tspan font-size="7" class="text-text-muted">rpm</tspan>
                        </text>
                      </g>

                      <!-- Pulsing Warning Alert Badge for Bottlenecks -->
                      ${node.bottleneck ? `
                        <g transform="translate(${cardWidth - 18}, -6)">
                          <circle r="9" fill="#EF4444" class="animate-ping opacity-75" />
                          <circle r="9" fill="#EF4444" />
                          <text x="-3.5" y="3.5" font-size="10" font-weight="bold" fill="#FFFFFF">!</text>
                        </g>
                      ` : ''}
                    </g>
                  `;
                }).join('')}
              </g>

            </svg>
          </div>

          <!-- Topology Legend Footnote -->
          <div class="mt-4 pt-3 border-t border-border-light flex flex-wrap items-center justify-between gap-4 text-[11px] text-text-muted font-mono">
            <div class="flex items-center gap-4 flex-wrap">
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-accent"></span> Healthy Node</span>
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-warning"></span> Warning (SLA Warning)</span>
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-danger animate-pulse"></span> Critical / Bottleneck</span>
              <span class="flex items-center gap-1.5"><span class="w-3 h-0.5 bg-accent"></span> Request Flow Line</span>
              <span class="flex items-center gap-1.5"><span class="w-3 h-0.5 bg-danger stroke-dasharray"></span> Bottleneck Path</span>
            </div>
            <span>Click any node to inspect request chain</span>
          </div>

        </div>

        <!-- Right 4 Columns: Selected Node Telemetry & Bottleneck Inspection Drawer -->
        <div class="lg:col-span-4 space-y-4">
          
          <div class="stat-card p-5 bg-card-bg border-2 ${activeNode.bottleneck ? 'border-danger/40' : 'border-border-light'} rounded-xl shadow-xl space-y-5">
            
            <!-- Node Header -->
            <div class="flex items-start justify-between border-b border-border-light pb-3">
              <div>
                <div class="flex items-center gap-2">
                  <span class="status-pill ${activeNode.bottleneck ? 'status-danger' : activeNode.status === 'warning' ? 'status-warning' : 'status-active'} text-[10px] font-mono">
                    ${activeNode.bottleneck ? 'BOTTLENECK DETECTED' : activeNode.status.toUpperCase()}
                  </span>
                  <span class="text-[10px] font-mono uppercase text-text-muted px-2 py-0.5 rounded bg-black/5 dark:bg-white/5">
                    ${activeNode.type.toUpperCase()}
                  </span>
                </div>
                <h3 class="text-lg font-bold text-text-primary mt-1">${activeNode.name}</h3>
                <p class="text-xs text-text-muted font-mono">${activeNode.subtext} • Region: ${activeNode.region || 'us-east-1'}</p>
              </div>

              <button class="text-text-muted hover:text-text-primary text-xs" title="Node ID: ${activeNode.id}">
                <code class="font-mono text-[10px] bg-black/5 dark:bg-white/5 px-1.5 py-0.5 rounded">${activeNode.id}</code>
              </button>
            </div>

            <!-- Primary Metric Cards Grid -->
            <div class="grid grid-cols-2 gap-3 text-xs font-mono">
              <div class="glass p-3 rounded-lg border border-border-light">
                <span class="text-[10px] text-text-muted uppercase font-sans block">P95 Tail Latency</span>
                <span class="text-base font-bold ${activeNode.latencyP95Ms > 250 ? 'text-danger' : activeNode.latencyP95Ms > 200 ? 'text-warning' : 'text-accent'}">
                  ${activeNode.latencyP95Ms} ms
                </span>
                <span class="text-[9px] text-text-muted block mt-0.5">SLA limit: 250ms</span>
              </div>

              <div class="glass p-3 rounded-lg border border-border-light">
                <span class="text-[10px] text-text-muted uppercase font-sans block">Throughput (RPM)</span>
                <span class="text-base font-bold text-text-primary">
                  ${topologySimulatedSurge ? Math.round(activeNode.throughputRpm * 2.5) : activeNode.throughputRpm} rpm
                </span>
                <span class="text-[9px] text-text-muted block mt-0.5">${topologySimulatedSurge ? 'Surge Mode (2.5x)' : 'Nominal Rate'}</span>
              </div>

              <div class="glass p-3 rounded-lg border border-border-light">
                <span class="text-[10px] text-text-muted uppercase font-sans block">Error Rate</span>
                <span class="text-base font-bold ${activeNode.errorRatePct > 2.0 ? 'text-danger' : activeNode.errorRatePct > 1.0 ? 'text-warning' : 'text-accent'}">
                  ${activeNode.errorRatePct}%
                </span>
                <span class="text-[9px] text-text-muted block mt-0.5">HTTP 4xx / 5xx</span>
              </div>

              <div class="glass p-3 rounded-lg border border-border-light">
                <span class="text-[10px] text-text-muted uppercase font-sans block">Concur. Chains</span>
                <span class="text-base font-bold text-text-primary">
                  ${incomingLinks.length + outgoingLinks.length} Active
                </span>
                <span class="text-[9px] text-text-muted block mt-0.5">${incomingLinks.length} In / ${outgoingLinks.length} Out</span>
              </div>
            </div>

            <!-- Bottleneck Analysis Box (if applicable) -->
            ${activeNode.bottleneck ? `
              <div class="bg-danger/10 border border-danger/30 rounded-xl p-4 space-y-2 text-xs">
                <div class="flex items-center gap-2 text-danger font-bold uppercase tracking-wider text-[11px]">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
                  </svg>
                  Identified Bottleneck Root Cause
                </div>
                <p class="text-text-primary font-sans leading-relaxed">
                  ${activeNode.bottleneckReason}
                </p>
                
                ${activeNode.recommendation ? `
                  <div class="mt-2 pt-2 border-t border-danger/20 font-sans text-[11px] text-text-secondary">
                    <strong class="text-accent font-semibold">AI Recommendation:</strong> ${activeNode.recommendation}
                  </div>
                ` : ''}
              </div>
            ` : `
              <div class="bg-accent/10 border border-accent/20 rounded-xl p-3 text-xs text-text-secondary flex items-center gap-2 font-sans">
                <svg class="w-4 h-4 text-accent flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
                </svg>
                <span>Node operating normally within defined SLA performance parameters.</span>
              </div>
            `}

            <!-- Connected Chain Links List -->
            <div class="space-y-2">
              <h4 class="text-xs font-bold uppercase tracking-wider text-text-muted font-mono">Connected Chain Dependencies</h4>
              
              <div class="space-y-1.5 max-h-48 overflow-y-auto text-xs font-mono pr-1">
                ${incomingLinks.map(l => {
                  const src = TOPOLOGY_NODES_DATA.find(n => n.id === l.source);
                  return `
                    <div class="p-2 rounded-lg bg-main-bg border border-border-light flex items-center justify-between">
                      <div>
                        <span class="text-[10px] text-accent font-bold uppercase block">Inbound</span>
                        <span class="font-bold text-text-primary font-sans">${src ? src.name : l.source}</span>
                      </div>
                      <div class="text-right text-[11px]">
                        <span class="text-text-primary font-bold">${l.avgLatencyMs} ms</span>
                        <span class="text-[10px] text-text-muted block">${l.protocol} • ${l.trafficRps} rps</span>
                      </div>
                    </div>
                  `;
                }).join('')}

                ${outgoingLinks.map(l => {
                  const tgt = TOPOLOGY_NODES_DATA.find(n => n.id === l.target);
                  return `
                    <div class="p-2 rounded-lg bg-main-bg border border-border-light flex items-center justify-between">
                      <div>
                        <span class="text-[10px] text-primary font-bold uppercase block">Outbound</span>
                        <span class="font-bold text-text-primary font-sans">${tgt ? tgt.name : l.target}</span>
                      </div>
                      <div class="text-right text-[11px]">
                        <span class="text-text-primary font-bold">${l.avgLatencyMs} ms</span>
                        <span class="text-[10px] text-text-muted block">${l.protocol} • ${l.trafficRps} rps</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="pt-2 border-t border-border-light flex flex-col gap-2">
              <button
                onclick="openTopologyDrawer('${activeNode.id}')"
                class="btn-secondary text-xs py-2 w-full font-semibold flex items-center justify-center gap-1.5 shadow-md bg-accent/10 text-accent border border-accent/30 hover:bg-accent/20 transition-all"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16m-7 6h7"/>
                </svg>
                Open Node Detail Drawer
              </button>

              <button
                onclick="navigateTo('observability')"
                class="btn-primary text-xs py-2 w-full font-semibold flex items-center justify-center gap-1.5 shadow"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                </svg>
                Inspect Traces in Observability Matrix
              </button>

              <button
                onclick="navigateTo('evals')"
                class="btn-secondary text-xs py-1.5 w-full font-semibold flex items-center justify-center gap-1.5 text-text-muted hover:text-text-primary"
              >
                View Model Evals & SLA Thresholds
              </button>
            </div>

          </div>

        </div>

      </div>

      <!-- Selected Agent / Node Detail Drawer Overlay -->
      ${drawerNode ? renderTopologyAgentDrawer(drawerNode) : ''}

    </div>
  `;
}

