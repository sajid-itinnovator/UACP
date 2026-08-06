-- Registry, identity correlation and findings.
-- Ported verbatim from LLD §3.1 Listing 3 — this is the join-key schema every
-- other service depends on, so it is not reinvented for the demo.

CREATE TYPE entry_kind AS ENUM (
  'AGENT', 'SKILL', 'TOOL', 'MCP_SERVER', 'MODEL', 'PROMPT_TEMPLATE');
CREATE TYPE risk_tier AS ENUM ('T0', 'T1', 'T2', 'T3');
CREATE TYPE lifecycle_state AS ENUM (
  'PROPOSED', 'APPROVED', 'ACTIVE', 'DEPRECATED', 'DECOMMISSIONED');
CREATE TYPE entry_origin AS ENUM ('SUBMITTED', 'DISCOVERED', 'BOTH');

CREATE TABLE registry_entry (
  entry_id           uuid PRIMARY KEY,
  kind               entry_kind      NOT NULL,
  display_name       text            NOT NULL,
  platform           text            NOT NULL,   -- adapter id, not a vendor enum
  platform_ref       jsonb           NOT NULL,    -- opaque to the core; adapter owns shape
  platform_ref_hash  bytea           NOT NULL,    -- LLD §2.1 — rename-stable, load-bearing
  owner_principal    text,                        -- NULL raises an UNOWNED finding
  business_owner     text,
  risk_tier          risk_tier,                   -- NULL until tiered; blocks APPROVED
  lifecycle_state    lifecycle_state NOT NULL,
  origin             entry_origin    NOT NULL,    -- drives the shadow-yield metric
  data_classes       text[]          NOT NULL DEFAULT ARRAY[]::text[],
  principal_id       uuid,                        -- set by Identity Correlation
  first_seen_at      timestamptz     NOT NULL,
  last_seen_at       timestamptz     NOT NULL,
  last_attested_at   timestamptz,
  version            integer         NOT NULL DEFAULT 1,   -- optimistic concurrency, LLD §2.5
  UNIQUE (platform, platform_ref_hash)
);

CREATE INDEX ON registry_entry (risk_tier, lifecycle_state)
  WHERE lifecycle_state IN ('ACTIVE', 'APPROVED');
CREATE INDEX ON registry_entry (owner_principal) WHERE owner_principal IS NULL;
CREATE INDEX ON registry_entry USING gin (data_classes);
CREATE INDEX ON registry_entry (principal_id);

-- Provenance, kept separate because third-party MCP servers change under us.
CREATE TABLE entry_version (
  entry_id           uuid REFERENCES registry_entry,
  version_label      text,
  source_uri         text,
  signature          text,
  tool_manifest_hash bytea,        -- MCP tool descriptions are model-visible instructions
  reviewed_by        text,
  reviewed_at        timestamptz,
  first_seen_at      timestamptz NOT NULL,
  PRIMARY KEY (entry_id, version_label)
);

-- Identity correlation. Deliberately many-to-one, deliberately carries confidence.
CREATE TABLE principal_link (
  principal_id      uuid         NOT NULL,
  platform          text         NOT NULL,
  native_principal  text         NOT NULL,
  confidence        numeric(3,2) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  method            text         NOT NULL,   -- ASSERTED | TAG | HEURISTIC
  evidence_ref      text,
  linked_at         timestamptz  NOT NULL,
  confirmed_by      text,                    -- required when method = HEURISTIC
  PRIMARY KEY (platform, native_principal)
);

CREATE TABLE finding (
  finding_id   uuid PRIMARY KEY,
  entry_id     uuid REFERENCES registry_entry,
  finding_type text NOT NULL,   -- UNOWNED | UNAPPROVED | MISSING | DRIFT |
                                 -- STALE_ATTESTATION | UNREGISTERED | MANIFEST_CHANGED
  severity     text NOT NULL,
  state        text NOT NULL,   -- OPEN | ACKNOWLEDGED | RESOLVED | ACCEPTED
  assignee     text,
  due_at       timestamptz,
  opened_at    timestamptz NOT NULL,
  closed_at    timestamptz
);

-- Partial unique index, not a table constraint: Postgres doesn't allow a
-- WHERE clause on an inline UNIQUE table constraint. This is what stops the
-- same open finding being raised again on every scan (LLD §3.1 Listing 3).
CREATE UNIQUE INDEX ON finding (entry_id, finding_type) WHERE state IN ('OPEN', 'ACKNOWLEDGED');
