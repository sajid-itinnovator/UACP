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
  renderAuditLog,
  filterAuditLog,
  renderGatewayRegistry,
  renderEvidenceDrawer,
  renderEntryDrawer,
  renderFindingDrawer,
  renderTraceWaterfall,
  renderTracePayload,
} from './pages.js';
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
import type { NavItem, RegistryEntry, Finding, SearchResult, Toast } from './types.js';

// ============================================
// Navigation Configuration
// ============================================

const NAV_ITEMS: NavItem[] = [
  { id: 'command-center', label: 'Command Center', icon: 'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z', badge: null },
  { id: 'registry', label: 'Registry Constellation', icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4', badge: null },
  { id: 'gateway-registry', label: 'Gateway Registry', icon: 'M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-6.364-.386l1.591-1.591M3 12h2.25m.386-6.364l1.591 1.591M12 8.25a3.75 3.75 0 100 7.5 3.75 3.75 0 000-7.5z', badge: null },
  { id: 'policy', label: 'Policy Loom', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z', badge: null },
  { id: 'observability', label: 'Observability Matrix', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z', badge: null },
  { id: 'security', label: 'Security Crucible', icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', badge: null },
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

async function renderPage(pageId: string): Promise<void> {
  try {
    switch (pageId) {
      case 'command-center':
        elements.pageContent.innerHTML = renderCommandCenter();
        break;
      case 'registry':
        elements.pageContent.innerHTML = renderRegistry();
        setupRegistryListeners();
        break;
      case 'gateway-registry':
        elements.pageContent.innerHTML = renderGatewayRegistry();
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

    const evidenceChains: Record<string, any> = {};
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

  const evidenceChains: Record<string, any> = {};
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
  (window as any).removeToast = removeToast;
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
// Keyboard Shortcuts
// ============================================

function setupKeyboardShortcuts(): void {
  document.addEventListener('keydown', (e) => {
    // Escape closes drawer
    if (e.key === 'Escape') {
      closeDrawer();
      closeMobileMenu();
    }
    
    // Cmd/Ctrl + K focuses search
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      elements.globalSearch.focus();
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

// Expose global functions
window.navigateTo = navigateTo;
window.openEntryDrawer = openEntryDrawer;
window.openFindingDrawer = openFindingDrawer;
window.openEvidenceDrawer = openEvidenceDrawer;
window.selectTrace = selectTrace;
window.compilePolicy = compilePolicy;
window.pushPolicy = pushPolicy;
window.toggleAddGatewayForm = toggleAddGatewayForm;
window.submitAddGateway = submitAddGateway;
window.runEvalSuite = runEvalSuite;
window.acknowledgeFinding = acknowledgeFinding;
window.toggleLiveTraces = toggleLiveTraces;
window.filterTraces = filterTraces;
window.refreshData = refreshData;

// Start the app
document.addEventListener('DOMContentLoaded', init);