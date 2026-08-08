CREATE TABLE telemetry_span (
  span_id text PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now(),
  platform text NOT NULL,
  native_principal text NOT NULL,
  entry_id uuid REFERENCES registry_entry(entry_id),
  attributes jsonb NOT NULL
);

CREATE INDEX ON telemetry_span (entry_id, received_at DESC);
CREATE INDEX ON telemetry_span (platform, received_at DESC);
