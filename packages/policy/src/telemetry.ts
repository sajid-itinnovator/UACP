// Lightweight, dependency-free tracing seam. The demo can replace this with an
// OpenTelemetry exporter without changing policy lifecycle code.
export interface DemoSpan {
  setAttributes(attributes: Record<string, string | number | boolean>): void;
  setAttribute(name: string, value: string | number | boolean): void;
  recordException(error: unknown): void;
  setStatus(status: { code: "ERROR"; message: string }): void;
  end(): void;
}

export const tracer = {
  startActiveSpan<T>(name: string, fn: (span: DemoSpan) => Promise<T>): Promise<T> {
    void name;
    // Simulate a span by just calling the function
    return fn({
      setAttributes: () => {},
      setAttribute: () => {},
      recordException: () => {},
      setStatus: () => {},
      end: () => {},
    });
  },
};
