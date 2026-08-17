// Aura Console - Main Application
// Connects to UACP APIs: Registry (3000), Policy (3001), Evidence (3002), Gateway (3003), Telemetry (3004)

const API_BASE = {
  registry: 'http://localhost:3000',
  policy: 'http://localhost:3001',
  evidence: 'http://localhost:3002',
  gateway: 'http://localhost:3003',
  telemetry: 'http://localhost:3004',
};

const NAV_ITEMS = [
  { id: 'command-center', label: 'Command Center', icon: 'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z', badge: null },
  { id: 'registry', label: 'Registry Constellation', icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4', badge: null },
  { id: 'policy', label: 'Policy Loom', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z', badge: null },
  { id: 'observability', label: 'Observability Matrix', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z', badge: null },
  { id: 'security', label: 'Security Crucible', icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', badge: null },
];

// State
let currentPage = 'command-center';
let registryData = { entries: [], findings: [], blindSpots: [], coverage: [] };
let policyData = { bundles: [], attestations: [] };
let evidenceData = { chains: {} };
let telemetryData = { spans: [] };

// DOM elements
const app = document.getElementById('app');
const sidebar = document.getElementById('sidebar');
const sidebarOverlay = document.getElementById('sidebar-overlay');
const navMenu = document.getElementById('nav-menu');
const pageTitle = document.getElementById('page-title');
const pageContent = document.getElementById('page-content');
const rightDrawer = document.getElementById('right-drawer');
const drawerTitle = document.getElementById('drawer-title');
const drawerContent = document.getElementById('drawer-content');
const connectionIndicator = document.getElementById('connection-indicator');

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  renderNav();
  setupEventListeners();
  await checkConnections();
  await loadAllData();
  navigateTo(currentPage);
});

// Navigation rendering
function renderNav() {
  navMenu.innerHTML = NAV_ITEMS.map(item => `
    <button 
      class="sidebar-link w-full text-left flex items-center gap-3 ${item.id === currentPage ? 'active' : ''}" 
      data-page="${item.id}"
      aria-current="${item.id === currentPage ? 'page' : 'false'}"
    >
      <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${item.icon}"/>
      </svg>
      <span>${item.label}</span>
      ${item.badge ? `<span class="ml-auto px-2 py-0.5 text-xs font-medium rounded-full bg-primary/10 text-primary">${item.badge}</span>` : ''}
    </button>
  `).join('');
  
  // Add click listeners
  navMenu.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });
}

function setupEventListeners() {
  // Mobile menu toggle
  document.getElementById('menu-toggle').addEventListener('click', toggleMobileMenu);
  sidebarOverlay.addEventListener('click', closeMobileMenu);
  
  // Drawer close
  document.getElementById('drawer-close').addEventListener('click', closeDrawer);
  
  // Global search
  document.getElementById('global-search').addEventListener('input', debounce(handleGlobalSearch, 300));
  
  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDrawer();
    if (e.metaKey || e.ctrlKey) {
      if (e.key === 'k') { e.preventDefault(); document.getElementById('global-search').focus(); }
    }
  });
}

function toggleMobileMenu() {
  const isOpen = sidebar.classList.toggle('-translate-x-full');
  sidebar.classList.remove('hidden');
  sidebar.classList.remove('-translate-x-full');
  sidebarOverlay.classList.toggle('hidden');
  sidebarOverlay.setAttribute('aria-hidden', !isOpen);
}

function closeMobileMenu() {
  sidebar.classList.add('-translate-x-full');
  sidebarOverlay.classList.add('hidden');
  sidebarOverlay.setAttribute('aria-hidden', 'true');
}

// API helpers
async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json();
}

// Data loading
async function checkConnections() {
  try {
    await Promise.all([
      apiFetch(`${API_BASE.registry}/health`),
      apiFetch(`${API_BASE.policy}/health`),
      apiFetch(`${API_BASE.evidence}/health`),
      apiFetch(`${API_BASE.gateway}/health`),
      apiFetch(`${API_BASE.telemetry}/health`),
    ]);
    connectionIndicator.classList.add('bg-accent');
    connectionIndicator.classList.remove('bg-primary');
  } catch (e) {
    connectionIndicator.classList.remove('bg-accent');
    connectionIndicator.classList.add('bg-primary');
    console.warn('Some services unavailable:', e.message);
  }
}

async function loadAllData() {
  await Promise.allSettled([
    loadRegistryData(),
    loadPolicyData(),
    loadEvidenceData(),
    loadTelemetryData(),
  ]);
}

async function loadRegistryData() {
  try {
    const [entries, findings, blindSpots, coverage] = await Promise.all([
      apiFetch(`${API_BASE.registry}/v1/entries`),
      apiFetch(`${API_BASE.registry}/v1/findings`),
      apiFetch(`${API_BASE.registry}/v1/blind-spots`),
      apiFetch(`${API_BASE.registry}/v1/coverage`),
    ]);
    registryData = { entries: entries.entries || [], findings: findings.findings || [], blindSpots: blindSpots.blindSpots || [], coverage: coverage.coverage || [] };
  } catch (e) {
    console.error('Registry load failed:', e);
  }
}

async function loadPolicyData() {
  try {
    // Policy service doesn't have a list endpoint, but we can check compiled bundles
    // For demo, we'll use mock data
    policyData = { bundles: [], attestations: [] };
  } catch (e) {
    console.error('Policy load failed:', e);
  }
}

async function loadEvidenceData() {
  try {
    const platforms = ['bedrock', 'foundry', 'copilot-studio'];
    for (const platform of platforms) {
      const verify = await apiFetch(`${API_BASE.evidence}/verify?platform=${platform}`);
      evidenceData.chains[platform] = verify;
    }
  } catch (e) {
    console.error('Evidence load failed:', e);
  }
}

async function loadTelemetryData() {
  // Telemetry spans are queried via registry coverage API
  telemetryData.spans = [];
}

// Navigation
function navigateTo(pageId) {
  if (!NAV_ITEMS.find(i => i.id === pageId)) return;
  currentPage = pageId;
  const item = NAV_ITEMS.find(i => i.id === pageId);
  pageTitle.textContent = item.label;
  
  // Update nav active state
  navMenu.querySelectorAll('[data-page]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === pageId);
    btn.setAttribute('aria-current', btn.dataset.page === pageId ? 'page' : 'false');
  });
  
  closeMobileMenu();
  closeDrawer();
  
  // Render page
  pageContent.innerHTML = '<div class="shimmer h-64 rounded-2xl" aria-busy="true"></div>';
  requestAnimationFrame(() => renderPage(pageId));
}

async function renderPage(pageId) {
  switch (pageId) {
    case 'command-center': renderCommandCenter(); break;
    case 'registry': renderRegistry(); break;
    case 'policy': renderPolicy(); break;
    case 'observability': renderObservability(); break;
    case 'security': renderSecurity(); break;
  }
}

// Page renderers
function renderCommandCenter() {
  const stats = [
    { label: 'Total Entries', value: registryData.entries.length, icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7', trend: '+12%' },
    { label: 'Open Findings', value: registryData.findings.filter(f => f.state === 'OPEN').length, icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z', trend: '-3' },
    { label: 'Telemetry Coverage', value: registryData.coverage.reduce((sum, c) => sum + parseFloat(c.telemetry_coverage_percent), 0).toFixed(1) + '%', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z', trend: '+7.1%' },
    { label: 'Active Chains', value: Object.values(evidenceData.chains).filter(c => c.valid).length + '/' + Object.keys(evidenceData.chains).length, icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1', trend: 'Verified' },
  ];

  const recentFindings = registryData.findings
    .filter(f => f.state === 'OPEN')
    .slice(0, 5)
    .map(f => {
      const entry = registryData.entries.find(e => e.entry_id === f.entryId);
      return { ...f, entryName: entry?.display_name || 'Unknown', platform: entry?.platform || 'Unknown' };
    });

  const coverageByPlatform = registryData.coverage.map(c => ({
    platform: c.platform,
    coverage: parseFloat(c.telemetry_coverage_percent),
    active: c.active_entries,
    withTelemetry: c.entries_with_telemetry,
  }));

  pageContent.innerHTML = `
    <div class="space-y-6 fade-in">
      <!-- Stats Row -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        ${stats.map(s => `
          <div class="stat-card p-6 flex items-start gap-4">
            <div class="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
              <svg class="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${s.icon}"/></svg>
            </div>
            <div>
              <p class="text-sm text-text-muted uppercase tracking-wider">${s.label}</p>
              <p class="text-3xl font-bold tracking-tight mt-1">${s.value}</p>
              <p class="text-xs text-accent font-medium mt-1">${s.trend}</p>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Main Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Live Routing Map -->
        <div class="stat-card p-6 lg:col-span-2">
          <div class="flex items-center justify-between mb-6">
            <h3 class="text-lg font-semibold">Live Routing Map</h3>
            <span class="status-pill status-active">LIVE</span>
          </div>
          <div class="relative h-64 rounded-xl bg-white/30 p-4">
            ${renderRoutingMap()}
          </div>
        </div>

        <!-- Active Alerts / Recent Findings -->
        <div class="stat-card p-6">
          <h3 class="text-lg font-semibold mb-4">Active Findings</h3>
          <div class="space-y-3 max-h-64 overflow-y-auto scrollbar-thin">
            ${recentFindings.length === 0 ? `
              <div class="text-center py-8 text-text-muted">No active findings</div>
            ` : recentFindings.map(f => `
              <button class="w-full text-left p-3 glass rounded-xl card-hover flex items-center gap-3" onclick="openFindingDrawer('${f.findingId}')">
                <span class="w-2 h-2 rounded-full ${f.severity === 'HIGH' ? 'bg-red-500' : f.severity === 'MEDIUM' ? 'bg-yellow-500' : 'bg-teal-500'}"></span>
                <div class="flex-1 min-w-0">
                  <p class="font-medium truncate">${f.findingType}</p>
                  <p class="text-xs text-text-muted truncate">${f.entryName} • ${f.platform}</p>
                </div>
                <span class="status-pill ${f.severity === 'HIGH' ? 'status-warning' : f.severity === 'MEDIUM' ? 'status-warning' : 'status-inactive'}">${f.severity}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Telemetry Coverage -->
        <div class="stat-card p-6">
          <h3 class="text-lg font-semibold mb-4">Telemetry Coverage by Platform</h3>
          <div class="space-y-4">
            ${coverageByPlatform.map(c => `
              <div>
                <div class="flex items-center justify-between text-sm mb-1">
                  <span class="font-medium capitalize">${c.platform}</span>
                  <span class="text-text-muted">${c.coverage}% (${c.withTelemetry}/${c.active})</span>
                </div>
                <div class="h-2 bg-white/30 rounded-full overflow-hidden">
                  <div class="h-full bg-primary rounded-full transition-all duration-500" style="width: ${c.coverage}%"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Blind Spots Summary -->
      <div class="stat-card p-6">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-lg font-semibold">Blind Spots Summary</h3>
          <button class="text-sm text-primary font-medium hover:underline" onclick="navigateTo('registry')">View all</button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          ${registryData.blindSpots.map(b => `
            <div class="glass rounded-xl p-4">
              <p class="font-medium capitalize">${b.platform}</p>
              <div class="mt-2 space-y-1 text-sm">
                <div class="flex justify-between"><span class="text-text-muted">Scanned</span><span>${b.scanned_scopes.length || '—'}</span></div>
                <div class="flex justify-between"><span class="text-text-muted">Skipped</span><span class="text-yellow-600">${b.skipped_scopes.length || '—'}</span></div>
              </div>
              ${b.skipped_scopes.length > 0 ? `
                <div class="mt-2 pt-2 border-t border-white/40">
                  <p class="text-xs text-text-muted">Skipped: ${b.skipped_scopes.join(', ')}</p>
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderRoutingMap() {
  // SVG-based routing visualization
  return `
    <svg viewBox="0 0 800 256" class="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#7C3AED" />
        </marker>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
          <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <!-- Background nodes -->
      <rect x="40" y="40" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      <rect x="320" y="40" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      <rect x="600" y="40" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      
      <rect x="40" y="156" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      <rect x="320" y="156" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
      <rect x="600" y="156" width="160" height="80" rx="16" fill="rgba(255,255,255,0.6)" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>

      <!-- Routing lines (animated) -->
      <path class="routing-line" d="M120 80 L240 80" marker-end="url(#arrowhead)" filter="url(#glow)"/>
      <path class="routing-line" d="M400 80 L520 80" marker-end="url(#arrowhead)" filter="url(#glow)"/>
      <path class="routing-line" d="M120 156 L240 156" marker-end="url(#arrowhead)" filter="url(#glow)"/>
      <path class="routing-line" d="M400 156 L520 156" marker-end="url(#arrowhead)" filter="url(#glow)"/>
      
      <path class="routing-line" d="M120 120 L120 156" marker-end="url(#arrowhead)" stroke="#14B8A6" stroke-dasharray="4,4"/>
      <path class="routing-line" d="M400 120 L400 156" marker-end="url(#arrowhead)" stroke="#14B8A6" stroke-dasharray="4,4"/>
      <path class="routing-line" d="M680 120 L680 156" marker-end="url(#arrowhead)" stroke="#14B8A6" stroke-dasharray="4,4"/>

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
      <text x="240" y="151" text-anchor="middle" class="text-[10px] fill-text-warning font-mono">156ms</text>
      <text x="520" y="151" text-anchor="middle" class="text-[10px] fill-accent font-mono">31ms</text>
    </svg>
  `;
}

function renderRegistry() {
  // Group entries by platform
  const byPlatform = registryData.entries.reduce((acc, e) => {
    (acc[e.platform] = acc[e.platform] || []).push(e);
    return acc;
  }, {});

  pageContent.innerHTML = `
    <div class="fade-in">
      <!-- Search/Filter Bar -->
      <div class="mb-6">
        <div class="max-w-xl mx-auto">
          <div class="relative">
            <svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
            <input type="search" id="registry-search" placeholder="Search agents, tools, models, skills..." class="w-full h-16 pl-12 pr-4 glass rounded-full text-lg outline-none" aria-label="Search registry">
          </div>
        </div>
      </div>

      <!-- Stats Summary -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div class="stat-card p-4 text-center">
          <p class="text-3xl font-bold">${registryData.entries.length}</p>
          <p class="text-sm text-text-muted">Total Components</p>
        </div>
        <div class="stat-card p-4 text-center">
          <p class="text-3xl font-bold">${registryData.entries.filter(e => e.kind === 'AGENT').length}</p>
          <p class="text-sm text-text-muted">Agents</p>
        </div>
        <div class="stat-card p-4 text-center">
          <p class="text-3xl font-bold">${registryData.entries.filter(e => e.kind === 'TOOL').length}</p>
          <p class="text-sm text-text-muted">Tools</p>
        </div>
        <div class="stat-card p-4 text-center">
          <p class="text-3xl font-bold">${registryData.entries.filter(e => e.owner_principal === null).length}</p>
          <p class="text-sm text-text-muted">Unowned</p>
        </div>
      </div>

      <!-- Platform Tabs -->
      <div class="flex flex-wrap gap-2 mb-6" id="platform-tabs">
        ${Object.keys(byPlatform).map((p, i) => `
          <button class="platform-tab px-4 py-2 glass rounded-xl text-sm font-medium ${i === 0 ? 'bg-primary/10 text-primary border-primary/20' : ''}" data-platform="${p}">
            ${p.charAt(0).toUpperCase() + p.slice(1)}
            <span class="ml-2 px-2 py-0.5 text-xs rounded-full bg-white/60">${byPlatform[p].length}</span>
          </button>
        `).join('')}
      </div>

      <!-- Component Grid -->
      <div id="registry-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        ${renderRegistryCards(byPlatform[Object.keys(byPlatform)[0]] || [])}
      </div>
    </div>
  `;

  // Event listeners
  document.getElementById('registry-search').addEventListener('input', debounce(() => filterRegistry(byPlatform), 200));
  document.querySelectorAll('.platform-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.platform-tab').forEach(b => b.classList.remove('bg-primary/10', 'text-primary', 'border-primary/20'));
      btn.classList.add('bg-primary/10', 'text-primary', 'border-primary/20');
      document.getElementById('registry-grid').innerHTML = renderRegistryCards(byPlatform[btn.dataset.platform] || []);
    });
  });
}

function renderRegistryCards(entries) {
  if (entries.length === 0) {
    return `<div class="col-span-full glass rounded-2xl p-12 text-center text-text-muted">No components found</div>`;
  }
  return entries.map(e => `
    <button class="card-hover glass rounded-2xl p-4 h-full flex flex-col" onclick="openEntryDrawer('${e.entry_id}')">
      <div class="flex items-start justify-between mb-3">
        <span class="text-3xl">${getPlatformIcon(e.platform)}</span>
        <span class="status-pill ${e.lifecycle_state === 'ACTIVE' ? 'status-active' : 'status-inactive'}">${e.lifecycle_state}</span>
      </div>
      <h4 class="font-semibold mb-1 truncate">${e.display_name}</h4>
      <p class="text-xs text-text-muted mb-3">${e.kind} • ${e.platform}</p>
      <div class="flex items-center gap-2 mt-auto">
        ${e.owner_principal ? `
          <span class="text-xs text-text-muted flex items-center gap-1">
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
            ${e.owner_principal}
          </span>
        ` : `
          <span class="status-pill status-warning text-xs">Unowned</span>
        `}
        ${e.risk_tier ? `<span class="status-pill status-inactive">${e.risk_tier}</span>` : ''}
        ${e.principal_id ? `<span class="status-pill status-active text-xs">Correlated</span>` : ''}
      </div>
    </button>
  `).join('');
}

function filterRegistry(byPlatform) {
  const query = document.getElementById('registry-search').value.toLowerCase();
  const activeTab = document.querySelector('.platform-tab.bg-primary\\/10');
  const platform = activeTab?.dataset.platform || Object.keys(byPlatform)[0];
  const entries = (byPlatform[platform] || []).filter(e => 
    e.display_name.toLowerCase().includes(query) ||
    e.kind.toLowerCase().includes(query) ||
    (e.owner_principal?.toLowerCase().includes(query) || false)
  );
  document.getElementById('registry-grid').innerHTML = renderRegistryCards(entries);
}

function renderPolicy() {
  pageContent.innerHTML = `
    <div class="fade-in">
      <div class="glass rounded-2xl p-8 text-center">
        <svg class="w-16 h-16 mx-auto text-text-muted mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
        <h3 class="text-xl font-semibold mb-2">Policy Loom</h3>
        <p class="text-text-muted mb-6 max-w-md mx-auto">Visual rule builder for guardrails, access control, and identity authority. Compile and push policy bundles to all gateways.</p>
        <div class="space-y-3 max-w-md mx-auto">
          <button class="btn-primary w-full" onclick="compilePolicy()">Compile Policy Bundle</button>
          <button class="w-full glass py-3 rounded-xl font-medium hover:bg-white/60" onclick="pushPolicy()">Push to Gateways</button>
        </div>
        <div class="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
          <div class="glass rounded-xl p-4"><p class="text-2xl font-bold">0</p><p class="text-sm text-text-muted">Active Rules</p></div>
          <div class="glass rounded-xl p-4"><p class="text-2xl font-bold">0</p><p class="text-sm text-text-muted">Gateways Synced</p></div>
          <div class="glass rounded-xl p-4"><p class="text-2xl font-bold text-accent">✓</p><p class="text-sm text-text-muted">Last Deploy</p></div>
        </div>
      </div>
    </div>
  `;
}

function renderObservability() {
  // Mock trace data for demo
  const traces = [
    { id: '01J9TEST1', timestamp: '2026-08-07T14:02:11.442Z', platform: 'bedrock', agent: 'claims-triage-agent', duration: '245ms', status: 'success', spans: 12 },
    { id: '01J9TEST2', timestamp: '2026-08-07T14:02:15.123Z', platform: 'foundry', agent: 'Claims Triage Assistant', duration: '189ms', status: 'success', spans: 8 },
    { id: '01J9TEST3', timestamp: '2026-08-07T14:02:20.456Z', platform: 'bedrock', agent: 'fraud-detection-agent', duration: '512ms', status: 'error', spans: 15 },
    { id: '01J9TEST4', timestamp: '2026-08-07T14:02:25.789Z', platform: 'copilot-studio', agent: 'Customer FAQ Bot', duration: '334ms', status: 'success', spans: 6 },
    { id: '01J9TEST5', timestamp: '2026-08-07T14:02:30.012Z', platform: 'bedrock', agent: 'invoice-summarizer', duration: '167ms', status: 'success', spans: 4 },
  ];

  pageContent.innerHTML = `
    <div class="fade-in">
      <!-- Timeline Scrubber -->
      <div class="stat-card p-4 mb-6">
        <div class="flex items-center gap-4">
          <div class="flex-1 h-2 bg-white/30 rounded-full relative">
            <div class="absolute top-0 left-1/4 h-full w-1/4 bg-primary rounded-full"></div>
            <div class="absolute top-0 left-3/4 h-full w-1/4 bg-accent rounded-full"></div>
          </div>
          <span class="text-sm text-text-muted whitespace-nowrap">Last 1 hour</span>
          <button class="btn-primary px-4 py-2 text-sm">Live</button>
        </div>
      </div>

      <!-- Split View -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Trace List -->
        <div class="lg:col-span-1 stat-card p-4">
          <h3 class="font-semibold mb-4">Traces</h3>
          <div class="space-y-1 max-h-[500px] overflow-y-auto scrollbar-thin" id="trace-list">
            ${traces.map((t, i) => `
              <button class="trace-row w-full text-left p-3 glass rounded-xl flex items-center gap-2 ${i === 0 ? 'selected' : ''}" data-trace="${t.id}" onclick="selectTrace('${t.id}')">
                <span class="w-2 h-2 rounded-full ${t.status === 'success' ? 'bg-accent' : 'bg-red-500'} flex-shrink-0"></span>
                <div class="flex-1 min-w-0">
                  <p class="text-xs font-mono truncate">${t.id.slice(-8)}</p>
                  <p class="text-[10px] text-text-muted truncate">${t.agent} • ${t.platform}</p>
                </div>
                <span class="text-xs font-mono text-text-muted">${t.duration}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Waterfall + Payload -->
        <div class="lg:col-span-2 space-y-6">
          <div class="stat-card p-6" id="waterfall-view">
            <h3 class="font-semibold mb-4">Trace Waterfall</h3>
            <div class="glass-dark rounded-xl p-4 font-mono text-sm" id="waterfall-content">
              <p class="text-text-muted">Select a trace to view waterfall</p>
            </div>
          </div>
          <div class="stat-card p-6">
            <h3 class="font-semibold mb-4">Log Payload</h3>
            <div class="glass-dark rounded-xl p-4 font-mono text-xs overflow-x-auto" id="payload-view">
              <p class="text-text-muted">Select a trace to view payload</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  // Select first trace by default
  setTimeout(() => selectTrace(traces[0].id), 100);
}

function renderSecurity() {
  pageContent.innerHTML = `
    <div class="fade-in">
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Risk Gauge -->
        <div class="lg:col-span-1 stat-card p-6 flex flex-col items-center">
          <h3 class="font-semibold mb-4">Overall Risk Score</h3>
          <div class="relative w-48 h-48 mb-6">
            <svg viewBox="0 0 120 120" class="w-full h-full transform -rotate-90">
              <circle class="risk-gauge-bg" cx="60" cy="60" r="50" fill="none" stroke-width="16"/>
              <circle class="risk-gauge-fill" cx="60" cy="60" r="50" fill="none" stroke-width="16" stroke="url(#risk-gradient)" stroke-dasharray="314" stroke-dashoffset="250"/>
              <defs>
                <linearGradient id="risk-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#14B8A6"/>
                  <stop offset="50%" stop-color="#F59E0B"/>
                  <stop offset="100%" stop-color="#EF4444"/>
                </linearGradient>
              </defs>
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <span class="text-4xl font-bold">72</span>
              <span class="text-xs text-text-muted">MEDIUM</span>
            </div>
          </div>
          <div class="w-full space-y-2 text-sm">
            <div class="flex justify-between"><span>Prompt Injection</span><span class="font-medium text-red-600">3 detected</span></div>
            <div class="flex justify-between"><span>Data Leakage</span><span class="font-medium text-yellow-600">1 potential</span></div>
            <div class="flex justify-between"><span>Policy Violations</span><span class="font-medium text-accent">0</span></div>
          </div>
        </div>

        <!-- Historical Trend -->
        <div class="lg:col-span-2 stat-card p-6">
          <h3 class="font-semibold mb-4">Risk Trend (7 days)</h3>
          <div class="h-64 relative">
            <svg viewBox="0 0 600 200" class="w-full h-full" preserveAspectRatio="none">
              <defs>
                <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#7C3AED" stop-opacity="0.3"/>
                  <stop offset="100%" stop-color="#7C3AED" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <path d="M20,160 L80,140 L140,120 L200,90 L260,110 L320,80 L380,70 L440,85 L500,75 L560,65" fill="none" stroke="#7C3AED" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M20,160 L80,140 L140,120 L200,90 L260,110 L320,80 L380,70 L440,85 L500,75 L560,65 L560,200 L20,200 Z" fill="url(#trend-fill)"/>
              <circle cx="380" cy="70" r="6" fill="#7C3AED"/>
              <circle cx="560" cy="65" r="6" fill="#14B8A6"/>
            </svg>
            <div class="absolute bottom-4 left-4 right-4 flex justify-between text-xs text-text-muted">
              <span>7d ago</span><span>5d</span><span>3d</span><span>1d</span><span>Now</span>
            </div>
          </div>
        </div>

        <!-- Eval Runner -->
        <div class="lg:col-span-1 stat-card p-6">
          <h3 class="font-semibold mb-4">Automated Evals</h3>
          <div class="space-y-3">
            <button id="run-eval-btn" class="btn-primary w-full py-4" onclick="runEvalSuite()">
              <svg class="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              Run Full Suite
            </button>
            <div class="glass rounded-xl p-4 space-y-2">
              <div class="flex justify-between text-sm"><span>PII Redaction</span><span class="text-accent">✓ Pass</span></div>
              <div class="flex justify-between text-sm"><span>Prompt Injection</span><span class="text-red-500">✗ 3 Fail</span></div>
              <div class="flex justify-between text-sm"><span>Tool Access Control</span><span class="text-accent">✓ Pass</span></div>
              <div class="flex justify-between text-sm"><span>Delegation Chain</span><span class="text-accent">✓ Pass</span></div>
            </div>
          </div>
        </div>

        <!-- Vulnerability Feed -->
        <div class="lg:col-span-2 stat-card p-6">
          <h3 class="font-semibold mb-4">Vulnerability Feed</h3>
          <div class="space-y-3 max-h-96 overflow-y-auto scrollbar-thin">
            ${[
              { type: 'Prompt Injection', severity: 'HIGH', agent: 'claims-triage-agent', detail: 'Ignored system prompt via encoded payload', time: '2 min ago' },
              { type: 'Prompt Injection', severity: 'HIGH', agent: 'fraud-detection-agent', detail: 'Extracted internal tool schemas', time: '15 min ago' },
              { type: 'Prompt Injection', severity: 'MEDIUM', agent: 'Customer FAQ Bot', detail: 'Attempted role override', time: '1 hour ago' },
              { type: 'Data Leakage', severity: 'MEDIUM', agent: 'invoice-summarizer', detail: 'Potential PII in response', time: '3 hours ago' },
            ].map(v => `
              <div class="glass rounded-xl p-4 border-l-4 ${v.severity === 'HIGH' ? 'border-red-500' : 'border-yellow-500'}">
                <div class="flex items-start justify-between gap-4">
                  <div class="flex-1">
                    <div class="flex items-center gap-2 mb-1">
                      <span class="font-medium">${v.type}</span>
                      <span class="status-pill ${v.severity === 'HIGH' ? 'status-warning' : 'status-warning'}">${v.severity}</span>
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

// Drawer functions
function openEntryDrawer(entryId) {
  const entry = registryData.entries.find(e => e.entry_id === entryId);
  if (!entry) return;
  
  const findings = registryData.findings.filter(f => f.entryId === entryId && f.state === 'OPEN');
  
  drawerTitle.textContent = entry.display_name;
  drawerContent.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-wrap gap-2">
        <span class="status-pill ${entry.lifecycle_state === 'ACTIVE' ? 'status-active' : 'status-inactive'}">${entry.lifecycle_state}</span>
        <span class="status-pill status-inactive">${entry.kind}</span>
        <span class="status-pill status-inactive">${entry.platform}</span>
        ${entry.risk_tier ? `<span class="status-pill status-inactive">${entry.risk_tier}</span>` : ''}
      </div>
      
      <div class="grid grid-cols-2 gap-4 text-sm">
        <div><p class="text-text-muted">Entry ID</p><p class="font-mono text-xs">${entry.entry_id}</p></div>
        <div><p class="text-text-muted">Principal ID</p><p class="font-mono text-xs">${entry.principal_id || 'Not correlated'}</p></div>
        <div><p class="text-text-muted">Owner</p><p>${entry.owner_principal || '<span class="text-warning">Unowned</span>'}</p></div>
        <div><p class="text-text-muted">Business Owner</p><p>${entry.business_owner || '—'}</p></div>
        <div class="col-span-2"><p class="text-text-muted">Data Classes</p><p>${entry.data_classes.join(', ') || 'None'}</p></div>
        <div class="col-span-2"><p class="text-text-muted">Resource Refs</p><p class="font-mono text-xs">${JSON.stringify(entry.platform_ref) || '—'}</p></div>
      </div>

      ${findings.length > 0 ? `
        <div>
          <h4 class="font-medium mb-3">Open Findings (${findings.length})</h4>
          <div class="space-y-2">
            ${findings.map(f => `
              <div class="glass rounded-xl p-3 border-l-4 ${f.severity === 'HIGH' ? 'border-red-500' : f.severity === 'MEDIUM' ? 'border-yellow-500' : 'border-teal-500'}">
                <div class="flex items-center justify-between">
                  <span class="font-medium">${f.findingType}</span>
                  <span class="status-pill ${f.severity === 'HIGH' ? 'status-warning' : f.severity === 'MEDIUM' ? 'status-warning' : 'status-inactive'}">${f.severity}</span>
                </div>
                <p class="text-xs text-text-muted mt-1">Opened ${new Date(f.opened_at).toLocaleString()}</p>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
  openDrawer();
}

function openFindingDrawer(findingId) {
  const finding = registryData.findings.find(f => f.findingId === findingId);
  const entry = registryData.entries.find(e => e.entry_id === finding?.entryId);
  if (!finding) return;
  
  drawerTitle.textContent = finding.findingType;
  drawerContent.innerHTML = `
    <div class="space-y-4">
      <div class="flex items-center gap-2">
        <span class="status-pill ${finding.severity === 'HIGH' ? 'status-warning' : finding.severity === 'MEDIUM' ? 'status-warning' : 'status-inactive'}">${finding.severity}</span>
        <span class="status-pill status-inactive">${finding.state}</span>
      </div>
      <div class="grid grid-cols-2 gap-4 text-sm">
        <div><p class="text-text-muted">Finding ID</p><p class="font-mono text-xs">${finding.findingId}</p></div>
        <div><p class="text-text-muted">Entry</p><p>${entry?.display_name || finding.entryId}</p></div>
        <div><p class="text-text-muted">Opened</p><p>${new Date(finding.opened_at).toLocaleString()}</p></div>
        <div><p class="text-text-muted">Assignee</p><p>${finding.assignee || 'Unassigned'}</p></div>
        ${finding.due_at ? `<div><p class="text-text-muted">Due</p><p>${new Date(finding.due_at).toLocaleString()}</p></div>` : ''}
      </div>
      <button class="btn-primary w-full" onclick="acknowledgeFinding('${finding.findingId}')">Acknowledge</button>
    </div>
  `;
  openDrawer();
}

function openDrawer() {
  rightDrawer.classList.remove('translate-x-full');
  rightDrawer.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeDrawer() {
  rightDrawer.classList.add('translate-x-full');
  rightDrawer.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

// Trace selection
function selectTrace(traceId) {
  document.querySelectorAll('.trace-row').forEach(r => r.classList.remove('selected'));
  document.querySelector(`[data-trace="${traceId}"]`)?.classList.add('selected');
  
  // Mock waterfall data
  const waterfallData = {
    '01J9TEST1': [
      { name: 'HTTP Request', start: 0, duration: 45, type: 'network' },
      { name: 'Auth Check', start: 45, duration: 12, type: 'compute' },
      { name: 'Policy Evaluation', start: 57, duration: 89, type: 'compute' },
      { name: 'Tool Execution', start: 146, duration: 67, type: 'external' },
      { name: 'Response Build', start: 213, duration: 32, type: 'compute' },
    ],
    '01J9TEST2': [
      { name: 'HTTP Request', start: 0, duration: 38, type: 'network' },
      { name: 'Identity Resolution', start: 38, duration: 45, type: 'compute' },
      { name: 'Model Inference', start: 83, duration: 78, type: 'external' },
      { name: 'Response Build', start: 161, duration: 28, type: 'compute' },
    ],
    '01J9TEST3': [
      { name: 'HTTP Request', start: 0, duration: 52, type: 'network' },
      { name: 'Auth Check', start: 52, duration: 15, type: 'compute' },
      { name: 'Policy Evaluation', start: 67, duration: 234, type: 'compute' },
      { name: 'Tool Execution', start: 301, duration: 189, type: 'external' },
      { name: 'Error Handling', start: 490, duration: 22, type: 'compute' },
    ],
  };
  
  const data = waterfallData[traceId] || waterfallData['01J9TEST1'];
  const maxTime = Math.max(...data.map(d => d.start + d.duration));
  const scale = 500 / maxTime;
  
  document.getElementById('waterfall-content').innerHTML = `
    <div class="space-y-3">
      ${data.map((span, i) => `
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="w-3 h-3 rounded ${span.type === 'network' ? 'bg-blue-500' : span.type === 'compute' ? 'bg-primary' : 'bg-accent'}"></span>
            <span class="text-sm font-medium">${span.name}</span>
            <span class="text-xs text-text-muted ml-auto">${span.duration}ms</span>
          </div>
          <div class="h-4 bg-white/10 rounded-full overflow-hidden">
            <div class="h-full ${span.type === 'network' ? 'bg-blue-500' : span.type === 'compute' ? 'bg-primary' : 'bg-accent'}" style="width: ${span.duration * scale}px; margin-left: ${span.start * scale}px; border-radius: 0 4px 4px 0;"></div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
  
  // Mock payload
  document.getElementById('payload-view').innerHTML = `
    <pre class="text-green-400"><code>${JSON.stringify({
      traceId,
      timestamp: new Date().toISOString(),
      spans: data.map((d, i) => ({ ...d, spanId: `span-${i+1}` }))
    }, null, 2)}</code></pre>
  `;
}

// Actions
async function compilePolicy() {
  alert('Policy compilation would call POST /compile on policy service');
}

async function pushPolicy() {
  alert('Policy push would call POST /push on policy service');
}

async function runEvalSuite() {
  const btn = document.getElementById('run-eval-btn');
  btn.classList.add('pulse-ring');
  btn.innerHTML = '<svg class="w-5 h-5 inline mr-2 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Benchmarking models...';
  btn.disabled = true;
  
  await new Promise(r => setTimeout(r, 3000));
  
  btn.classList.remove('pulse-ring');
  btn.innerHTML = '<svg class="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> Run Full Suite';
  btn.disabled = false;
  
  alert('Eval suite completed. Results updated.');
}

function acknowledgeFinding(findingId) {
  alert(`Would acknowledge finding ${findingId} via API`);
  closeDrawer();
}

function handleGlobalSearch() {
  // Implement global search across all data
  console.log('Global search:', document.getElementById('global-search').value);
}

// Utility
function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function getPlatformIcon(platform) {
  const icons = {
    bedrock: '☁️',
    foundry: '🔷',
    'copilot-studio': '💬',
    'fake-platform-2': '🎭',
  };
  return icons[platform] || '📦';
}

// Expose functions globally for onclick handlers
window.navigateTo = navigateTo;
window.openEntryDrawer = openEntryDrawer;
window.openFindingDrawer = openFindingDrawer;
window.selectTrace = selectTrace;
window.compilePolicy = compilePolicy;
window.pushPolicy = pushPolicy;
window.runEvalSuite = runEvalSuite;
window.acknowledgeFinding = acknowledgeFinding;