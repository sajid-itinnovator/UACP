-- Policy bundles, deployments and time-boxed exceptions.
-- Ported verbatim from LLD §3.2 Listing 4.

CREATE TABLE policy_bundle (
  bundle_version text PRIMARY KEY,      -- e.g. policies@3f2a1c
  source_commit  text NOT NULL,
  signature      text NOT NULL,
  control_ids    text[] NOT NULL,
  published_at   timestamptz NOT NULL,
  published_by   text NOT NULL
);

CREATE TABLE policy_deployment (
  bundle_version     text REFERENCES policy_bundle,
  platform           text NOT NULL,
  artifact_hash      bytea NOT NULL,
  loss_report        jsonb NOT NULL,     -- [] when nothing was lost; never NULL
  state              text NOT NULL,      -- PENDING | APPLIED | REJECTED | SUPERSEDED
  pushed_at          timestamptz,
  last_attested_at   timestamptz,
  attestation_state  text,               -- IN_SYNC | DRIFT | STALE | UNATTESTABLE
  PRIMARY KEY (bundle_version, platform)
);

-- expires_at is NOT NULL by design: a permanent exception is an undocumented
-- policy change wearing a different label (LLD §8.4).
CREATE TABLE policy_exception (
  exception_id uuid PRIMARY KEY,
  control_id   text NOT NULL,
  scope        jsonb NOT NULL,          -- entry, platform, or tier
  reason       text NOT NULL,
  approved_by  text NOT NULL,
  granted_at   timestamptz NOT NULL,
  expires_at   timestamptz NOT NULL
);
