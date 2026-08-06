-- Per-scan record of what a discovery run could and could not see. LLD §5.1:
-- "discover() reports its own blind spots... An inventory of unknown
-- completeness is not an inventory." Backs the /v1/blind-spots view (LLD
-- §5.1, §14) — no DDL given for it in the source documents either, same
-- gap-filling rationale as 0005_pending_link.sql.
CREATE TABLE blind_spot_report (
  platform       text NOT NULL,
  scanned_at     timestamptz NOT NULL,
  scanned_scopes text[] NOT NULL,
  skipped_scopes text[] NOT NULL,
  PRIMARY KEY (platform, scanned_at)
);
