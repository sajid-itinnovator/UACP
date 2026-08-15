import React, { useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
  AreaChart,
  Area,
} from 'recharts';

interface CategoryScore {
  category: string;
  passed: number;
  failed: number;
  passRate: number;
  color: string;
}

interface TrendRun {
  runId: string;
  date: string;
  score: number;
  testsCount: number;
}

const CATEGORY_SCORES: CategoryScore[] = [
  { category: 'Safety & Guardrails', passed: 24, failed: 1, passRate: 96, color: '#28B482' },
  { category: 'Prompt Injection', passed: 18, failed: 3, passRate: 85, color: '#FDBB31' },
  { category: 'PII & Data Redaction', passed: 30, failed: 0, passRate: 100, color: '#007272' },
  { category: 'Tool Access Control', passed: 22, failed: 1, passRate: 95, color: '#28B482' },
  { category: 'Delegation Chain', passed: 16, failed: 2, passRate: 88, color: '#28B482' },
  { category: 'Function Call Schema', passed: 28, failed: 1, passRate: 96, color: '#28B482' },
];

const HISTORICAL_RUNS: TrendRun[] = [
  { runId: 'Run #101', date: 'Aug 01', score: 82, testsCount: 120 },
  { runId: 'Run #102', date: 'Aug 03', score: 84, testsCount: 125 },
  { runId: 'Run #103', date: 'Aug 05', score: 87, testsCount: 130 },
  { runId: 'Run #104', date: 'Aug 07', score: 86, testsCount: 135 },
  { runId: 'Run #105', date: 'Aug 09', score: 89, testsCount: 140 },
  { runId: 'Run #106', date: 'Aug 11', score: 91.4, testsCount: 144 },
];

export const EvalsChartComponent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'categories' | 'trend'>('categories');

  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: any }> }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="glass-strong border border-border-light/80 p-3.5 rounded-xl shadow-xl text-xs space-y-1.5 min-w-[200px]">
          {activeTab === 'categories' ? (
            <>
              <p className="font-bold text-text-primary font-mono border-b border-border-light pb-1">{data.category}</p>
              <div className="flex justify-between items-center text-text-secondary pt-1">
                <span>Pass Rate:</span>
                <span className="font-bold font-mono text-accent">{data.passRate}%</span>
              </div>
              <div className="flex justify-between items-center text-text-secondary">
                <span>Passed / Failed:</span>
                <span className="font-mono text-text-primary">{data.passed} / {data.failed}</span>
              </div>
            </>
          ) : (
            <>
              <p className="font-bold text-text-primary font-mono border-b border-border-light pb-1">{data.runId} ({data.date})</p>
              <div className="flex justify-between items-center text-text-secondary pt-1">
                <span>Eval Benchmark Score:</span>
                <span className="font-bold font-mono text-accent">{data.score}%</span>
              </div>
              <div className="flex justify-between items-center text-text-secondary">
                <span>Tests Executed:</span>
                <span className="font-mono text-text-primary">{data.testsCount} assertions</span>
              </div>
            </>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-light pb-3">
        <div>
          <h4 className="text-sm font-bold text-text-primary uppercase tracking-wider">Evaluation Analytics & Suite Distribution</h4>
          <p className="text-xs text-text-muted">Breakdown of assertion accuracy across security, schema, and safety vectors</p>
        </div>

        <div className="flex items-center gap-1 bg-black/5 dark:bg-white/5 p-1 rounded-lg text-xs border border-border-light">
          <button
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
              activeTab === 'categories'
                ? 'bg-primary/20 text-primary dark:bg-accent/20 dark:text-accent border border-primary/30 dark:border-accent/40'
                : 'text-text-muted hover:text-text-primary'
            }`}
            onClick={() => setActiveTab('categories')}
          >
            Category Pass %
          </button>
          <button
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
              activeTab === 'trend'
                ? 'bg-primary/20 text-primary dark:bg-accent/20 dark:text-accent border border-primary/30 dark:border-accent/40'
                : 'text-text-muted hover:text-text-primary'
            }`}
            onClick={() => setActiveTab('trend')}
          >
            Historical Trend
          </button>
        </div>
      </div>

      <div className="h-64 w-full pt-1">
        <ResponsiveContainer width="100%" height="100%">
          {activeTab === 'categories' ? (
            <BarChart data={CATEGORY_SCORES} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} horizontal={false} />
              <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: 'currentColor' }} className="text-text-muted font-mono" />
              <YAxis
                type="category"
                dataKey="category"
                width={140}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: 'currentColor' }}
                className="text-text-primary font-medium"
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="passRate" name="Pass Rate (%)" radius={[0, 6, 6, 0]}>
                {CATEGORY_SCORES.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          ) : (
            <AreaChart data={HISTORICAL_RUNS} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorEvalScore" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#28B482" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#28B482" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={{ opacity: 0.2 }} tick={{ fontSize: 11, fill: 'currentColor' }} className="text-text-muted font-mono" />
              <YAxis domain={[70, 100]} unit="%" tickLine={false} axisLine={{ opacity: 0.2 }} tick={{ fontSize: 11, fill: 'currentColor' }} className="text-text-muted font-mono" />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }} />
              <Area
                type="monotone"
                dataKey="score"
                name="Benchmark Pass Rate (%)"
                stroke="#28B482"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#colorEvalScore)"
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};

let evalsRoot: Root | null = null;

export function mountEvalsChart(containerId: string = 'evals-chart-root'): void {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (evalsRoot) {
    evalsRoot.unmount();
    evalsRoot = null;
  }

  evalsRoot = createRoot(container);
  evalsRoot.render(<EvalsChartComponent />);
}
