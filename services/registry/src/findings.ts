import type { Pool } from "pg";
import { uuidv7 } from "@uacp/shared";
import type { FindingType } from "@uacp/shared";

/**
 * Idempotent via the partial unique index on (entry_id, finding_type) WHERE
 * state IN ('OPEN','ACKNOWLEDGED') from 0001_registry.sql — re-running a
 * scan doesn't re-raise a finding that's already open, which is what stops
 * the findings feed from churning.
 */
export async function openFinding(
  pool: Pool,
  entryId: string,
  findingType: FindingType,
  severity: "LOW" | "MEDIUM" | "HIGH",
): Promise<void> {
  await pool.query(
    `INSERT INTO finding (finding_id, entry_id, finding_type, severity, state, opened_at)
     VALUES ($1, $2, $3, $4, 'OPEN', now())
     ON CONFLICT (entry_id, finding_type) WHERE state IN ('OPEN', 'ACKNOWLEDGED') DO NOTHING`,
    [uuidv7(), entryId, findingType, severity],
  );
}

export async function resolveFindingsOfType(
  pool: Pool,
  entryId: string,
  findingType: FindingType,
): Promise<void> {
  await pool.query(
    `UPDATE finding SET state = 'RESOLVED', closed_at = now()
     WHERE entry_id = $1 AND finding_type = $2 AND state IN ('OPEN', 'ACKNOWLEDGED')`,
    [entryId, findingType],
  );
}

export interface FindingRow {
  findingId: string;
  entryId: string;
  findingType: FindingType;
  severity: string;
  state: string;
  openedAt: string;
}

export async function listOpenFindings(pool: Pool): Promise<FindingRow[]> {
  const { rows } = await pool.query<{
    finding_id: string;
    entry_id: string;
    finding_type: FindingType;
    severity: string;
    state: string;
    opened_at: string;
  }>(
    `SELECT finding_id, entry_id, finding_type, severity, state, opened_at
     FROM finding WHERE state IN ('OPEN', 'ACKNOWLEDGED') ORDER BY opened_at ASC`,
  );
  return rows.map((r) => ({
    findingId: r.finding_id,
    entryId: r.entry_id,
    findingType: r.finding_type,
    severity: r.severity,
    state: r.state,
    openedAt: r.opened_at,
  }));
}
