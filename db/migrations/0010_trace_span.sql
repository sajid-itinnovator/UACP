-- Real distributed tracing. Distinct from telemetry_span (0009), which
-- tracks "did this entry emit telemetry in the last 24h" for the coverage
-- metric — a presence signal, not a request timeline. trace_span is the
-- request-shaped model the Observability Matrix's trace waterfall needs:
-- multiple named spans sharing a trace_id, each with its own duration and
-- status, optionally nested via parent_span_id.
CREATE TABLE trace_span (
  span_id         text PRIMARY KEY,
  trace_id        text NOT NULL,
  parent_span_id  text,
  name            text NOT NULL,
  platform        text NOT NULL,
  entry_id        uuid REFERENCES registry_entry(entry_id),
  status          text NOT NULL, -- success | error
  start_time      timestamptz NOT NULL,
  duration_ms     integer NOT NULL,
  attributes      jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX ON trace_span (trace_id, start_time);
CREATE INDEX ON trace_span (start_time DESC);
CREATE INDEX ON trace_span (platform, start_time DESC);
