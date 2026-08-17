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
