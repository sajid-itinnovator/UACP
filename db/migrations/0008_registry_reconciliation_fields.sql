-- Two more fields the LLD's reconciliation pseudocode (§5.2 Listing 8)
-- references but the registry_entry DDL (§3.1 Listing 3) never defines —
-- same gap pattern as native_principal in 0007: the algorithm is specified,
-- its storage isn't.
--
--   resource_refs: feeds identity correlation's resource_overlap signal
--                  (LLD §6.1) with a plain SELECT instead of something
--                  that has to interpret platform_ref.
--   miss_count:    "entry.miss_count += 1" in Listing 8 — the counter
--                  behind the MISS_THRESHOLD (default 3) that promotes a
--                  no-longer-seen entry to a MISSING finding.
ALTER TABLE registry_entry ADD COLUMN resource_refs text[] NOT NULL DEFAULT ARRAY[]::text[];
ALTER TABLE registry_entry ADD COLUMN miss_count integer NOT NULL DEFAULT 0;
