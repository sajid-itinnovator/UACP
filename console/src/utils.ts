// Utility functions for UACP Console

export function debounce<T extends (...args: Parameters<T>) => ReturnType<T>>(
  fn: T,
  ms: number
): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  
  const includeYear = date.getFullYear() !== now.getFullYear();
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: includeYear ? 'numeric' : undefined });
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}

export function formatNumber(num: number): string {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toString();
}

export function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 1) + '…';
}

export function getPlatformIcon(platform: string): { emoji: string; class: string } {
  const icons: Record<string, { emoji: string; class: string }> = {
    bedrock: { emoji: '☁️', class: 'platform-bedrock' },
    foundry: { emoji: '🔷', class: 'platform-foundry' },
    'copilot-studio': { emoji: '💬', class: 'platform-copilot-studio' },
    kong: { emoji: '🌐', class: 'platform-kong' },
    mcp: { emoji: '🔌', class: 'platform-mcp' },
    'fake-platform-2': { emoji: '🎭', class: 'platform-foundry' },
  };
  return icons[platform] || { emoji: '📦', class: 'platform-foundry' };
}

export function getSeverityClass(severity: string): string {
  const classes: Record<string, string> = {
    HIGH: 'severity-high',
    MEDIUM: 'severity-medium',
    LOW: 'severity-low',
    INFO: 'severity-info',
    CRITICAL: 'severity-high',
  };
  return classes[severity] || 'severity-info';
}

export function getStatusPillClass(state: string): string {
  const classes: Record<string, string> = {
    ACTIVE: 'status-active',
    APPROVED: 'status-active',
    PROPOSED: 'status-pending',
    DEPRECATED: 'status-warning',
    RETIRED: 'status-inactive',
    PENDING_REVIEW: 'status-pending',
    OPEN: 'status-warning',
    ACKNOWLEDGED: 'status-info',
    RESOLVED: 'status-active',
    FALSE_POSITIVE: 'status-inactive',
    PUSHED: 'status-active',
    FAILED: 'status-danger',
    ROLLED_BACK: 'status-warning',
    VERIFIED: 'status-active',
    DRIFT_DETECTED: 'status-warning',
    UNKNOWN: 'status-inactive',
  };
  return classes[state] || 'status-inactive';
}

export function getStatusPillLabel(state: string): string {
  const labels: Record<string, string> = {
    PENDING_REVIEW: 'Pending Review',
    FALSE_POSITIVE: 'False Positive',
    DRIFT_DETECTED: 'Drift Detected',
    ROLLED_BACK: 'Rolled Back',
  };
  return labels[state] || state.charAt(0) + state.slice(1).toLowerCase().replace(/_/g, ' ');
}

export function classNames(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function parseJSONSafe<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

export function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
  }
  // Fallback
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const success = document.execCommand('copy');
  document.body.removeChild(textarea);
  return Promise.resolve(success);
}

export function downloadJSON(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function formatJSONForDisplay(obj: unknown): string {
  return JSON.stringify(obj, null, 2);
}

export function highlightJSON(json: string): string {
  return json
    .replace(/(".*?")\s*:/g, '<span class="property">$1</span>:')
    .replace(/: (".*?")/g, ': <span class="string">$1</span>')
    .replace(/: (\d+)/g, ': <span class="number">$1</span>')
    .replace(/: (true|false|null)/g, ': <span class="keyword">$1</span>')
    .replace(/(\/\/.*$)/gm, '<span class="comment">$1</span>');
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function getColorForPlatform(platform: string): string {
  const colors: Record<string, string> = {
    bedrock: '#FF9900',
    foundry: '#0078D4',
    'copilot-studio': '#6264A7',
    kong: '#00B8A9',
    mcp: '#007272',
  };
  return colors[platform] || '#737373';
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function retry<T>(
  fn: () => Promise<T>,
  retries = 3,
  delay = 1000
): Promise<T> {
  return fn().catch(err => {
    if (retries <= 0) throw err;
    return sleep(delay).then(() => retry(fn, retries - 1, delay * 2));
  });
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function getContrastColor(hexColor: string): string {
  // Remove # if present
  const color = hexColor.replace('#', '');
  
  // Parse RGB
  const r = parseInt(color.slice(0, 2), 16);
  const g = parseInt(color.slice(2, 4), 16);
  const b = parseInt(color.slice(4, 6), 16);
  
  // Calculate luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  
  return luminance > 0.5 ? '#333333' : '#FFFFFF';
}