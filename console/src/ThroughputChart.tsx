import React, { useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

interface ThroughputDataPoint {
  date: string;
  fullDate: string;
  agenticRequests: number;
  activeConnections: number;
  blockedRequests: number;
  avgLatencyMs: number;
}

const FULL_DATA_30_DAYS: ThroughputDataPoint[] = [
  { date: 'Jul 14', fullDate: '2026-07-14', agenticRequests: 68400, activeConnections: 640, blockedRequests: 110, avgLatencyMs: 165 },
  { date: 'Jul 15', fullDate: '2026-07-15', agenticRequests: 72100, activeConnections: 680, blockedRequests: 125, avgLatencyMs: 158 },
  { date: 'Jul 16', fullDate: '2026-07-16', agenticRequests: 79500, activeConnections: 740, blockedRequests: 140, avgLatencyMs: 162 },
  { date: 'Jul 17', fullDate: '2026-07-17', agenticRequests: 84200, activeConnections: 810, blockedRequests: 155, avgLatencyMs: 170 },
  { date: 'Jul 18', fullDate: '2026-07-18', agenticRequests: 62000, activeConnections: 590, blockedRequests: 95, avgLatencyMs: 145 },
  { date: 'Jul 19', fullDate: '2026-07-19', agenticRequests: 58900, activeConnections: 530, blockedRequests: 88, avgLatencyMs: 142 },
  { date: 'Jul 20', fullDate: '2026-07-20', agenticRequests: 89100, activeConnections: 870, blockedRequests: 180, avgLatencyMs: 175 },
  { date: 'Jul 21', fullDate: '2026-07-21', agenticRequests: 94500, activeConnections: 920, blockedRequests: 210, avgLatencyMs: 168 },
  { date: 'Jul 22', fullDate: '2026-07-22', agenticRequests: 98200, activeConnections: 960, blockedRequests: 195, avgLatencyMs: 160 },
  { date: 'Jul 23', fullDate: '2026-07-23', agenticRequests: 104800, activeConnections: 1020, blockedRequests: 230, avgLatencyMs: 182 },
  { date: 'Jul 24', fullDate: '2026-07-24', agenticRequests: 109200, activeConnections: 1080, blockedRequests: 245, avgLatencyMs: 178 },
  { date: 'Jul 25', fullDate: '2026-07-25', agenticRequests: 74100, activeConnections: 690, blockedRequests: 130, avgLatencyMs: 150 },
  { date: 'Jul 26', fullDate: '2026-07-26', agenticRequests: 71000, activeConnections: 660, blockedRequests: 120, avgLatencyMs: 148 },
  { date: 'Jul 27', fullDate: '2026-07-27', agenticRequests: 112400, activeConnections: 1110, blockedRequests: 260, avgLatencyMs: 172 },
  { date: 'Jul 28', fullDate: '2026-07-28', agenticRequests: 118900, activeConnections: 1170, blockedRequests: 285, avgLatencyMs: 169 },
  { date: 'Jul 29', fullDate: '2026-07-29', agenticRequests: 122500, activeConnections: 1210, blockedRequests: 290, avgLatencyMs: 164 },
  { date: 'Jul 30', fullDate: '2026-07-30', agenticRequests: 128100, activeConnections: 1250, blockedRequests: 310, avgLatencyMs: 171 },
  { date: 'Jul 31', fullDate: '2026-07-31', agenticRequests: 131400, activeConnections: 1290, blockedRequests: 325, avgLatencyMs: 167 },
  { date: 'Aug 01', fullDate: '2026-08-01', agenticRequests: 135800, activeConnections: 1320, blockedRequests: 340, avgLatencyMs: 173 },
  { date: 'Aug 02', fullDate: '2026-08-02', agenticRequests: 89400, activeConnections: 840, blockedRequests: 160, avgLatencyMs: 152 },
  { date: 'Aug 03', fullDate: '2026-08-03', agenticRequests: 86200, activeConnections: 810, blockedRequests: 145, avgLatencyMs: 149 },
  { date: 'Aug 04', fullDate: '2026-08-04', agenticRequests: 138900, activeConnections: 1360, blockedRequests: 350, avgLatencyMs: 176 },
  { date: 'Aug 05', fullDate: '2026-08-05', agenticRequests: 141200, activeConnections: 1390, blockedRequests: 365, avgLatencyMs: 174 },
  { date: 'Aug 06', fullDate: '2026-08-06', agenticRequests: 144500, activeConnections: 1410, blockedRequests: 380, avgLatencyMs: 180 },
  { date: 'Aug 07', fullDate: '2026-08-07', agenticRequests: 148200, activeConnections: 1450, blockedRequests: 395, avgLatencyMs: 185 },
  { date: 'Aug 08', fullDate: '2026-08-08', agenticRequests: 98400, activeConnections: 910, blockedRequests: 190, avgLatencyMs: 155 },
  { date: 'Aug 09', fullDate: '2026-08-09', agenticRequests: 94100, activeConnections: 870, blockedRequests: 175, avgLatencyMs: 151 },
  { date: 'Aug 10', fullDate: '2026-08-10', agenticRequests: 152800, activeConnections: 1490, blockedRequests: 410, avgLatencyMs: 182 },
  { date: 'Aug 11', fullDate: '2026-08-11', agenticRequests: 156400, activeConnections: 1530, blockedRequests: 425, avgLatencyMs: 188 },
  { date: 'Aug 12', fullDate: '2026-08-12', agenticRequests: 161200, activeConnections: 1580, blockedRequests: 440, avgLatencyMs: 184 },
];

export const ThroughputChartComponent: React.FC = () => {
  const [timeRange, setTimeRange] = useState<'7d' | '14d' | '30d'>('14d');
  const [showRequests, setShowRequests] = useState<boolean>(true);
  const [showConnections, setShowConnections] = useState<boolean>(true);
  const [showBlocked, setShowBlocked] = useState<boolean>(false);

  const daysCount = timeRange === '7d' ? 7 : timeRange === '14d' ? 14 : 30;
  const filteredData = FULL_DATA_30_DAYS.slice(-daysCount);

  const totalRequests = filteredData.reduce((acc, d) => acc + d.agenticRequests, 0);
  const avgConnections = Math.round(filteredData.reduce((acc, d) => acc + d.activeConnections, 0) / filteredData.length);
  const peakRequests = Math.max(...filteredData.map((d) => d.agenticRequests));
  const totalBlocked = filteredData.reduce((acc, d) => acc + d.blockedRequests, 0);

  const formatK = (val: number) => {
    if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
    return val.toString();
  };

  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: ThroughputDataPoint }> }) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload as ThroughputDataPoint;
      return (
        <div className="glass-strong border border-border-light/80 p-3.5 rounded-xl shadow-xl text-xs space-y-2 min-w-[200px]">
          <p className="font-bold text-text-primary font-mono border-b border-border-light pb-1">{dataPoint.fullDate}</p>
          <div className="space-y-1.5">
            {showRequests && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#007272]"></span>
                  Agentic Requests:
                </span>
                <span className="font-bold font-mono text-text-primary">{dataPoint.agenticRequests.toLocaleString()}</span>
              </div>
            )}
            {showConnections && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#28B482]"></span>
                  Active Connections:
                </span>
                <span className="font-bold font-mono text-accent">{dataPoint.activeConnections.toLocaleString()}</span>
              </div>
            )}
            {showBlocked && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#DC2A2A]"></span>
                  Blocked / High Risk:
                </span>
                <span className="font-bold font-mono text-danger">{dataPoint.blockedRequests.toLocaleString()}</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1 border-t border-border-light text-[11px] text-text-muted">
              <span>Avg Latency:</span>
              <span className="font-mono text-text-primary">{dataPoint.avgLatencyMs} ms</span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4">
      {/* Header Controls & High-Level Metrics */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-light pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-text-primary">Daily Agentic Throughput & Connections</h3>
            <span className="status-pill status-active text-[10px] font-mono">LIVE TELEMETRY</span>
          </div>
          <p className="text-xs text-text-muted mt-0.5">Real-time OpenTelemetry ingestion across all registered gateways</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Metric Filter Toggles */}
          <div className="flex items-center gap-1.5 bg-black/5 dark:bg-white/5 p-1 rounded-lg text-xs font-medium border border-border-light">
            <button
              className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                showRequests ? 'bg-primary text-white dark:bg-accent dark:text-black font-semibold' : 'text-text-muted hover:text-text-primary'
              }`}
              onClick={() => setShowRequests(!showRequests)}
            >
              <span className="w-2 h-2 rounded-full bg-current"></span>
              Requests
            </button>
            <button
              className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                showConnections ? 'bg-primary text-white dark:bg-accent dark:text-black font-semibold' : 'text-text-muted hover:text-text-primary'
              }`}
              onClick={() => setShowConnections(!showConnections)}
            >
              <span className="w-2 h-2 rounded-full bg-current"></span>
              Active Conns
            </button>
            <button
              className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                showBlocked ? 'bg-danger text-white font-semibold' : 'text-text-muted hover:text-text-primary'
              }`}
              onClick={() => setShowBlocked(!showBlocked)}
            >
              <span className="w-2 h-2 rounded-full bg-current"></span>
              Blocked
            </button>
          </div>

          {/* Time Window Selector */}
          <div className="flex items-center gap-1 bg-black/5 dark:bg-white/5 p-1 rounded-lg text-xs border border-border-light">
            {(['7d', '14d', '30d'] as const).map((range) => (
              <button
                key={range}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  timeRange === range
                    ? 'bg-primary/20 text-primary dark:bg-accent/20 dark:text-accent border border-primary/30 dark:border-accent/40'
                    : 'text-text-muted hover:text-text-primary'
                }`}
                onClick={() => setTimeRange(range)}
              >
                {range.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Summary Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-black/5 dark:bg-white/5 p-3 rounded-xl border border-border-light">
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">Total Requests ({timeRange})</p>
          <p className="text-lg font-bold text-text-primary mt-0.5 font-mono">{totalRequests.toLocaleString()}</p>
          <p className="text-[10px] text-accent font-medium">+14.2% vs previous period</p>
        </div>
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">Avg Active Connections</p>
          <p className="text-lg font-bold text-accent mt-0.5 font-mono">{avgConnections.toLocaleString()} / sec</p>
          <p className="text-[10px] text-text-muted">Concurrent streams</p>
        </div>
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">Peak Daily Volume</p>
          <p className="text-lg font-bold text-text-primary mt-0.5 font-mono">{peakRequests.toLocaleString()}</p>
          <p className="text-[10px] text-text-muted">Max single-day throughput</p>
        </div>
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">Blocked Policy Violations</p>
          <p className="text-lg font-bold text-danger mt-0.5 font-mono">{totalBlocked.toLocaleString()}</p>
          <p className="text-[10px] text-danger font-medium">Auto-enforced at gateway</p>
        </div>
      </div>

      {/* Main Recharts Chart Area */}
      <div className="h-72 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={filteredData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="colorRequests" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#007272" stopOpacity={0.45} />
                <stop offset="95%" stopColor="#007272" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorConnections" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#28B482" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#28B482" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorBlocked" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#DC2A2A" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#DC2A2A" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={{ opacity: 0.2 }}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              className="text-text-muted font-mono"
            />
            <YAxis
              yAxisId="left"
              tickLine={false}
              axisLine={{ opacity: 0.2 }}
              tickFormatter={formatK}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              className="text-text-muted font-mono"
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tickLine={false}
              axisLine={{ opacity: 0.2 }}
              tickFormatter={formatK}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              className="text-text-muted font-mono"
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend
              wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }}
              iconType="circle"
            />
            
            {showRequests && (
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="agenticRequests"
                name="Agentic Requests (Total)"
                stroke="#007272"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#colorRequests)"
              />
            )}
            
            {showConnections && (
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="activeConnections"
                name="Active Connections (Concurrent)"
                stroke="#28B482"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#28B482', strokeWidth: 1 }}
                activeDot={{ r: 6, strokeWidth: 2, fill: '#28B482' }}
              />
            )}

            {showBlocked && (
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="blockedRequests"
                name="Blocked Policy Violations"
                stroke="#DC2A2A"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorBlocked)"
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

let currentRoot: Root | null = null;

export function mountThroughputChart(containerId: string = 'throughput-chart-root'): void {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (currentRoot) {
    currentRoot.unmount();
    currentRoot = null;
  }

  currentRoot = createRoot(container);
  currentRoot.render(<ThroughputChartComponent />);
}
