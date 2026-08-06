import type { Pool } from "pg";
import { uuidv7 } from "@uacp/shared";
import type { MatchSignals } from "./heuristicMatch.js";

export interface QueuePendingLinkInput {
  newEntryId: string;
  candidateEntryId: string;
  score: number;
  signals: MatchSignals;
}

/** F8: heuristic links are never auto-applied — this is the queue they wait in. */
export async function queuePendingLink(pool: Pool, input: QueuePendingLinkInput): Promise<string> {
  const id = uuidv7();
  await pool.query(
    `INSERT INTO pending_link (pending_link_id, new_entry_id, candidate_entry_id, score, signals)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, input.newEntryId, input.candidateEntryId, input.score.toFixed(3), JSON.stringify(input.signals)],
  );
  return id;
}

export interface PendingLinkRow {
  pendingLinkId: string;
  newEntryId: string;
  newDisplayName: string;
  newPlatform: string;
  candidateEntryId: string;
  candidateDisplayName: string;
  candidatePlatform: string;
  score: number;
  signals: MatchSignals;
  createdAt: string;
}

interface PendingLinkQueryRow {
  pending_link_id: string;
  score: string;
  signals: MatchSignals;
  created_at: string;
  new_entry_id: string;
  new_display_name: string;
  new_platform: string;
  candidate_entry_id: string;
  candidate_display_name: string;
  candidate_platform: string;
}

export async function listPendingLinks(pool: Pool): Promise<PendingLinkRow[]> {
  const { rows } = await pool.query<PendingLinkQueryRow>(`
    SELECT
      pl.pending_link_id,
      pl.score,
      pl.signals,
      pl.created_at,
      ne.entry_id     AS new_entry_id,
      ne.display_name AS new_display_name,
      ne.platform     AS new_platform,
      ce.entry_id     AS candidate_entry_id,
      ce.display_name AS candidate_display_name,
      ce.platform     AS candidate_platform
    FROM pending_link pl
    JOIN registry_entry ne ON ne.entry_id = pl.new_entry_id
    JOIN registry_entry ce ON ce.entry_id = pl.candidate_entry_id
    WHERE pl.status = 'PENDING'
    ORDER BY pl.created_at ASC
  `);
  return rows.map((r) => ({
    pendingLinkId: r.pending_link_id,
    newEntryId: r.new_entry_id,
    newDisplayName: r.new_display_name,
    newPlatform: r.new_platform,
    candidateEntryId: r.candidate_entry_id,
    candidateDisplayName: r.candidate_display_name,
    candidatePlatform: r.candidate_platform,
    score: Number(r.score),
    signals: r.signals,
    createdAt: r.created_at,
  }));
}

export interface ConfirmResult {
  principalId: string;
  entries: Array<{ entryId: string; platform: string; nativePrincipal: string }>;
}

interface EntryForLinking {
  entry_id: string;
  platform: string;
  native_principal: string;
  principal_id: string | null;
}

/**
 * Promotes a pending heuristic match into a confirmed principal_link on
 * both platforms, under one principal_id. Confidence is the match score,
 * clamped into HEURISTIC's documented range (0.50-0.94, LLD §6.1's
 * confidence table) rather than trusted verbatim — a confirmation can't
 * push a weak-but-accepted match above what HEURISTIC is allowed to claim.
 */
export async function confirmPendingLink(
  pool: Pool,
  pendingLinkId: string,
  confirmedBy: string,
): Promise<ConfirmResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: plRows } = await client.query<{
      new_entry_id: string;
      candidate_entry_id: string;
      score: string;
      status: string;
    }>(
      `SELECT new_entry_id, candidate_entry_id, score, status
       FROM pending_link WHERE pending_link_id = $1 FOR UPDATE`,
      [pendingLinkId],
    );
    const pl = plRows[0];
    if (!pl) throw new Error(`pending_link ${pendingLinkId} not found`);
    if (pl.status !== "PENDING") throw new Error(`pending_link ${pendingLinkId} is already ${pl.status}`);

    const { rows: entryRows } = await client.query<EntryForLinking>(
      `SELECT entry_id, platform, native_principal, principal_id
       FROM registry_entry WHERE entry_id = ANY($1::uuid[]) FOR UPDATE`,
      [[pl.new_entry_id, pl.candidate_entry_id]],
    );
    const newEntry = entryRows.find((r) => r.entry_id === pl.new_entry_id);
    const candidateEntry = entryRows.find((r) => r.entry_id === pl.candidate_entry_id);
    if (!newEntry || !candidateEntry) {
      throw new Error("one or both linked registry entries no longer exist");
    }

    const principalId = candidateEntry.principal_id ?? newEntry.principal_id ?? uuidv7();
    const confidence = Math.min(0.94, Math.max(0.5, Number(pl.score))).toFixed(2);

    for (const entry of [newEntry, candidateEntry]) {
      await client.query(
        `UPDATE registry_entry SET principal_id = $1, version = version + 1 WHERE entry_id = $2`,
        [principalId, entry.entry_id],
      );
      await client.query(
        `INSERT INTO principal_link
           (principal_id, platform, native_principal, confidence, method, evidence_ref, linked_at, confirmed_by)
         VALUES ($1, $2, $3, $4, 'HEURISTIC', $5, now(), $6)
         ON CONFLICT (platform, native_principal) DO UPDATE
           SET principal_id = EXCLUDED.principal_id,
               confidence = EXCLUDED.confidence,
               confirmed_by = EXCLUDED.confirmed_by,
               linked_at = now()`,
        [principalId, entry.platform, entry.native_principal, confidence, `pending_link:${pendingLinkId}`, confirmedBy],
      );
    }

    await client.query(
      `UPDATE pending_link SET status = 'CONFIRMED', resolved_at = now(), resolved_by = $2
       WHERE pending_link_id = $1`,
      [pendingLinkId, confirmedBy],
    );

    await client.query("COMMIT");
    return {
      principalId,
      entries: [newEntry, candidateEntry].map((e) => ({
        entryId: e.entry_id,
        platform: e.platform,
        nativePrincipal: e.native_principal,
      })),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function rejectPendingLink(pool: Pool, pendingLinkId: string, resolvedBy: string): Promise<void> {
  await pool.query(
    `UPDATE pending_link SET status = 'REJECTED', resolved_at = now(), resolved_by = $2
     WHERE pending_link_id = $1 AND status = 'PENDING'`,
    [pendingLinkId, resolvedBy],
  );
}

/** ASSERTED: confidence 1.0, auto-applied — UACP provisioned the identity or a CI pipeline wrote the tag. */
export async function linkAsserted(
  pool: Pool,
  params: { principalId: string; platform: string; nativePrincipal: string; evidenceRef: string },
): Promise<void> {
  await pool.query(
    `INSERT INTO principal_link (principal_id, platform, native_principal, confidence, method, evidence_ref, linked_at)
     VALUES ($1, $2, $3, 1.0, 'ASSERTED', $4, now())
     ON CONFLICT (platform, native_principal) DO UPDATE
       SET principal_id = EXCLUDED.principal_id, confidence = 1.0, method = 'ASSERTED',
           evidence_ref = EXCLUDED.evidence_ref, linked_at = now()`,
    [params.principalId, params.platform, params.nativePrincipal, params.evidenceRef],
  );
}
