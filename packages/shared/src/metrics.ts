// Real per-process resource metrics — no GPU here (Ollama runs outside any
// container we control, so GPU utilization isn't observable from Node), but
// CPU/memory/event-loop-lag are genuine process.* readings, not simulated.
export interface ProcessMetrics {
  uptimeSec: number;
  cpuUserMs: number;
  cpuSystemMs: number;
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  eventLoopLagMs: number;
}

function toMb(bytes: number): number {
  return Math.round((bytes / 1024 / 1024) * 10) / 10;
}

/** Event-loop lag: how late a timer scheduled for `after` ms actually fires. */
function measureEventLoopLag(afterMs = 20): Promise<number> {
  return new Promise((resolve) => {
    const start = performance.now();
    setTimeout(() => resolve(Math.max(0, performance.now() - start - afterMs)), afterMs);
  });
}

export async function getProcessMetrics(): Promise<ProcessMetrics> {
  const cpu = process.cpuUsage();
  const mem = process.memoryUsage();
  const eventLoopLagMs = await measureEventLoopLag();
  return {
    uptimeSec: Math.round(process.uptime()),
    cpuUserMs: Math.round(cpu.user / 1000),
    cpuSystemMs: Math.round(cpu.system / 1000),
    rssMb: toMb(mem.rss),
    heapUsedMb: toMb(mem.heapUsed),
    heapTotalMb: toMb(mem.heapTotal),
    eventLoopLagMs: Math.round(eventLoopLagMs * 10) / 10,
  };
}

// ============================================
// Trace spans
// ============================================

export interface TraceSpanInput {
  spanId: string;
  traceId: string;
  parentSpanId?: string | null;
  name: string;
  platform: string;
  entryId?: string | null;
  status: "success" | "error";
  startTime: string;
  durationMs: number;
  attributes?: Record<string, unknown>;
}

/**
 * Times `fn`, POSTs the resulting span to the telemetry service, and
 * returns fn's result (or rethrows its error, after recording status
 * "error"). Emission failures are swallowed — a telemetry outage must never
 * break the request path it's trying to observe.
 */
export async function withSpan<T>(
  telemetryUrl: string,
  opts: { traceId: string; parentSpanId?: string | null; name: string; platform: string; entryId?: string | null; spanId?: string; attributes?: Record<string, unknown> },
  fn: () => Promise<T>,
): Promise<T> {
  const spanId = opts.spanId ?? `${opts.traceId}-${Math.random().toString(36).slice(2, 10)}`;
  const startTime = new Date().toISOString();
  const start = performance.now();
  try {
    const result = await fn();
    void emitSpan(telemetryUrl, {
      spanId, traceId: opts.traceId, parentSpanId: opts.parentSpanId ?? null, name: opts.name,
      platform: opts.platform, entryId: opts.entryId ?? null, status: "success",
      startTime, durationMs: Math.round(performance.now() - start), attributes: opts.attributes,
    });
    return result;
  } catch (error) {
    void emitSpan(telemetryUrl, {
      spanId, traceId: opts.traceId, parentSpanId: opts.parentSpanId ?? null, name: opts.name,
      platform: opts.platform, entryId: opts.entryId ?? null, status: "error",
      startTime, durationMs: Math.round(performance.now() - start),
      attributes: { ...opts.attributes, error: error instanceof Error ? error.message : String(error) },
    });
    throw error;
  }
}

async function emitSpan(telemetryUrl: string, span: TraceSpanInput): Promise<void> {
  try {
    await fetch(`${telemetryUrl}/v1/trace-spans`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(span),
    });
  } catch {
    // Best-effort — see withSpan's doc comment.
  }
}
