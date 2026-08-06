-- Evidence: the append-only, hash-chained, tamper-evident record.
-- Ported from LLD §3.3 Listing 5, with one named simplification for the demo
-- (see docs/DEMO_DEVELOPMENT_PLAN.md §3.2): the target design range-partitions
-- by day *within* each platform partition to keep repartitioning cheap at
-- production volume (50M records/year). The demo stays at one partition per
-- platform — the hash-chain and gapless-seq properties this table exists to
-- prove don't depend on the day sub-partitioning, only on serialising writes
-- per partition, which this preserves. Add the day sub-partitions before
-- this schema is reused for increment 1.

CREATE TABLE evidence_record (
  event_id        text        NOT NULL,          -- ULID
  event_type      text        NOT NULL,
  occurred_at     timestamptz NOT NULL,
  recorded_at     timestamptz NOT NULL,
  platform        text        NOT NULL,
  entry_id        uuid,
  principal_id    uuid,
  delegation_id   uuid,
  decision_id     uuid,
  trace_id        text,
  body            jsonb       NOT NULL,          -- canonical, see HLD Listing 3
  link_confidence numeric(3,2) NOT NULL DEFAULT 1.0,
  seq             bigint      NOT NULL,          -- per-partition, gapless
  prev_hash       bytea       NOT NULL,
  hash            bytea       NOT NULL,
  PRIMARY KEY (platform, occurred_at, seq)
) PARTITION BY LIST (platform);

-- One partition per simulated/demo platform, plus a catch-all so an unlisted
-- platform value fails loudly at insert time rather than silently landing
-- somewhere unexpected once real adapters are added.
CREATE TABLE evidence_record_bedrock        PARTITION OF evidence_record FOR VALUES IN ('bedrock');
CREATE TABLE evidence_record_foundry        PARTITION OF evidence_record FOR VALUES IN ('foundry');
CREATE TABLE evidence_record_copilot_studio PARTITION OF evidence_record FOR VALUES IN ('copilot-studio');
CREATE TABLE evidence_record_kong           PARTITION OF evidence_record FOR VALUES IN ('kong');
CREATE TABLE evidence_record_default        PARTITION OF evidence_record DEFAULT;

CREATE INDEX ON evidence_record (entry_id, occurred_at DESC);
CREATE INDEX ON evidence_record (delegation_id) WHERE delegation_id IS NOT NULL;
CREATE INDEX ON evidence_record (event_type, occurred_at DESC);

-- Chain-head registry, published on a cadence to a separate logical store
-- (LLD §7.2). Kept as its own table rather than derived by query so that a
-- compromised primary store cannot also rewrite the published heads.
CREATE TABLE evidence_chain_head (
  platform     text PRIMARY KEY,
  seq          bigint      NOT NULL,
  hash         bytea       NOT NULL,
  published_at timestamptz NOT NULL
);
