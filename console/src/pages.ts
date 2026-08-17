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
  formatDuration,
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
// litellm/groq/openrouter/gemini/dify/flowise are real, governed gateways
// (see config/gateways.json and services/model-gateway).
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

  if (services.length === 0) {
    return '';
  }

  return `
    <div class="flex items-center justify-between mb-3 mt-2">
      <h3 class="font-semibold text-text-primary">Resource Utilization</h3>
      <span class="text-xs text-text-muted">Live process metrics per service (CPU, memory, event-loop lag)</span>
    </div>
    <div class="stat-card p-4 mb-6 overflow-x-auto">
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
  `;
}

export function renderObservability(): string {
  return `
    <div class="fade-in">
      ${renderSystemHealth()}
      ${renderResourceUtilization()}
      ${renderTokenUsage()}

      <!-- Timeline Scrubber -->
      <div class="flex items-center justify-between mb-3 mt-2">
        <h3 class="font-semibold text-text-primary">Distributed Traces</h3>
      </div>
      <div class="stat-card p-4 mb-6">
        <div class="flex items-center gap-4">
          <div class="flex-1 h-2 bg-gray-100 rounded-full relative">
            <div class="absolute top-0 left-1/4 h-full w-1/4 bg-primary rounded-full"></div>
            <div class="absolute top-0 left-3/4 h-full w-1/4 bg-accent rounded-full"></div>
          </div>
          <span class="text-sm text-text-muted whitespace-nowrap">Last 1 hour</span>
          <button id="live-trace-btn" class="btn-primary px-4 py-2 text-sm" onclick="toggleLiveTraces()">
            <span class="live-indicator" aria-hidden="true"></span>
            Live
          </button>
        </div>
      </div>

      <!-- Split View -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Trace List -->
        <div class="lg:col-span-1 stat-card p-4">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-text-primary">Traces</h3>
            <select id="trace-platform-filter" class="text-sm glass rounded-lg px-3 py-1.5 border border-border-light outline-none" onchange="filterTraces()">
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
            <h3 class="font-semibold text-text-primary mb-4">Trace Waterfall</h3>
            <div class="glass-dark rounded-xl p-4 font-mono text-sm" id="waterfall-content">
              <p class="text-text-muted">Select a trace to view waterfall</p>
            </div>
          </div>
          <div class="stat-card p-6">
            <h3 class="font-semibold text-text-primary mb-4">Log Payload</h3>
            <div class="glass-dark rounded-xl p-4 font-mono text-xs overflow-x-auto" id="payload-view">
              <p class="text-text-muted">Select a trace to view payload</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderTraceList(): string {
  const { traces, registryEntries } = getState();

  if (traces.length === 0) {
    return `<div class="empty-state py-12"><p class="text-sm text-text-muted">No traces recorded yet — traces appear here after a real gateway call (litellm-gateway or model-gateway).</p></div>`;
  }

  return traces.map((t, i) => {
    const entry = registryEntries.find(e => e.entry_id === t.entry_id);
    return `
    <button class="trace-row w-full text-left p-3 glass rounded-xl flex items-center gap-2 ${i === 0 ? 'selected' : ''}" data-trace="${t.trace_id}" data-platform="${t.platform}" onclick="selectTrace('${t.trace_id}')">
      <span class="w-2 h-2 rounded-full ${t.has_error ? 'bg-danger' : 'bg-accent'} flex-shrink-0"></span>
      <div class="flex-1 min-w-0">
        <p class="text-xs font-mono truncate text-text-primary">${t.trace_id.slice(-8)}</p>
        <p class="text-[10px] text-text-muted truncate">${entry?.display_name ?? 'unknown'} • ${t.platform} • ${t.span_count} span${t.span_count === 1 ? '' : 's'}</p>
      </div>
      <span class="text-xs font-mono text-text-muted">${formatDuration(t.total_duration_ms)}</span>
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
            <span class="text-xs font-mono text-text-muted ml-auto">${formatDuration(span.duration)}</span>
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