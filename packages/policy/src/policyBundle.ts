// Policy bundle representation — LLD §8
import type { ControlId } from "./types";

/**
 * A policy bundle is a versioned set of controls and their policies.
 * The core treats the policies as opaque (Cedar source text).
 */
export interface PolicyBundle {
  /** Version of the bundle, e.g. a git SHA, timestamp, or semantic version. */
  version: string;
  /** List of control IDs included in this bundle. */
  controlIds: ControlId[];
  /** The policy document in Cedar syntax (or equivalent). */
  policies: string;
}

/**
 * Creates a new policy bundle.
 * @param version - The version identifier.
 * @param controlIds - The controls this bundle governs.
 * @param policies - The Cedar policy source text.
 */
export function createPolicyBundle(
  version: string,
  controlIds: ControlId[],
  policies: string,
): PolicyBundle {
  return { version, controlIds, policies };
}