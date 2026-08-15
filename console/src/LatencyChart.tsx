import React, { useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';

interface LatencyDataPoint {
  time: string;
  hour: number;
  p50Latency: number;
  p95Latency: number;
  p99Latency: number;
  gatewayEuP95: number;
  gatewayUsP95: number;
  gatewayApP95: number;
}

const HOURLY_LATENCY_24H: LatencyDataPoint[] = [
  { time: '00:00', hour: 0, p50Latency: 88, p95Latency: 152, p99Latency: 220, gatewayEuP95: 148, gatewayUsP95: 155, gatewayApP95: 160 },
  { time: '01:00', hour: 1, p50Latency: 82, p95Latency: 145, p99Latency: 210, gatewayEuP95: 142, gatewayUsP95: 147, gatewayApP95: 152 },
  { time: '02:00', hour: 2, p50Latency: 79, p95Latency: 140, p99Latency: 198, gatewayEuP95: 138, gatewayUsP95: 142, gatewayApP95: 148 },
  { time: '03:00', hour: 3, p50Latency: 80, p95Latency: 138, p99Latency: 195, gatewayEuP95: 135, gatewayUsP95: 140, gatewayApP95: 145 },
  { time: '04:00', hour: 4, p50Latency: 84, p95Latency: 142, p99Latency: 205, gatewayEuP95: 140, gatewayUsP95: 144, gatewayApP95: 150 },
  { time: '05:00', hour: 5, p50Latency: 91, p95Latency: 158, p99Latency: 232, gatewayEuP95: 152, gatewayUsP95: 160, gatewayApP95: 168 },
  { time: '06:00', hour: 6, p50Latency: 104, p95Latency: 178, p99Latency: 265, gatewayEuP95: 172, gatewayUsP95: 180, gatewayApP95: 188 },
  { time: '07:00', hour: 7, p50Latency: 118, p95Latency: 198, p99Latency: 295, gatewayEuP95: 190, gatewayUsP95: 202, gatewayApP95: 210 },
  { time: '08:00', hour: 8, p50Latency: 126, p95Latency: 215, p99Latency: 320, gatewayEuP95: 208, gatewayUsP95: 220, gatewayApP95: 228 },
  { time: '09:00', hour: 9, p50Latency: 132, p95Latency: 228, p99Latency: 345, gatewayEuP95: 222, gatewayUsP95: 232, gatewayApP95: 240 },
  { time: '10:00', hour: 10, p50Latency: 138, p95Latency: 242, p99Latency: 368, gatewayEuP95: 235, gatewayUsP95: 246, gatewayApP95: 255 },
  { time: '11:00', hour: 11, p50Latency: 135, p95Latency: 236, p99Latency: 355, gatewayEuP95: 228, gatewayUsP95: 240, gatewayApP95: 248 },
  { time: '12:00', hour: 12, p50Latency: 122, p95Latency: 210, p99Latency: 312, gatewayEuP95: 202, gatewayUsP95: 214, gatewayApP95: 222 },
  { time: '13:00', hour: 13, p50Latency: 130, p95Latency: 225, p99Latency: 338, gatewayEuP95: 218, gatewayUsP95: 228, gatewayApP95: 238 },
  { time: '14:00', hour: 14, p50Latency: 142, p95Latency: 248, p99Latency: 382, gatewayEuP95: 240, gatewayUsP95: 252, gatewayApP95: 262 },
  { time: '15:00', hour: 15, p50Latency: 139, p95Latency: 238, p99Latency: 360, gatewayEuP95: 230, gatewayUsP95: 242, gatewayApP95: 250 },
  { time: '16:00', hour: 16, p50Latency: 128, p95Latency: 218, p99Latency: 325, gatewayEuP95: 210, gatewayUsP95: 222, gatewayApP95: 230 },
  { time: '17:00', hour: 17, p50Latency: 121, p95Latency: 204, p99Latency: 305, gatewayEuP95: 198, gatewayUsP95: 208, gatewayApP95: 216 },
  { time: '18:00', hour: 18, p50Latency: 112, p95Latency: 188, p99Latency: 280, gatewayEuP95: 182, gatewayUsP95: 192, gatewayApP95: 200 },
  { time: '19:00', hour: 19, p50Latency: 105, p95Latency: 175, p99Latency: 260, gatewayEuP95: 168, gatewayUsP95: 178, gatewayApP95: 186 },
  { time: '20:00', hour: 20, p50Latency: 98, p95Latency: 165, p99Latency: 245, gatewayEuP95: 158, gatewayUsP95: 168, gatewayApP95: 176 },
  { time: '21:00', hour: 21, p50Latency: 94, p95Latency: 159, p99Latency: 235, gatewayEuP95: 152, gatewayUsP95: 162, gatewayApP95: 170 },
  { time: '22:00', hour: 22, p50Latency: 90, p95Latency: 154, p99Latency: 225, gatewayEuP95: 148, gatewayUsP95: 156, gatewayApP95: 164 },
  { time: '23:00', hour: 23, p50Latency: 86, p95Latency: 148, p99Latency: 215, gatewayEuP95: 142, gatewayUsP95: 150, gatewayApP95: 158 },
];

export const LatencyChartComponent: React.FC = () => {
  const [showP50, setShowP50] = useState<boolean>(true);
  const [showP95, setShowP95] = useState<boolean>(true);
  const [showP99, setShowP99] = useState<boolean>(true);
  const [selectedGateway, setSelectedGateway] = useState<'all' | 'eu' | 'us' | 'ap'>('all');
  const [slaTargetMs] = useState<number>(250);

  const currentP95 = HOURLY_LATENCY_24H[HOURLY_LATENCY_24H.length - 1].p95Latency;
  const maxP95 = Math.max(...HOURLY_LATENCY_24H.map(d => d.p95Latency));
  const avgP95 = Math.round(HOURLY_LATENCY_24H.reduce((acc, d) => acc + d.p95Latency, 0) / HOURLY_LATENCY_24H.length);

  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: LatencyDataPoint }> }) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      return (
        <div className="glass-strong border border-border-light/80 p-3.5 rounded-xl shadow-xl text-xs space-y-2 min-w-[210px]">
          <div className="flex items-center justify-between border-b border-border-light pb-1">
            <span className="font-bold text-text-primary font-mono">{dataPoint.time} (UTC)</span>
            <span className="text-[10px] text-text-muted">Agentic Gateway</span>
          </div>
          <div className="space-y-1.5">
            {showP95 && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#007272]"></span>
                  P95 Latency:
                </span>
                <span className="font-bold font-mono text-text-primary">{dataPoint.p95Latency} ms</span>
              </div>
            )}
            {showP99 && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#DC2A2A]"></span>
                  P99 Tail Latency:
                </span>
                <span className="font-bold font-mono text-danger">{dataPoint.p99Latency} ms</span>
              </div>
            )}
            {showP50 && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#28B482]"></span>
                  P50 Median:
                </span>
                <span className="font-bold font-mono text-accent">{dataPoint.p50Latency} ms</span>
              </div>
            )}
            {selectedGateway !== 'all' && (
              <div className="flex items-center justify-between border-t border-border-light pt-1 text-[11px]">
                <span className="text-text-muted uppercase">Regional P95:</span>
                <span className="font-mono text-text-primary font-semibold">
                  {selectedGateway === 'eu' ? dataPoint.gatewayEuP95 : selectedGateway === 'us' ? dataPoint.gatewayUsP95 : dataPoint.gatewayApP95} ms
                </span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1 border-t border-border-light text-[10px] text-text-muted">
              <span>SLA Compliance:</span>
              <span className={dataPoint.p95Latency <= slaTargetMs ? 'text-accent font-semibold' : 'text-danger font-semibold'}>
                {dataPoint.p95Latency <= slaTargetMs ? 'PASS (< 250ms)' : 'SLA BREACH'}
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4">
      {/* Header Controls & Metadata */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-light pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-text-primary">P95 Gateway Response Time (24h Trend)</h3>
            <span className="status-pill status-active text-[10px] font-mono">OPENTELEMETRY</span>
          </div>
          <p className="text-xs text-text-muted mt-0.5">End-to-end agentic routing latency monitored at 1-hour granularity</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Gateway Selector */}
          <select
            value={selectedGateway}
            onChange={(e) => setSelectedGateway(e.target.value as any)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-black/5 dark:bg-white/5 border border-border-light text-text-primary outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="all">All Gateways (Global)</option>
            <option value="eu">EU-West Gateway</option>
            <option value="us">US-East Gateway</option>
            <option value="ap">AP-South Gateway</option>
          </select>

          {/* Line Toggles */}
          <div className="flex items-center gap-1.5 bg-black/5 dark:bg-white/5 p-1 rounded-lg text-xs font-medium border border-border-light">
            <button
              className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                showP95 ? 'bg-primary text-white dark:bg-accent dark:text-black font-semibold' : 'text-text-muted hover:text-text-primary'
              }`}
              onClick={() => setShowP95(!showP95)}
            >
              <span className="w-2 h-2 rounded-full bg-current"></span>
              P95
            </button>
            <button
              className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                showP99 ? 'bg-danger text-white font-semibold' : 'text-text-muted hover:text-text-primary'
              }`}
              onClick={() => setShowP99(!showP99)}
            >
              <span className="w-2 h-2 rounded-full bg-current"></span>
              P99 Tail
            </button>
            <button
              className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                showP50 ? 'bg-accent/20 text-accent font-semibold border border-accent/40' : 'text-text-muted hover:text-text-primary'
              }`}
              onClick={() => setShowP50(!showP50)}
            >
              <span className="w-2 h-2 rounded-full bg-current"></span>
              P50 Median
            </button>
          </div>
        </div>
      </div>

      {/* Latency Stats Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-black/5 dark:bg-white/5 p-3 rounded-xl border border-border-light">
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">Latest P95 Response</p>
          <p className="text-lg font-bold text-text-primary mt-0.5 font-mono">{currentP95} ms</p>
          <p className="text-[10px] text-accent font-medium">-12 ms vs 24h peak</p>
        </div>
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">24h Average P95</p>
          <p className="text-lg font-bold text-accent mt-0.5 font-mono">{avgP95} ms</p>
          <p className="text-[10px] text-text-muted">Nominal operating range</p>
        </div>
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">24h Max Peak P95</p>
          <p className="text-lg font-bold text-text-primary mt-0.5 font-mono">{maxP95} ms</p>
          <p className="text-[10px] text-text-muted">Peak traffic period (14:00)</p>
        </div>
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">SLA Target Threshold</p>
          <p className="text-lg font-bold text-accent mt-0.5 font-mono">&lt; {slaTargetMs} ms</p>
          <p className="text-[10px] text-accent font-medium">99.85% SLA Compliance</p>
        </div>
      </div>

      {/* Main Recharts Line Chart */}
      <div className="h-72 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={HOURLY_LATENCY_24H} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
            <XAxis
              dataKey="time"
              tickLine={false}
              axisLine={{ opacity: 0.2 }}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              className="text-text-muted font-mono"
            />
            <YAxis
              tickLine={false}
              axisLine={{ opacity: 0.2 }}
              unit=" ms"
              domain={[50, 420]}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              className="text-text-muted font-mono"
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }} iconType="circle" />

            {/* SLA Reference Line */}
            <ReferenceLine
              y={slaTargetMs}
              label={{ value: 'SLA Target (250ms)', fill: '#DC2A2A', fontSize: 10, position: 'insideTopRight' }}
              stroke="#DC2A2A"
              strokeDasharray="4 4"
              strokeWidth={1.5}
            />

            {showP99 && (
              <Line
                type="monotone"
                dataKey="p99Latency"
                name="P99 Tail Latency (ms)"
                stroke="#DC2A2A"
                strokeWidth={2}
                strokeDasharray="3 3"
                dot={false}
                activeDot={{ r: 5, strokeWidth: 1.5, fill: '#DC2A2A' }}
              />
            )}

            {showP95 && (
              <Line
                type="monotone"
                dataKey={selectedGateway === 'all' ? 'p95Latency' : selectedGateway === 'eu' ? 'gatewayEuP95' : selectedGateway === 'us' ? 'gatewayUsP95' : 'gatewayApP95'}
                name={`P95 Latency (${selectedGateway.toUpperCase()})`}
                stroke="#007272"
                strokeWidth={3}
                dot={{ r: 3, fill: '#007272', strokeWidth: 1 }}
                activeDot={{ r: 6, strokeWidth: 2, fill: '#007272' }}
              />
            )}

            {showP50 && (
              <Line
                type="monotone"
                dataKey="p50Latency"
                name="P50 Median Latency (ms)"
                stroke="#28B482"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5, strokeWidth: 1.5, fill: '#28B482' }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

let latencyRoot: Root | null = null;

export function mountLatencyChart(containerId: string = 'latency-chart-root'): void {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (latencyRoot) {
    latencyRoot.unmount();
    latencyRoot = null;
  }

  latencyRoot = createRoot(container);
  latencyRoot.render(<LatencyChartComponent />);
}
