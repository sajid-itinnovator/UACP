// Heuristic identity matching — LLD §6.1 Listing 9, ported to TypeScript.
// "The ambiguity guard matters more than the weights."
export interface MatchableEntry {
  entryId: string;
  kind: string;
  platform: string;
  displayName: string;
  ownerHint: string | null;
  firstSeenAt: string; // ISO 8601
  resourceRefs: string[];
}

// Tuned against staging in the target design, not guessed in production
// (LLD §6.1) — these are the same values, since the demo has no staging
// tenant to tune against yet.
const WEIGHTS = {
  nameSimilarity: 0.3,
  ownerMatch: 0.25,
  creationWindow: 0.15,
  resourceOverlap: 0.2,
  namingConvention: 0.1,
} as const;

const AMBIGUITY_MARGIN = 0.1;
const CREATION_WINDOW_MS = 24 * 60 * 60 * 1000;

function canonicalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

  for (let i = 0; i < rows; i++) dp[i]![0] = i;
  for (let j = 0; j < cols; j++) dp[0]![j] = j;

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[rows - 1]![cols - 1]!;
}

function nameSimilarity(a: string, b: string): number {
  const ca = canonicalizeName(a);
  const cb = canonicalizeName(b);
  const maxLen = Math.max(ca.length, cb.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(ca, cb) / maxLen;
}

function ownerMatch(a: MatchableEntry, b: MatchableEntry): number {
  if (!a.ownerHint || !b.ownerHint) return 0;
  return a.ownerHint === b.ownerHint ? 1 : 0;
}

function creationWindow(a: MatchableEntry, b: MatchableEntry): number {
  const diffMs = Math.abs(new Date(a.firstSeenAt).getTime() - new Date(b.firstSeenAt).getTime());
  return diffMs <= CREATION_WINDOW_MS ? 1 : 0;
}

function resourceOverlap(a: MatchableEntry, b: MatchableEntry): number {
  if (a.resourceRefs.length === 0 || b.resourceRefs.length === 0) return 0;
  const setA = new Set(a.resourceRefs);
  const setB = new Set(b.resourceRefs);
  const intersectionSize = [...setA].filter((x) => setB.has(x)).length;
  const unionSize = new Set([...setA, ...setB]).size;
  return unionSize === 0 ? 0 : intersectionSize / unionSize;
}

// No org naming-convention pattern is configured for this demo tenant, so
// this signal always contributes 0 — an honest "not configured", not a
// silently-dropped weight (the other four still sum to 0.9, not 1.0, which
// is the point: this match can never reach a perfect score without it).
function namingConvention(_a: MatchableEntry, _b: MatchableEntry): number {
  return 0;
}

export interface MatchSignals {
  nameSimilarity: number;
  ownerMatch: number;
  creationWindow: number;
  resourceOverlap: number;
  namingConvention: number;
}

export interface MatchResult {
  score: number;
  candidate: MatchableEntry | null;
  signals: MatchSignals | null;
}

/**
 * Shortlist is same-kind, different-platform (same-platform duplicates are
 * already caught by exact platform_ref_hash matching before this ever
 * runs). A near-tie between the best and second-best candidate returns no
 * match at all — "picking the higher one silently is how audit answers
 * become quietly wrong" (LLD §6.1).
 */
export function heuristicMatch(obj: MatchableEntry, candidates: MatchableEntry[]): MatchResult {
  const shortlist = candidates.filter((c) => c.kind === obj.kind && c.platform !== obj.platform);

  let best: MatchableEntry | null = null;
  let bestScore = 0;
  let secondBestScore = 0;
  let bestSignals: MatchSignals | null = null;

  for (const candidate of shortlist) {
    const signals: MatchSignals = {
      nameSimilarity: nameSimilarity(obj.displayName, candidate.displayName),
      ownerMatch: ownerMatch(obj, candidate),
      creationWindow: creationWindow(obj, candidate),
      resourceOverlap: resourceOverlap(obj, candidate),
      namingConvention: namingConvention(obj, candidate),
    };
    const score =
      WEIGHTS.nameSimilarity * signals.nameSimilarity +
      WEIGHTS.ownerMatch * signals.ownerMatch +
      WEIGHTS.creationWindow * signals.creationWindow +
      WEIGHTS.resourceOverlap * signals.resourceOverlap +
      WEIGHTS.namingConvention * signals.namingConvention;

    if (score > bestScore) {
      secondBestScore = bestScore;
      bestScore = score;
      best = candidate;
      bestSignals = signals;
    } else if (score > secondBestScore) {
      secondBestScore = score;
    }
  }

  if (best && shortlist.length > 1 && bestScore - secondBestScore < AMBIGUITY_MARGIN) {
    return { score: 0, candidate: null, signals: null };
  }

  return { score: bestScore, candidate: best, signals: bestSignals };
}
