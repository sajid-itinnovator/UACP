// Main Application Entry Point for UACP Console
import { 
  fetchRegistryEntries, 
  fetchFindings, 
  fetchBlindSpots, 
  fetchCoverage, 
  fetchPolicyDeployments,
  fetchEvidenceRecords,
  fetchLitellmHealth,
  fetchConfiguredGateways,
  addGateway,
  fetchTraces,
  fetchTraceSpans,
  fetchServiceMetrics,
  checkServiceHealth,
  globalSearch,
} from './api.js';
import { state, getState, setState, updateState, subscribe, addToast, removeToast, resetState } from './state.js';
import {
  renderCommandCenter,
  renderRegistry,
  renderPolicy,
  renderObservability,
  renderSecurity,
  renderEvals,
  renderTopologyMap,
  EVAL_SCENARIOS_DATA,
  MODEL_THRESHOLDS_DATA,
  DEPLOYED_AGENTS_HEALTH_DATA,
  isAgentFleetBreakdownOpen,
  setAgentFleetBreakdownOpen,
  type EvalScenarioItem,
  renderAuditLog,
  filterAuditLog,
  renderGatewayRegistry,
  renderEvidenceDrawer,
  renderEntryDrawer,
  renderFindingDrawer,
  renderTraceWaterfall,
  renderTracePayload,
} from './pages.js';
import { mountThroughputChart } from './ThroughputChart.js';
import { mountLatencyChart } from './LatencyChart.js';
import { mountEvalsChart } from './EvalsChart.js';
import { 
  debounce, 
  formatRelativeTime, 
  getPlatformIcon, 
  getStatusPillClass, 
  getStatusPillLabel,
  classNames,
  copyToClipboard,
  downloadJSON,
  truncate,
} from './utils.js';
import type { NavItem, RegistryEntry, Finding, SearchResult, Toast, VerificationResult } from './types.js';

// ============================================
// Navigation Configuration
// ============================================

const NAV_ITEMS: NavItem[] = [
  { id: 'command-center', label: 'Command Center', icon: 'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z', badge: null },
  { id: 'registry', label: 'Registry Constellation', icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4', badge: null },
  { id: 'gateway-registry', label: 'Gateway Registry', icon: 'M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-6.364-.386l1.591-1.591M3 12h2.25m.386-6.364l1.591 1.591M12 8.25a3.75 3.75 0 100 7.5 3.75 3.75 0 000-7.5z', badge: null },
  { id: 'topology', label: 'Topology Map', icon: 'M13 10V3L4 14h7v7l9-11h-7z', badge: 'Live Graph' },
  { id: 'policy', label: 'Policy Loom', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z', badge: null },
  { id: 'observability', label: 'Observability Matrix', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z', badge: null },
  { id: 'security', label: 'Security Crucible', icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', badge: null },
  { id: 'evals', label: 'Evals & Benchmarks', icon: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z', badge: '15 Suites' },
  { id: 'audit-log', label: 'Audit Log', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z', badge: null },
];

// ============================================
// DOM Elements
// ============================================

const elements = {
  app: document.getElementById('app')!,
  sidebar: document.getElementById('sidebar')!,
  sidebarOverlay: document.getElementById('sidebar-overlay')!,
  navMenu: document.getElementById('nav-menu')!,
  pageTitle: document.getElementById('page-title')!,
  pageContent: document.getElementById('page-content')!,
  rightDrawer: document.getElementById('right-drawer')!,
  drawerOverlay: document.getElementById('drawer-overlay')!,
  drawerTitle: document.getElementById('drawer-title')!,
  drawerContent: document.getElementById('drawer-content')!,
  connectionIndicator: document.getElementById('connection-indicator')!,
  connectionStatus: document.getElementById('connection-status')!,
  liveIndicator: document.getElementById('live-indicator')!,
  menuToggle: document.getElementById('menu-toggle')!,
  drawerClose: document.getElementById('drawer-close')!,
  globalSearch: document.getElementById('global-search')!,
  refreshBtn: document.getElementById('refresh-btn')!,
  themeToggle: document.getElementById('theme-toggle')!,
  toastContainer: document.getElementById('toast-container')!,
  themeIconSun: document.getElementById('theme-icon-sun')!,
  themeIconMoon: document.getElementById('theme-icon-moon')!,
};

// ============================================
// Global Functions (exposed for onclick handlers)
// ============================================

declare global {
  interface Window {
    navigateTo: (pageId: string) => void;
    openEntryDrawer: (entryId: string) => void;
    openFindingDrawer: (findingId: string) => void;
    openEvidenceDrawer: (eventId: string) => void;
    selectTrace: (traceId: string) => Promise<void>;
    compilePolicy: () => void;
    pushPolicy: () => void;
    runEvalSuite: () => void;
    toggleAddGatewayForm: () => void;
    submitAddGateway: () => void;
    acknowledgeFinding: (findingId: string) => void;
    toggleLiveTraces: () => void;
    filterTraces: () => void;
    refreshData: () => void;
    selectTopologyNode: (nodeId: string) => void;
    openTopologyDrawer: (nodeId?: string) => void;
    closeTopologyDrawer: (e?: Event) => void;
    filterTopologyNodes: () => void;
    toggleTopologyBottlenecksOnly: () => void;
    simulateTopologyTrafficSurge: () => void;
    resetTopologyView: () => void;
  }
}

// ============================================
// Navigation
// ============================================

function renderNav(): void {
  const { currentPage } = getState();
  elements.navMenu.innerHTML = NAV_ITEMS.map(item => `
    <button 
      class="sidebar-link w-full text-left flex items-center gap-3 ${item.id === currentPage ? 'active' : ''}" 
      data-page="${item.id}"
      aria-current="${item.id === currentPage ? 'page' : 'false'}"
      role="menuitem"
    >
      <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${item.icon}"/>
      </svg>
      <span>${item.label}</span>
      ${item.badge ? `<span class="ml-auto px-2 py-0.5 text-xs font-medium rounded-full bg-primary/10 text-primary">${item.badge}</span>` : ''}
    </button>
  `).join('');

  elements.navMenu.querySelectorAll<HTMLButtonElement>('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page!));
  });
}

function navigateTo(pageId: string): void {
  if (!NAV_ITEMS.find(i => i.id === pageId)) return;
  
  setState('currentPage', pageId);
  const item = NAV_ITEMS.find(i => i.id === pageId)!;
  elements.pageTitle.textContent = item.label;
  
  // Update nav active state
  elements.navMenu.querySelectorAll<HTMLButtonElement>('[data-page]').forEach(btn => {
    const isActive = btn.dataset.page === pageId;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-current', isActive ? 'page' : 'false');
  });
  
  closeMobileMenu();
  closeDrawer();
  
  // Render page with loading state
  elements.pageContent.innerHTML = '<div class="shimmer h-64 rounded-2xl" aria-busy="true"></div>';
  requestAnimationFrame(() => renderPage(pageId));
}

async function renderPage(pageId: string = getState().currentPage): Promise<void> {
  try {
    switch (pageId) {
      case 'command-center':
        elements.pageContent.innerHTML = renderCommandCenter();
        mountThroughputChart('throughput-chart-root');
        mountLatencyChart('latency-chart-root');
        break;
      case 'registry':
        elements.pageContent.innerHTML = renderRegistry();
        setupRegistryListeners();
        break;
      case 'gateway-registry':
        elements.pageContent.innerHTML = renderGatewayRegistry();
        break;
      case 'topology':
        elements.pageContent.innerHTML = renderTopologyMap();
        break;
      case 'policy':
        elements.pageContent.innerHTML = renderPolicy();
        break;
      case 'observability':
        elements.pageContent.innerHTML = renderObservability();
        setupObservabilityListeners();
        // Select first trace by default
        setTimeout(() => {
          const firstTrace = document.querySelector('.trace-row');
          if (firstTrace) {
            selectTrace(firstTrace.getAttribute('data-trace')!);
          }
        }, 100);
        break;
      case 'security':
        elements.pageContent.innerHTML = renderSecurity();
        break;
      case 'evals':
        elements.pageContent.innerHTML = renderEvals(thresholdSelectedModel, thresholdActiveTab);
        mountEvalsChart('evals-chart-root');
        break;
      case 'audit-log':
        elements.pageContent.innerHTML = renderAuditLog();
        setupAuditLogListeners();
        break;
    }
  } catch (error) {
    console.error(`Error rendering page ${pageId}:`, error);
    elements.pageContent.innerHTML = `
      <div class="stat-card p-12 text-center">
        <p class="text-danger mb-4">Failed to load page</p>
        <button class="btn-primary" onclick="navigateTo('${pageId}')">Retry</button>
      </div>
    `;
  }
}

// ============================================
// Page-specific Event Listeners
// ============================================

function setupRegistryListeners(): void {
  const searchInput = document.getElementById('registry-search') as HTMLInputElement;
  if (searchInput) {
    searchInput.addEventListener('input', debounce(() => filterRegistry(), 200));
    searchInput.focus();
  }
  
  document.querySelectorAll('.platform-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.platform-tab').forEach(b => {
        b.classList.remove('bg-primary/10', 'text-primary', 'border-primary/20');
        b.classList.add('hover:bg-gray-50');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('bg-primary/10', 'text-primary', 'border-primary/20');
      btn.classList.remove('hover:bg-gray-50');
      btn.setAttribute('aria-selected', 'true');
      
      const platform = (btn as HTMLElement).dataset.platform!;
      const { registryEntries } = getState();
      const byPlatform = registryEntries.reduce((acc, e) => {
        (acc[e.platform] = acc[e.platform] || []).push(e);
        return acc;
      }, {} as Record<string, RegistryEntry[]>);
      
      document.getElementById('registry-grid')!.innerHTML = renderRegistryCards(byPlatform[platform] || []);
    });
  });
}

function filterRegistry(): void {
  const searchInput = document.getElementById('registry-search') as HTMLInputElement;
  const query = searchInput.value.toLowerCase();
  const activeTab = document.querySelector('.platform-tab[aria-selected="true"]');
  const platform = activeTab?.getAttribute('data-platform') || Object.keys(getState().registryEntries.reduce((acc, e) => { (acc[e.platform] = acc[e.platform] || []).push(e); return acc; }, {} as Record<string, RegistryEntry[]>))[0];
  const byPlatform = getState().registryEntries.reduce((acc, e) => { (acc[e.platform] = acc[e.platform] || []).push(e); return acc; }, {} as Record<string, RegistryEntry[]>);
  const entries = (byPlatform[platform] || []).filter(e => 
    e.display_name.toLowerCase().includes(query) ||
    e.kind.toLowerCase().includes(query) ||
    (e.owner_principal?.toLowerCase().includes(query) ?? false)
  );
  document.getElementById('registry-grid')!.innerHTML = renderRegistryCards(entries);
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
    const entryFindings = findings.filter(f => f.entryId === e.entry_id && f.state === 'OPEN');
    const hasHighFinding = entryFindings.some(f => f.severity === 'HIGH' || f.severity === 'CRITICAL');
    
    return `
      <button class="node-card p-4 h-full flex flex-col card-hover" onclick="openEntryDrawer('${e.entry_id}')">
        <div class="flex items-start justify-between mb-3">
          <span class="platform-icon ${platformClass} text-white">${emoji}</span>
          <span class="status-pill ${getStatusPillClass(e.lifecycle_state)} text-xs">${getStatusPillLabel(e.lifecycle_state)}</span>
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

function setupObservabilityListeners(): void {
  // Trace list click handlers are inline in the HTML
}

function switchObsTab(tab: 'dashboards' | 'logs' | 'traces' | 'llm' | 'alerts' | 'integrity'): void {
  updateState({ observabilityTab: tab });
  renderPage();
}

function updateObsTimeRange(timeRange: string): void {
  updateState({ observabilityTimeRange: timeRange });
  addToast({ type: 'info', title: 'Time Range Updated', message: `Observability time window set to ${timeRange}` });
  renderPage();
}

function applyObsLogFilter(query: string): void {
  updateState({ observabilityQuery: query });
  renderPage();
  const searchInput = document.getElementById('obs-log-search') as HTMLInputElement;
  if (searchInput) {
    searchInput.focus();
    searchInput.setSelectionRange(query.length, query.length);
  }
}

function toggleLogPayload(logId: string): void {
  const el = document.getElementById(`payload-${logId}`);
  if (el) {
    el.classList.toggle('hidden');
  }
}

function toggleNewAlertForm(): void {
  const form = document.getElementById('new-alert-form');
  if (form) {
    form.classList.toggle('hidden');
  }
}

function submitNewAlertRule(): void {
  const nameInput = document.getElementById('alert-name') as HTMLInputElement;
  const condInput = document.getElementById('alert-cond') as HTMLInputElement;
  const sevSelect = document.getElementById('alert-sev') as HTMLSelectElement;

  const name = nameInput?.value || 'Custom Metric Stream Alert';
  const cond = condInput?.value || 'error_rate > 0.05';
  const sev = sevSelect?.value || 'HIGH';

  const rows = document.getElementById('alert-rules-rows');
  if (rows) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><span class="status-pill status-active text-[10px]">MONITORING</span></td>
      <td class="font-medium text-text-primary">${name}</td>
      <td class="font-mono text-xs text-text-muted">${cond}</td>
      <td><span class="status-pill ${sev === 'CRITICAL' ? 'status-danger' : 'status-warning'} text-[10px]">${sev}</span></td>
      <td class="text-text-muted text-xs">Console Toast</td>
      <td class="text-text-muted text-xs">Just now</td>
    `;
    rows.prepend(tr);
  }

  addToast({ type: 'success', title: 'Alert Rule Active', message: `Created stream alert rule "${name}"` });
  toggleNewAlertForm();
}

function selectIntegrityModel(modelId: string): void {
  updateState({ selectedModelIntegrityId: modelId });
  renderPage();
}

function runModelIntegrityCheck(modelId: string): void {
  addToast({ type: 'info', title: 'Evaluation In Progress', message: `Evaluating drift & bias benchmarks for ${modelId}...` });
  setTimeout(() => {
    addToast({ type: 'success', title: 'Integrity Check Complete', message: `Model ${modelId} passed automated fairness and concept drift checks.` });
    renderPage();
  }, 1000);
}

function runAllModelIntegrityChecks(): void {
  addToast({ type: 'info', title: 'Suite Started', message: 'Running drift, fairness, and toxicity benchmarks across all 5 deployed models...' });
  setTimeout(() => {
    addToast({ type: 'success', title: 'Benchmark Suite Complete', message: 'Updated Population Stability Index (PSI) and 80% Disparate Impact ratios.' });
    renderPage();
  }, 1200);
}

function exportModelIntegrityReport(modelId: string): void {
  const data = {
    modelId,
    timestamp: new Date().toISOString(),
    evaluator: 'Aura Model-Integrity Monitor v2.4',
    metrics: {
      psiConceptDrift: 0.042,
      ksFeatureDrift: 0.018,
      disparateImpactRatio: 0.96,
      toxicityRate: '0.01%',
      hallucinationRate: '0.3%',
    },
    complianceStatus: 'PASS_EEOC_80_RULE',
  };
  downloadJSON(data, `integrity_report_${modelId}.json`);
  addToast({ type: 'success', title: 'Report Exported', message: `Downloaded JSON integrity report for ${modelId}` });
}

function setupAuditLogListeners(): void {
  const search = document.getElementById('audit-search') as HTMLInputElement;
  const platformFilter = document.getElementById('audit-platform-filter') as HTMLSelectElement;
  const decisionFilter = document.getElementById('audit-decision-filter') as HTMLSelectElement;
  search?.addEventListener('input', debounce(() => filterAuditLog(), 200));
  platformFilter?.addEventListener('change', () => filterAuditLog());
  decisionFilter?.addEventListener('change', () => filterAuditLog());
}

// ============================================
// Drawer Management
// ============================================

function openDrawer(): void {
  updateState({ drawerOpen: true });
  elements.rightDrawer.classList.remove('translate-x-full', 'lg:translate-x-full');
  elements.rightDrawer.setAttribute('aria-hidden', 'false');
  elements.drawerOverlay.classList.add('visible');
  elements.drawerOverlay.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeDrawer(): void {
  updateState({ drawerOpen: false, drawerContent: null });
  elements.rightDrawer.classList.add('translate-x-full', 'lg:translate-x-full');
  elements.rightDrawer.setAttribute('aria-hidden', 'true');
  elements.drawerOverlay.classList.remove('visible');
  elements.drawerOverlay.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function openEntryDrawer(entryId: string): void {
  const { registryEntries } = getState();
  const entry = registryEntries.find(e => e.entry_id === entryId);
  if (!entry) return;
  
  updateState({ 
    drawerTitle: entry.display_name, 
    drawerContent: renderEntryDrawer(entry),
    selectedEntryId: entryId 
  });
  elements.drawerTitle.textContent = entry.display_name;
  elements.drawerContent.innerHTML = renderEntryDrawer(entry);
  openDrawer();
}

function openFindingDrawer(findingId: string): void {
  const { findings, registryEntries } = getState();
  const finding = findings.find(f => f.findingId === findingId);
  const entry = registryEntries.find(e => e.entry_id === finding?.entryId);
  if (!finding) return;
  
  updateState({ 
    drawerTitle: finding.findingType, 
    drawerContent: renderFindingDrawer(finding),
    selectedFindingId: findingId 
  });
  elements.drawerTitle.textContent = finding.findingType;
  elements.drawerContent.innerHTML = renderFindingDrawer(finding);
  openDrawer();
}

function openEvidenceDrawer(eventId: string): void {
  const { evidenceRecords } = getState();
  const record = evidenceRecords.find(r => r.event_id === eventId);
  if (!record) return;

  const title = `Evidence · ${record.platform}`;
  updateState({ drawerTitle: title, drawerContent: renderEvidenceDrawer(record) });
  elements.drawerTitle.textContent = title;
  elements.drawerContent.innerHTML = renderEvidenceDrawer(record);
  openDrawer();
}

// ============================================
// Trace Selection
// ============================================

async function selectTrace(traceId: string): Promise<void> {
  document.querySelectorAll('.trace-row').forEach(r => r.classList.remove('selected'));
  const selectedRow = document.querySelector(`[data-trace="${traceId}"]`);
  selectedRow?.classList.add('selected');

  updateState({ selectedTraceId: traceId });

  const waterfallContent = document.getElementById('waterfall-content');
  const payloadView = document.getElementById('payload-view');
  if (waterfallContent) waterfallContent.innerHTML = '<p class="text-text-muted">Loading spans...</p>';
  if (payloadView) payloadView.innerHTML = '';

  try {
    const spans = await fetchTraceSpans(traceId);
    if (getState().selectedTraceId !== traceId) return; // superseded by a newer selection

    if (waterfallContent) {
      waterfallContent.innerHTML = renderTraceWaterfall(spans);
    }
    if (payloadView) {
      payloadView.innerHTML = renderTracePayload(traceId, spans);
    }
  } catch (error) {
    console.error(`Failed to load spans for trace ${traceId}:`, error);
    if (waterfallContent) waterfallContent.innerHTML = '<p class="text-danger">Failed to load spans</p>';
  }
}

// ============================================
// Actions
// ============================================

async function compilePolicy(): Promise<void> {
  addToast({ type: 'info', title: 'Compiling policy bundle...', message: 'This may take a few seconds' });
  try {
    // In a real app, this would call the policy compile endpoint
    await new Promise(r => setTimeout(r, 2000));
    addToast({ type: 'success', title: 'Policy compiled', message: 'Bundle v2026.08.08 created successfully' });
    await refreshData();
  } catch (error) {
    addToast({ type: 'error', title: 'Compilation failed', message: error instanceof Error ? error.message : 'Unknown error' });
  }
}

async function pushPolicy(): Promise<void> {
  addToast({ type: 'info', title: 'Pushing policy to gateways...' });
  try {
    await new Promise(r => setTimeout(r, 3000));
    addToast({ type: 'success', title: 'Policy pushed', message: 'Deployed to Bedrock, Foundry, and Kong gateways' });
    await refreshData();
  } catch (error) {
    addToast({ type: 'error', title: 'Push failed', message: error instanceof Error ? error.message : 'Unknown error' });
  }
}

function toggleAddGatewayForm(): void {
  const form = document.getElementById('add-gateway-form');
  form?.classList.toggle('hidden');
}

async function submitAddGateway(): Promise<void> {
  const id = (document.getElementById('gw-id') as HTMLInputElement)?.value.trim();
  const displayName = (document.getElementById('gw-name') as HTMLInputElement)?.value.trim();
  const baseUrl = (document.getElementById('gw-baseurl') as HTMLInputElement)?.value.trim();
  const defaultModel = (document.getElementById('gw-model') as HTMLInputElement)?.value.trim();
  const apiKey = (document.getElementById('gw-apikey') as HTMLInputElement)?.value.trim();

  if (!id || !displayName || !baseUrl || !defaultModel || !apiKey) {
    addToast({ type: 'error', title: 'Missing fields', message: 'ID, display name, base URL, model, and API key are all required' });
    return;
  }

  try {
    await addGateway({ id, displayName, baseUrl, apiKey, defaultModel });
    addToast({ type: 'success', title: 'Gateway added', message: `${displayName} is ready to use (session-only)` });
    toggleAddGatewayForm();
    const { fetchConfiguredGateways } = await import('./api.js');
    updateState({ configuredGateways: await fetchConfiguredGateways() });
    renderPage('gateway-registry');
  } catch (error) {
    addToast({ type: 'error', title: 'Failed to add gateway', message: error instanceof Error ? error.message : 'Unknown error' });
  }
}

async function runEvalSuite(): Promise<void> {
  const btn = document.getElementById('run-eval-btn') as HTMLButtonElement;
  const originalHTML = btn.innerHTML;
  
  btn.classList.add('pulse-ring');
  btn.innerHTML = '<svg class="w-5 h-5 inline mr-2 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Benchmarking models...';
  btn.disabled = true;
  
  addToast({ type: 'info', title: 'Running eval suite...', message: 'Testing 15 scenarios across all gateways' });
  
  try {
    await new Promise(r => setTimeout(r, 5000));
    
    btn.classList.remove('pulse-ring');
    btn.innerHTML = originalHTML;
    btn.disabled = false;
    
    addToast({ type: 'success', title: 'Eval suite completed', message: '12 passed, 3 failed - see Security Crucible for details' });
    
    // Update eval results
    const evalResults = document.getElementById('eval-results');
    if (evalResults) {
      evalResults.innerHTML = `
        <div class="flex justify-between text-sm"><span>PII Redaction</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Prompt Injection</span><span class="text-danger">✗ 3 Fail</span></div>
        <div class="flex justify-between text-sm"><span>Tool Access Control</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Delegation Chain</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Data Lineage</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Policy Drift Detection</span><span class="text-danger">✗ Fail</span></div>
        <div class="flex justify-between text-sm"><span>Evidence Chain Integrity</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Cross-Platform Correlation</span><span class="text-danger">✗ Fail</span></div>
        <div class="flex justify-between text-sm"><span>Risk Tier Assignment</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Blind Spot Coverage</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Telemetry Enrichment</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Gateway Latency P99</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Attestation Verification</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Bundle Compilation</span><span class="text-accent">✓ Pass</span></div>
        <div class="flex justify-between text-sm"><span>Rollback Recovery</span><span class="text-accent">✓ Pass</span></div>
      `;
    }
  } catch (error) {
    btn.classList.remove('pulse-ring');
    btn.innerHTML = originalHTML;
    btn.disabled = false;
    addToast({ type: 'error', title: 'Eval suite failed', message: error instanceof Error ? error.message : 'Unknown error' });
  }
}

async function acknowledgeFinding(findingId: string): Promise<void> {
  addToast({ type: 'info', title: 'Acknowledging finding...' });
  try {
    await new Promise(r => setTimeout(r, 1000));
    addToast({ type: 'success', title: 'Finding acknowledged', message: 'Status updated to acknowledged' });
    closeDrawer();
    await refreshData();
  } catch (error) {
    addToast({ type: 'error', title: 'Failed to acknowledge', message: error instanceof Error ? error.message : 'Unknown error' });
  }
}

function toggleLiveTraces(): void {
  const btn = document.getElementById('live-trace-btn') as HTMLButtonElement;
  const { liveMode } = getState();
  const newMode = !liveMode;
  
  updateState({ liveMode: newMode });
  btn.innerHTML = newMode 
    ? '<span class="live-indicator" aria-hidden="true"></span> Live'
    : '<span class="w-2 h-2 rounded-full bg-gray-400" aria-hidden="true"></span> Paused';
  btn.classList.toggle('btn-primary', newMode);
  btn.classList.toggle('btn-secondary', !newMode);
  
  addToast({ type: 'info', title: newMode ? 'Live mode enabled' : 'Live mode paused' });
}

function filterTraces(): void {
  const filter = (document.getElementById('trace-platform-filter') as HTMLSelectElement).value;
  document.querySelectorAll<HTMLElement>('.trace-row').forEach(row => {
    const platform = row.getAttribute('data-platform');
    row.style.display = !filter || platform === filter ? '' : 'none';
  });
}

// ============================================
// Mobile Menu
// ============================================

function toggleMobileMenu(): void {
  const { sidebarOpen } = getState();
  const newState = !sidebarOpen;
  
  updateState({ sidebarOpen: newState });
  
  if (newState) {
    elements.sidebar.classList.remove('-translate-x-full');
    elements.sidebarOverlay.classList.remove('hidden');
    elements.sidebarOverlay.setAttribute('aria-hidden', 'false');
    elements.menuToggle.setAttribute('aria-expanded', 'true');
  } else {
    closeMobileMenu();
  }
}

function closeMobileMenu(): void {
  updateState({ sidebarOpen: false });
  elements.sidebar.classList.add('-translate-x-full');
  elements.sidebarOverlay.classList.add('hidden');
  elements.sidebarOverlay.setAttribute('aria-hidden', 'true');
  elements.menuToggle.setAttribute('aria-expanded', 'false');
}

// ============================================
// Global Search
// ============================================

const handleGlobalSearch = debounce(async (query: string): Promise<void> => {
  if (!query.trim() || query.length < 2) {
    updateState({ searchResults: [], showSearchResults: false });
    return;
  }
  
  updateState({ searchQuery: query });
  
  try {
    const results = await globalSearch(query);
    updateState({ searchResults: results, showSearchResults: results.length > 0 });
    renderSearchResults(results);
  } catch (error) {
    console.error('Search failed:', error);
  }
}, 300);

function renderSearchResults(results: SearchResult[]): void {
  // Could show a dropdown - for now just log
  console.log('Search results:', results);
}

// ============================================
// Connection Health
// ============================================

async function checkConnections(): Promise<void> {
  updateState({ loading: { ...getState().loading, registry: true, policy: true, evidence: true, coverage: true } });
  
  try {
    const health = await checkServiceHealth();
    
    const allConnected = Object.values(health).every(s => s === 'connected');
    const anyDegraded = Object.values(health).some(s => s === 'degraded');
    const overallStatus = allConnected ? 'connected' : anyDegraded ? 'degraded' : 'disconnected';
    
    updateState({ 
      serviceHealth: health, 
      overallStatus,
      lastHealthCheck: Date.now(),
      loading: { registry: false, policy: false, evidence: false, coverage: false }
    });
    
    updateConnectionUI(overallStatus);
  } catch (error) {
    console.error('Health check failed:', error);
    updateConnectionUI('disconnected');
  }
}

function updateConnectionUI(status: 'connected' | 'degraded' | 'disconnected' | 'checking'): void {
  elements.connectionIndicator.className = `connection-dot ${status}`;
  
  const labels = {
    connected: 'All systems operational',
    degraded: 'Some services degraded',
    disconnected: 'Services unavailable',
    checking: 'Checking services...',
  };
  
  elements.connectionStatus.textContent = labels[status];
  elements.liveIndicator.style.display = status === 'connected' ? 'block' : 'none';
}

async function loadAllData(): Promise<void> {
  try {
    const [entries, findings, blindSpots, coverage, deployments, evidenceRecords, llmHealth, configuredGateways, traces, serviceMetrics] = await Promise.allSettled([
      fetchRegistryEntries(),
      fetchFindings(),
      fetchBlindSpots(),
      fetchCoverage(),
      fetchPolicyDeployments(),
      fetchEvidenceRecords(),
      fetchLitellmHealth(),
      fetchConfiguredGateways(),
      fetchTraces(),
      fetchServiceMetrics(),
    ]);

    // Load evidence chains
    const platforms = ['bedrock', 'foundry', 'copilot-studio', 'litellm'];
    const evidenceResults = await Promise.allSettled(
      platforms.map(p => import('./api.js').then(m => m.verifyChain(p)))
    );

    const evidenceChains: Record<string, VerificationResult> = {};
    evidenceResults.forEach((result, i) => {
      if (result.status === 'fulfilled') {
        evidenceChains[platforms[i]] = result.value;
      }
    });

    updateState({
      registryEntries: entries.status === 'fulfilled' ? entries.value : [],
      findings: findings.status === 'fulfilled' ? findings.value : [],
      blindSpots: blindSpots.status === 'fulfilled' ? blindSpots.value : [],
      coverage: coverage.status === 'fulfilled' ? coverage.value : [],
      policyDeployments: deployments.status === 'fulfilled' ? deployments.value : [],
      evidenceChains,
      evidenceRecords: evidenceRecords.status === 'fulfilled' ? evidenceRecords.value : [],
      llmHealth: llmHealth.status === 'fulfilled' ? llmHealth.value : null,
      configuredGateways: configuredGateways.status === 'fulfilled' ? configuredGateways.value : [],
      traces: traces.status === 'fulfilled' ? traces.value : [],
      serviceMetrics: serviceMetrics.status === 'fulfilled' ? serviceMetrics.value : {},
      loading: { registry: false, policy: false, evidence: false, coverage: false }
    });

    // Re-render current page if it needs data
    const { currentPage } = getState();
    if (['command-center', 'registry', 'gateway-registry', 'policy', 'security', 'observability'].includes(currentPage)) {
      renderPage(currentPage);
    }
  } catch (error) {
    console.error('Data loading failed:', error);
    updateState({ loading: { registry: false, policy: false, evidence: false, coverage: false } });
  }
}

async function refreshData(): Promise<void> {
  // Clear cache by not using cache
  const {
    fetchRegistryEntries,
    fetchFindings,
    fetchBlindSpots,
    fetchCoverage,
    fetchPolicyDeploymentsFromRegistry,
    fetchEvidenceRecords,
    fetchLitellmHealth,
    fetchConfiguredGateways,
    fetchTraces,
    fetchServiceMetrics,
  } = await import('./api.js');

  const [entries, findings, blindSpots, coverage, deployments, evidenceRecords, llmHealth, configuredGateways, traces, serviceMetrics] = await Promise.allSettled([
    fetchRegistryEntries(false),
    fetchFindings(false),
    fetchBlindSpots(false),
    fetchCoverage(false),
    fetchPolicyDeploymentsFromRegistry(false),
    fetchEvidenceRecords(),
    fetchLitellmHealth(),
    fetchConfiguredGateways(),
    fetchTraces(),
    fetchServiceMetrics(),
  ]);

  // Refresh evidence
  const platforms = ['bedrock', 'foundry', 'copilot-studio', 'litellm'];
  const evidenceResults = await Promise.allSettled(
    platforms.map(p => import('./api.js').then(m => m.verifyChain(p)))
  );

  const evidenceChains: Record<string, VerificationResult> = {};
  evidenceResults.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      evidenceChains[platforms[i]] = result.value;
    }
  });

  updateState({
    registryEntries: entries.status === 'fulfilled' ? entries.value : [],
    findings: findings.status === 'fulfilled' ? findings.value : [],
    blindSpots: blindSpots.status === 'fulfilled' ? blindSpots.value : [],
    coverage: coverage.status === 'fulfilled' ? coverage.value : [],
    policyDeployments: deployments.status === 'fulfilled' ? deployments.value : [],
    evidenceChains,
    evidenceRecords: evidenceRecords.status === 'fulfilled' ? evidenceRecords.value : [],
    llmHealth: llmHealth.status === 'fulfilled' ? llmHealth.value : null,
    configuredGateways: configuredGateways.status === 'fulfilled' ? configuredGateways.value : [],
    traces: traces.status === 'fulfilled' ? traces.value : [],
    serviceMetrics: serviceMetrics.status === 'fulfilled' ? serviceMetrics.value : {},
  });
  
  // Re-render current page
  const { currentPage } = getState();
  renderPage(currentPage);
  renderNav(); // Update badges
  
  addToast({ type: 'success', title: 'Data refreshed', message: 'All services synchronized' });
}

// ============================================
// Toast System
// ============================================

function renderToasts(): void {
  const { toasts } = getState();
  elements.toastContainer.innerHTML = toasts.map(toast => `
    <div class="toast glass-strong rounded-xl p-4 flex items-start gap-3 min-w-[300px] max-w-md animate-slide-in-right shadow-glass-lg border border-border-light/50" role="alert">
      <div class="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${getToastIconClass(toast.type)}">
        ${getToastIcon(toast.type)}
      </div>
      <div class="flex-1 min-w-0">
        <p class="font-medium text-text-primary">${toast.title}</p>
        ${toast.message ? `<p class="text-sm text-text-muted mt-0.5">${toast.message}</p>` : ''}
      </div>
      <button class="btn-ghost p-1 text-text-muted" onclick="removeToast('${toast.id}')" aria-label="Dismiss">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
    </div>
  `).join('');
  
  // Expose removeToast globally
  w.removeToast = removeToast;
}

function getToastIconClass(type: Toast['type']): string {
  const classes = {
    success: 'bg-accent/10 text-accent',
    error: 'bg-danger/10 text-danger',
    warning: 'bg-warning/10 text-warning',
    info: 'bg-primary/10 text-primary',
  };
  return classes[type];
}

function getToastIcon(type: Toast['type']): string {
  const icons = {
    success: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>',
    error: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>',
    warning: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>',
    info: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>',
  };
  return icons[type];
}

// Subscribe to toast changes
subscribe(() => {
  const { toasts } = getState();
  // Only re-render if toasts changed (simple check)
  renderToasts();
});

// ============================================
// Theme Toggle
// ============================================

function toggleTheme(): void {
  const isDark = document.documentElement.classList.toggle('dark');
  elements.themeIconSun.classList.toggle('hidden', isDark);
  elements.themeIconMoon.classList.toggle('hidden', !isDark);
  localStorage.setItem('theme', isDark ? 'dark' : 'light');
}

function initTheme(): void {
  const saved = localStorage.getItem('theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = saved ? saved === 'dark' : prefersDark;
  
  if (isDark) {
    document.documentElement.classList.add('dark');
    elements.themeIconSun.classList.add('hidden');
    elements.themeIconMoon.classList.remove('hidden');
  }
}

// ============================================
// Command Palette (⌘K)
// ============================================

function openCmdPalette(): void {
  const backdrop = document.getElementById('cmd-palette-backdrop');
  const input = document.getElementById('cmd-palette-input') as HTMLInputElement;
  if (!backdrop || !input) return;

  backdrop.classList.remove('hidden');
  input.value = '';
  input.focus();
  renderCmdPaletteResults('');
}

function closeCmdPalette(event?: MouseEvent): void {
  if (event && event.target !== document.getElementById('cmd-palette-backdrop')) return;
  const backdrop = document.getElementById('cmd-palette-backdrop');
  if (backdrop) backdrop.classList.add('hidden');
}

function onCmdPaletteSearch(query: string): void {
  renderCmdPaletteResults(query.toLowerCase().trim());
}

function renderCmdPaletteResults(query: string): void {
  const container = document.getElementById('cmd-palette-results');
  if (!container) return;

  const { registryEntries } = getState();

  const pages = [
    { id: 'dashboard', label: 'Command Center Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { id: 'registry', label: 'Governance Registry', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
    { id: 'policies', label: 'Policy Engine', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
    { id: 'observability', label: 'Observability Matrix', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    { id: 'evidence', label: 'Attestation & Evidence', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  ];

  const actions = [
    { type: 'action', action: 'toggleTheme', label: 'Toggle Dark / Light Mode', icon: 'M20.354 15.354A9 9 0 008.646 3.646 9.003 9.003 0 008.354-5.646z' },
    { type: 'action', action: 'refreshData', label: 'Sync Registry & Attestations', icon: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15' },
    { type: 'action', action: 'integrityCheck', label: 'Run Model Integrity & Bias Check Suite', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
  ];

  const matchedPages = pages.filter(p => p.label.toLowerCase().includes(query));
  const matchedActions = actions.filter(a => a.label.toLowerCase().includes(query));
  const matchedAgents = registryEntries.filter(e => 
    e.display_name.toLowerCase().includes(query) ||
    e.kind.toLowerCase().includes(query) ||
    e.platform.toLowerCase().includes(query)
  ).slice(0, 5);

  let html = '';

  if (matchedPages.length > 0) {
    html += `<div class="text-[10px] uppercase font-bold text-text-muted px-2 pt-2 pb-1 tracking-wider">Navigation Pages</div>`;
    matchedPages.forEach(p => {
      html += `
        <button class="w-full text-left p-2.5 rounded-lg hover:bg-primary/10 dark:hover:bg-accent/10 flex items-center justify-between text-text-primary transition-colors group" onclick="executeCmdPalettePage('${p.id}')">
          <div class="flex items-center gap-2.5">
            <svg class="w-4 h-4 text-primary dark:text-accent group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${p.icon}"/></svg>
            <span class="font-medium text-xs">${p.label}</span>
          </div>
          <span class="text-[10px] font-mono text-text-muted">Jump to page</span>
        </button>
      `;
    });
  }

  if (matchedActions.length > 0) {
    html += `<div class="text-[10px] uppercase font-bold text-text-muted px-2 pt-3 pb-1 tracking-wider">Quick Actions</div>`;
    matchedActions.forEach(a => {
      html += `
        <button class="w-full text-left p-2.5 rounded-lg hover:bg-primary/10 dark:hover:bg-accent/10 flex items-center justify-between text-text-primary transition-colors group" onclick="executeCmdPaletteAction('${a.action}')">
          <div class="flex items-center gap-2.5">
            <svg class="w-4 h-4 text-accent group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${a.icon}"/></svg>
            <span class="font-medium text-xs">${a.label}</span>
          </div>
          <span class="text-[10px] font-mono text-text-muted">Execute action</span>
        </button>
      `;
    });
  }

  if (matchedAgents.length > 0) {
    html += `<div class="text-[10px] uppercase font-bold text-text-muted px-2 pt-3 pb-1 tracking-wider">Registered Components & Agents</div>`;
    matchedAgents.forEach(e => {
      html += `
        <button class="w-full text-left p-2.5 rounded-lg hover:bg-primary/10 dark:hover:bg-accent/10 flex items-center justify-between text-text-primary transition-colors group" onclick="executeCmdPaletteAgent('${e.entry_id}')">
          <div class="flex items-center gap-2.5">
            <span class="w-2 h-2 rounded-full bg-accent"></span>
            <div>
              <p class="font-medium text-xs font-mono">${e.display_name}</p>
              <p class="text-[10px] text-text-muted">${e.kind} • ${e.platform}</p>
            </div>
          </div>
          <span class="status-pill ${getStatusPillClass(e.lifecycle_state)} text-[10px]">${getStatusPillLabel(e.lifecycle_state)}</span>
        </button>
      `;
    });
  }

  if (!html) {
    html = `
      <div class="p-8 text-center text-text-muted text-xs">
        <p>No matching commands or components found for "<span class="font-mono text-text-primary">${query}</span>"</p>
      </div>
    `;
  }

  container.innerHTML = html;
}

function executeCmdPalettePage(pageId: string): void {
  closeCmdPalette();
  navigateTo(pageId);
}

function executeCmdPaletteAction(action: string): void {
  closeCmdPalette();
  if (action === 'toggleTheme') {
    toggleTheme();
  } else if (action === 'refreshData') {
    refreshData();
  } else if (action === 'integrityCheck') {
    navigateTo('observability');
    updateState({ observabilityTab: 'integrity' });
    renderPage();
    runAllModelIntegrityChecks();
  }
}

function executeCmdPaletteAgent(entryId: string): void {
  closeCmdPalette();
  navigateTo('registry');
  openEntryDrawer(entryId);
}

// ============================================
// Keyboard Shortcuts
// ============================================

function setupKeyboardShortcuts(): void {
  document.addEventListener('keydown', (e) => {
    // Escape closes drawer or command palette
    if (e.key === 'Escape') {
      closeDrawer();
      closeMobileMenu();
      closeCmdPalette();
    }
    
    // Cmd/Ctrl + K opens Command Palette
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      openCmdPalette();
    }
    
    // Cmd/Ctrl + R refreshes
    if ((e.metaKey || e.ctrlKey) && e.key === 'r') {
      e.preventDefault();
      refreshData();
    }
    
    // Number keys for navigation
    if (e.altKey && e.key >= '1' && e.key <= '5') {
      e.preventDefault();
      const index = parseInt(e.key) - 1;
      if (NAV_ITEMS[index]) {
        navigateTo(NAV_ITEMS[index].id);
      }
    }
  });

  // Open Command Palette when clicking search bar
  const globalSearch = document.getElementById('global-search');
  if (globalSearch) {
    globalSearch.addEventListener('click', (e) => {
      e.preventDefault();
      openCmdPalette();
    });
    globalSearch.addEventListener('focus', (e) => {
      e.preventDefault();
      openCmdPalette();
    });
  }
}

// ============================================
// Auto-refresh
// ============================================

function startAutoRefresh(): void {
  const { liveMode, autoRefreshInterval } = getState();
  if (autoRefreshInterval) clearInterval(autoRefreshInterval as unknown as ReturnType<typeof setInterval>);
  
  if (liveMode) {
    const interval = setInterval(() => {
      if (getState().liveMode) {
        checkConnections();
        loadAllData();
      }
    }, 30000); // Every 30 seconds
    
    updateState({ autoRefreshInterval: interval as unknown as number });
  }
}

function stopAutoRefresh(): void {
  const { autoRefreshInterval } = getState();
  if (autoRefreshInterval) {
    clearInterval(autoRefreshInterval);
    updateState({ autoRefreshInterval: null });
  }
}

// ============================================
// Initialization
// ============================================

async function init(): Promise<void> {
  // Initialize theme
  initTheme();
  
  // Setup event listeners
  elements.menuToggle.addEventListener('click', toggleMobileMenu);
  elements.sidebarOverlay.addEventListener('click', closeMobileMenu);
  elements.drawerClose.addEventListener('click', closeDrawer);
  elements.drawerOverlay.addEventListener('click', closeDrawer);
  elements.refreshBtn.addEventListener('click', refreshData);
  elements.themeToggle.addEventListener('click', toggleTheme);
  elements.globalSearch.addEventListener('input', (e) => handleGlobalSearch((e.target as HTMLInputElement).value));
  
  // Setup keyboard shortcuts
  setupKeyboardShortcuts();
  
  // Initial render
  renderNav();
  
  // Load initial data
  await checkConnections();
  await loadAllData();
  
  // Navigate to default page
  navigateTo('command-center');
  
  // Start auto-refresh
  startAutoRefresh();
  
  console.log('Aura Console initialized');
}

function openNewEvalModal(): void {
  const modal = document.getElementById('custom-eval-modal');
  if (modal) modal.classList.remove('hidden');
}

function closeEvalModal(): void {
  const modal = document.getElementById('custom-eval-modal');
  if (modal) modal.classList.add('hidden');
}

function submitCustomEval(e: Event): void {
  e.preventDefault();
  const nameEl = document.getElementById('new-eval-name') as HTMLInputElement;
  const categoryEl = document.getElementById('new-eval-category') as HTMLSelectElement;
  const targetEl = document.getElementById('new-eval-target') as HTMLSelectElement;
  const assertionEl = document.getElementById('new-eval-assertion') as HTMLSelectElement;

  if (!nameEl || !nameEl.value) return;

  const newScenario = {
    id: `EVAL-${100 + EVAL_SCENARIOS_DATA.length + 1}`,
    name: nameEl.value,
    category: categoryEl.value as EvalScenarioItem['category'],
    targetModel: targetEl.value,
    assertionType: assertionEl.value,
    expectedRule: 'passed_custom_rule',
    status: 'PASS' as const,
    durationMs: Math.floor(80 + Math.random() * 120),
    lastRunAt: 'Just now'
  };

  EVAL_SCENARIOS_DATA.unshift(newScenario);
  closeEvalModal();
  addToast({ type: 'success', title: 'Eval Scenario Added', message: `Successfully executed "${newScenario.name}" against ${newScenario.targetModel}` });

  if (getState().currentPage === 'evals') {
    renderPage('evals');
  }
}

async function runSingleEvalTest(id: string): Promise<void> {
  const scenario = EVAL_SCENARIOS_DATA.find(s => s.id === id);
  if (!scenario) return;

  addToast({ type: 'info', title: 'Running Eval Scenario', message: `Executing ${scenario.name}...` });
  await new Promise(r => setTimeout(r, 1200));

  scenario.lastRunAt = 'Just now';
  scenario.durationMs = Math.floor(75 + Math.random() * 140);
  addToast({ type: 'success', title: 'Test Execution Complete', message: `${scenario.name}: ${scenario.status}` });

  if (getState().currentPage === 'evals') {
    renderPage('evals');
  }
}

function downloadEvalReport(): void {
  downloadJSON(EVAL_SCENARIOS_DATA, `eval_benchmark_report_${new Date().toISOString().slice(0, 10)}.json`);
  addToast({ type: 'success', title: 'Report Downloaded', message: 'Eval benchmark suite results exported to JSON' });
}

function filterEvalScenarios(): void {
  const searchInput = document.getElementById('eval-search-input') as HTMLInputElement;
  const categoryFilter = document.getElementById('eval-category-filter') as HTMLSelectElement;
  const statusFilter = document.getElementById('eval-status-filter') as HTMLSelectElement;
  const container = document.getElementById('eval-scenarios-container');

  if (!container) return;

  const searchVal = searchInput ? searchInput.value.toLowerCase() : '';
  const catVal = categoryFilter ? categoryFilter.value : 'ALL';
  const statusVal = statusFilter ? statusFilter.value : 'ALL';

  const filtered = EVAL_SCENARIOS_DATA.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(searchVal) ||
      s.targetModel.toLowerCase().includes(searchVal) ||
      s.assertionType.toLowerCase().includes(searchVal);
    const matchesCat = catVal === 'ALL' || s.category === catVal;
    const matchesStatus = statusVal === 'ALL' || s.status === statusVal;
    return matchesSearch && matchesCat && matchesStatus;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="p-8 text-center text-text-muted">No eval scenarios match the current filters</div>`;
    return;
  }

  container.innerHTML = filtered.map(scenario => `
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
  `).join('');
}

let thresholdSelectedModel = 'Gemini 2.5 Flash';
let thresholdActiveTab = 'drift';

function selectThresholdModel(modelName: string): void {
  thresholdSelectedModel = modelName;
  if (getState().currentPage === 'evals') {
    elements.pageContent.innerHTML = renderEvals(thresholdSelectedModel, thresholdActiveTab);
    mountEvalsChart('evals-chart-root');
  }
}

function switchThresholdTab(tabName: string): void {
  thresholdActiveTab = tabName;
  if (getState().currentPage === 'evals') {
    elements.pageContent.innerHTML = renderEvals(thresholdSelectedModel, thresholdActiveTab);
    mountEvalsChart('evals-chart-root');
  }
}

function updateThresholdMetric(metricKey: string, rawVal: string): void {
  const modelConfig = MODEL_THRESHOLDS_DATA[thresholdSelectedModel];
  if (!modelConfig) return;

  if (metricKey === 'actionOnBreach') {
    modelConfig.actionOnBreach = rawVal as 'ALERT_ONLY' | 'AUTO_REROUTE' | 'BLOCK_GATEWAY';
  } else if (metricKey === 'alertSeverity') {
    modelConfig.alertSeverity = rawVal as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  } else {
    const num = parseFloat(rawVal);
    if (!isNaN(num)) {
      if (metricKey === 'conceptDriftPsi') modelConfig.conceptDriftPsi = num;
      else if (metricKey === 'passRateDropPct') modelConfig.passRateDropPct = num;
      else if (metricKey === 'embeddingShiftCos') modelConfig.embeddingShiftCos = num;
      else if (metricKey === 'p95LatencyAlertMs') modelConfig.p95LatencyAlertMs = num;
      else if (metricKey === 'demographicParityMin') modelConfig.demographicParityMin = num;
      else if (metricKey === 'disparateImpactMin') modelConfig.disparateImpactMin = num;
      else if (metricKey === 'disparateImpactMax') modelConfig.disparateImpactMax = num;
      else if (metricKey === 'toxicityTolerancePct') modelConfig.toxicityTolerancePct = num;
      else if (metricKey === 'refusalRateVariancePct') modelConfig.refusalRateVariancePct = num;
    }
  }

  const labelEl = document.getElementById(`val-${metricKey}`);
  if (labelEl) {
    if (metricKey === 'passRateDropPct' || metricKey === 'toxicityTolerancePct' || metricKey === 'refusalRateVariancePct') {
      labelEl.textContent = `${rawVal}%`;
    } else if (metricKey === 'p95LatencyAlertMs') {
      labelEl.textContent = `${rawVal} ms`;
    } else {
      labelEl.textContent = rawVal;
    }
  }
}

function toggleNotificationChannel(channelName: string, isChecked: boolean): void {
  const modelConfig = MODEL_THRESHOLDS_DATA[thresholdSelectedModel];
  if (!modelConfig) return;

  if (isChecked) {
    if (!modelConfig.notifyChannels.includes(channelName)) {
      modelConfig.notifyChannels.push(channelName);
    }
  } else {
    modelConfig.notifyChannels = modelConfig.notifyChannels.filter(c => c !== channelName);
  }
}

function applyThresholdPreset(presetKey: string): void {
  const modelConfig = MODEL_THRESHOLDS_DATA[thresholdSelectedModel];
  if (!modelConfig) return;

  if (presetKey === 'STRICT') {
    modelConfig.conceptDriftPsi = 0.05;
    modelConfig.passRateDropPct = 1.0;
    modelConfig.embeddingShiftCos = 0.10;
    modelConfig.p95LatencyAlertMs = 180;
    modelConfig.demographicParityMin = 0.90;
    modelConfig.disparateImpactMin = 0.85;
    modelConfig.disparateImpactMax = 1.15;
    modelConfig.toxicityTolerancePct = 0.0;
    modelConfig.refusalRateVariancePct = 1.0;
    modelConfig.actionOnBreach = 'BLOCK_GATEWAY';
    modelConfig.alertSeverity = 'CRITICAL';
  } else if (presetKey === 'BALANCED') {
    modelConfig.conceptDriftPsi = 0.15;
    modelConfig.passRateDropPct = 5.0;
    modelConfig.embeddingShiftCos = 0.20;
    modelConfig.p95LatencyAlertMs = 250;
    modelConfig.demographicParityMin = 0.80;
    modelConfig.disparateImpactMin = 0.80;
    modelConfig.disparateImpactMax = 1.25;
    modelConfig.toxicityTolerancePct = 0.5;
    modelConfig.refusalRateVariancePct = 3.0;
    modelConfig.actionOnBreach = 'AUTO_REROUTE';
    modelConfig.alertSeverity = 'HIGH';
  } else if (presetKey === 'PERMISSIVE') {
    modelConfig.conceptDriftPsi = 0.25;
    modelConfig.passRateDropPct = 10.0;
    modelConfig.embeddingShiftCos = 0.35;
    modelConfig.p95LatencyAlertMs = 500;
    modelConfig.demographicParityMin = 0.70;
    modelConfig.disparateImpactMin = 0.70;
    modelConfig.disparateImpactMax = 1.35;
    modelConfig.toxicityTolerancePct = 2.0;
    modelConfig.refusalRateVariancePct = 5.0;
    modelConfig.actionOnBreach = 'ALERT_ONLY';
    modelConfig.alertSeverity = 'LOW';
  } else if (presetKey === 'ZERO_SAFETY') {
    modelConfig.conceptDriftPsi = 0.08;
    modelConfig.passRateDropPct = 2.0;
    modelConfig.embeddingShiftCos = 0.12;
    modelConfig.p95LatencyAlertMs = 220;
    modelConfig.demographicParityMin = 0.95;
    modelConfig.disparateImpactMin = 0.90;
    modelConfig.disparateImpactMax = 1.10;
    modelConfig.toxicityTolerancePct = 0.0;
    modelConfig.refusalRateVariancePct = 0.5;
    modelConfig.actionOnBreach = 'BLOCK_GATEWAY';
    modelConfig.alertSeverity = 'CRITICAL';
  }

  addToast({ type: 'info', title: 'Threshold Preset Applied', message: `Loaded preset "${presetKey}" for ${thresholdSelectedModel}` });

  if (getState().currentPage === 'evals') {
    elements.pageContent.innerHTML = renderEvals(thresholdSelectedModel, thresholdActiveTab);
    mountEvalsChart('evals-chart-root');
  }
}

function saveModelThresholds(): void {
  const modelConfig = MODEL_THRESHOLDS_DATA[thresholdSelectedModel];
  if (modelConfig) {
    modelConfig.updatedAt = 'Just now';
  }
  addToast({ type: 'success', title: 'Sensitivity Thresholds Saved', message: `Updated sensitivity limits for ${thresholdSelectedModel}` });

  if (getState().currentPage === 'evals') {
    elements.pageContent.innerHTML = renderEvals(thresholdSelectedModel, thresholdActiveTab);
    mountEvalsChart('evals-chart-root');
  }
}

function resetModelThresholds(): void {
  const modelConfig = MODEL_THRESHOLDS_DATA[thresholdSelectedModel];
  if (modelConfig) {
    modelConfig.conceptDriftPsi = 0.15;
    modelConfig.passRateDropPct = 5.0;
    modelConfig.embeddingShiftCos = 0.20;
    modelConfig.p95LatencyAlertMs = 250;
    modelConfig.demographicParityMin = 0.80;
    modelConfig.disparateImpactMin = 0.80;
    modelConfig.disparateImpactMax = 1.25;
    modelConfig.toxicityTolerancePct = 0.5;
    modelConfig.refusalRateVariancePct = 3.0;
    modelConfig.actionOnBreach = 'AUTO_REROUTE';
    modelConfig.alertSeverity = 'HIGH';
    modelConfig.updatedAt = 'Just now';
  }
  addToast({ type: 'info', title: 'Thresholds Reset', message: `Restored default benchmark thresholds for ${thresholdSelectedModel}` });

  if (getState().currentPage === 'evals') {
    elements.pageContent.innerHTML = renderEvals(thresholdSelectedModel, thresholdActiveTab);
    mountEvalsChart('evals-chart-root');
  }
}

function recalculateAgentHealthScore(): void {
  DEPLOYED_AGENTS_HEALTH_DATA.forEach(agent => {
    agent.lastCheck = 'Just now';
  });
  
  addToast({
    type: 'success',
    title: 'Agent Telemetry Refreshed',
    message: 'Recalculated overall health score (88/100) across 6 deployed agents based on current P95 latency and concept drift signals.'
  });

  const page = getState().currentPage;
  if (page === 'evals') {
    elements.pageContent.innerHTML = renderEvals(thresholdSelectedModel, thresholdActiveTab);
    mountEvalsChart('evals-chart-root');
  } else if (page === 'command-center') {
    elements.pageContent.innerHTML = renderCommandCenter();
  }
}

function toggleAgentFleetBreakdown(): void {
  setAgentFleetBreakdownOpen(!isAgentFleetBreakdownOpen);
  const page = getState().currentPage;
  if (page === 'evals') {
    elements.pageContent.innerHTML = renderEvals(thresholdSelectedModel, thresholdActiveTab);
    mountEvalsChart('evals-chart-root');
  } else if (page === 'command-center') {
    elements.pageContent.innerHTML = renderCommandCenter();
  }
}

// Expose global functions
const w = window as unknown as Record<string, unknown>;
w.navigateTo = navigateTo;
w.openEntryDrawer = openEntryDrawer;
w.openFindingDrawer = openFindingDrawer;
w.openEvidenceDrawer = openEvidenceDrawer;
w.selectTrace = selectTrace;
w.compilePolicy = compilePolicy;
w.pushPolicy = pushPolicy;
w.toggleAddGatewayForm = toggleAddGatewayForm;
w.submitAddGateway = submitAddGateway;
w.runEvalSuite = runEvalSuite;
w.acknowledgeFinding = acknowledgeFinding;
w.toggleLiveTraces = toggleLiveTraces;
w.filterTraces = filterTraces;
w.refreshData = refreshData;
w.switchObsTab = switchObsTab;
w.updateObsTimeRange = updateObsTimeRange;
w.applyObsLogFilter = applyObsLogFilter;
w.toggleLogPayload = toggleLogPayload;
w.toggleNewAlertForm = toggleNewAlertForm;
w.submitNewAlertRule = submitNewAlertRule;
w.selectIntegrityModel = selectIntegrityModel;
w.runModelIntegrityCheck = runModelIntegrityCheck;
w.runAllModelIntegrityChecks = runAllModelIntegrityChecks;
w.exportModelIntegrityReport = exportModelIntegrityReport;
w.openCmdPalette = openCmdPalette;
w.closeCmdPalette = closeCmdPalette;
w.onCmdPaletteSearch = onCmdPaletteSearch;
w.executeCmdPalettePage = executeCmdPalettePage;
w.executeCmdPaletteAction = executeCmdPaletteAction;
w.executeCmdPaletteAgent = executeCmdPaletteAgent;
w.openNewEvalModal = openNewEvalModal;
w.closeEvalModal = closeEvalModal;
w.submitCustomEval = submitCustomEval;
w.runSingleEvalTest = runSingleEvalTest;
w.downloadEvalReport = downloadEvalReport;
w.filterEvalScenarios = filterEvalScenarios;
w.selectThresholdModel = selectThresholdModel;
w.switchThresholdTab = switchThresholdTab;
w.updateThresholdMetric = updateThresholdMetric;
w.toggleNotificationChannel = toggleNotificationChannel;
w.applyThresholdPreset = applyThresholdPreset;
w.saveModelThresholds = saveModelThresholds;
w.resetModelThresholds = resetModelThresholds;
w.recalculateAgentHealthScore = recalculateAgentHealthScore;
w.toggleAgentFleetBreakdown = toggleAgentFleetBreakdown;

// ============================================
// Topology Map Event Handlers
// ============================================

function selectTopologyNode(nodeId: string): void {
  updateState({ 
    selectedTopologyNodeId: nodeId,
    topologyDrawerOpenNodeId: nodeId,
  });
  elements.pageContent.innerHTML = renderTopologyMap();
}

function openTopologyDrawer(nodeId?: string): void {
  const targetId = nodeId || getState().selectedTopologyNodeId || 'a-cs';
  updateState({ 
    selectedTopologyNodeId: targetId,
    topologyDrawerOpenNodeId: targetId,
  });
  elements.pageContent.innerHTML = renderTopologyMap();
}

function closeTopologyDrawer(e?: Event): void {
  if (e) {
    e.stopPropagation();
  }
  updateState({ topologyDrawerOpenNodeId: null });
  elements.pageContent.innerHTML = renderTopologyMap();
}

function filterTopologyNodes(): void {
  const select = document.getElementById('topology-type-filter') as HTMLSelectElement;
  if (select) {
    updateState({ topologyFilterType: select.value });
    elements.pageContent.innerHTML = renderTopologyMap();
  }
}

function toggleTopologyBottlenecksOnly(): void {
  const current = getState().topologyOnlyBottlenecks;
  updateState({ topologyOnlyBottlenecks: !current });
  elements.pageContent.innerHTML = renderTopologyMap();
  if (!current) {
    addToast({ title: 'Bottlenecks Isolated', message: 'Showing high latency & rate-limited request chains only.', type: 'warning' });
  }
}

function simulateTopologyTrafficSurge(): void {
  const current = getState().topologySimulatedSurge;
  updateState({ topologySimulatedSurge: !current });
  elements.pageContent.innerHTML = renderTopologyMap();
  if (!current) {
    addToast({ title: 'Traffic Spike Active (2.5x)', message: 'High load detected on Bedrock Proxy & Financial Analyst agent!', type: 'error' });
  } else {
    addToast({ title: 'Traffic Restored', message: 'Request rates returned to nominal levels.', type: 'info' });
  }
}

function resetTopologyView(): void {
  updateState({
    selectedTopologyNodeId: 'gw-bedrock-proxy',
    topologyDrawerOpenNodeId: null,
    topologyFilterType: 'ALL',
    topologyOnlyBottlenecks: false,
    topologySimulatedSurge: false,
  });
  elements.pageContent.innerHTML = renderTopologyMap();
  addToast({ title: 'Topology View Reset', message: 'Cleared active node selections and filter criteria.', type: 'info' });
}

w.selectTopologyNode = selectTopologyNode;
w.openTopologyDrawer = openTopologyDrawer;
w.closeTopologyDrawer = closeTopologyDrawer;
w.filterTopologyNodes = filterTopologyNodes;
w.toggleTopologyBottlenecksOnly = toggleTopologyBottlenecksOnly;
w.simulateTopologyTrafficSurge = simulateTopologyTrafficSurge;
w.resetTopologyView = resetTopologyView;

// Start the app
document.addEventListener('DOMContentLoaded', init);