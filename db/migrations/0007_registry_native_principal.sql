-- Denormalized alongside platform_ref_hash so identity correlation and
-- pending-link confirmation can read a human-legible native identifier
-- directly, without any core code parsing a platform-specific platform_ref
-- shape (HLD §2.3: "No vendor names in the core"). platform_ref_hash
-- remains the uniqueness key; this column exists purely for linking and
-- display.
ALTER TABLE registry_entry ADD COLUMN native_principal text NOT NULL DEFAULT '';
ALTER TABLE registry_entry ALTER COLUMN native_principal DROP DEFAULT;
