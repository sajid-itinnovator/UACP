-- Human-confirmation queue for heuristic identity matches.
--
-- LLD §5.2 Listing 8 and §6.1 both describe this behaviourally — "Heuristic
-- identity links are never auto-applied; they queue for human confirmation"
-- (F8) — but neither section gives it a schema; the pseudocode's
-- `queue_confirmation(candidate, obj, score)` is left unspecified. This
-- fills that gap for the demo rather than skipping the behaviour it names.
CREATE TABLE pending_link (
  pending_link_id          uuid PRIMARY KEY,
  new_entry_id             uuid NOT NULL REFERENCES registry_entry(entry_id),
  candidate_entry_id       uuid NOT NULL REFERENCES registry_entry(entry_id),
  score                    numeric(4,3) NOT NULL CHECK (score BETWEEN 0 AND 1),
  signals                  jsonb NOT NULL, -- per-signal breakdown, for the console/audit trail
  status                   text NOT NULL DEFAULT 'PENDING', -- PENDING | CONFIRMED | REJECTED
  created_at               timestamptz NOT NULL DEFAULT now(),
  resolved_at              timestamptz,
  resolved_by              text,
  CHECK (new_entry_id <> candidate_entry_id)
);

CREATE INDEX ON pending_link (status) WHERE status = 'PENDING';
