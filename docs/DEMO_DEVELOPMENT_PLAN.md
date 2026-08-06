# UACP Demo — Development Plan

Status: Draft for team review
Companion documents: `UACP Product Requirements`, `UACP High Level Design`, `UACP Low Level Design` (5 August 2026)

## 1. Purpose

The PRD asks for two engineers and one quarter to build increment 1 of the
Unified Control Pane, but that ask has a dependency the PRD itself calls the
dominant risk: admin credentials across three real platform tenants
(Bedrock, Foundry, Copilot Studio), which the HLD's own risk table says may
not arrive before week 5.

This plan is for something that can start today, without waiting on any of
that: a **demo** that proves the architecture and the value proposition —
registry, discovery, identity correlation, policy distribution, enforcement,
and evidence — end to end, against simulated platforms instead of real
tenants. It is the fastest path to a working system that steering,
compliance, and security can actually see, and it de-risks increment 1 by
building and testing the hard parts (the adapter contract, the reconciliation
algorithm, the hash chain, the policy compiler) before real credentials are
even in hand.

The demo is not a shortcut version of increment 1. It is the same core
services, built to the same contracts, running against fixtures instead of
production tenants. Everything built for the demo is meant to survive into
increment 1 largely unchanged — only the adapters' data sources change.

## 2. What the demo must prove

Tied directly to the PRD's Part B requirements and the HLD's definition of
done for increment 1, scaled to what fixtures can honestly demonstrate:

1. A reconciled inventory exists across three simulated platforms, each
   entry with an owner or an explicit `UNOWNED` finding — including agents
   nobody "registered" (shadow discovery).
2. One logical agent is visible across two platforms under a single
   `principal_id`, with a recorded correlation confidence.
3. A policy authored once is compiled, pushed, and enforced on the one
   platform we can intercept — a tool call is denied, and the denial carries
   a retrievable evidence record with its authorization chain.
4. A policy change made outside UACP (drift) is detected within one
   attestation cycle.
5. A non-engineer answers the reference audit question — "every case where
   an agent accessed customer PII, and the authorization behind it" — in
   under five minutes from the console, and exports a signed, independently
   verifiable result.
6. The coverage view is generated from adapter `capabilities()` intersected
   with each policy's `LossReport`, contains no blank cells, and states
   plainly what the system cannot see.

Everything else in the target architecture (Eval Gate, Routing, Quota &
Cost, full Lifecycle automation) stays at the SKETCH depth the LLD already
gives it and is out of scope here, exactly as it is for increment 1.

## 3. Scope

### 3.1 In scope for the demo

| Area | What's built |
|---|---|
| Registry Service | Full LLD §5: entity model, reconciliation algorithm, lifecycle state machine, findings, `/v1/entries`, `/v1/coverage`, `/v1/blind-spots`, `/v1/ci/check` |
| Adapter framework | The six-method `PlatformAdapter` contract (LLD §4) with **three simulated adapters** standing in for Bedrock, Foundry, and Copilot Studio |
| Identity Correlation | LLD §6: ASSERTED/TAG/HEURISTIC matching with confidence scoring, ambiguity guard, write-back to the simulated platforms, human-confirmation queue |
| Policy Service | LLD §8: Cedar (or equivalent) bundle authoring in a git-tracked repo, compile pipeline with `LossReport`, push to a simulated intercepted gateway, attestation and drift detection |
| Evidence Service | LLD §7: append-only hash chain, canonical evidence schema, audit query, signed export — object-lock archival simplified (see §3.2) |
| One enforced control | Tool-call authorization (`UACP-PG-03`) denied at a simulated gateway, evidenced end to end |
| Console | Read-mostly views: Estate, Findings, Coverage, Blind spots, Evidence query, Entry detail (LLD §14) |
| CI registration gate | A CLI step standing in for a real pipeline, demonstrating the register-in-CI flow (F20) |

### 3.2 Deliberately simplified vs. the target architecture

These are conscious, named simplifications — not silent gaps. Each is called
out in the demo narrative itself, in keeping with the PRD's own principle of
never claiming more than is true.

| Target design | Demo simplification | Why it's safe to simplify here |
|---|---|---|
| Real Bedrock / Foundry / Copilot Studio tenants | Fixture-driven simulated adapters generating synthetic but realistic entries (~40, matching the PRD's working estimate) | Removes the dominant schedule risk; the adapter *contract* is identical, so swapping in real API calls later is additive, not a rewrite |
| Kubernetes, cloud-neutral | Docker Compose, single host | Deployment topology is an increment-1 concern, not an architecture-proof concern |
| S3 WORM object-lock archival | Sealed segments written to a local append-only store; chain-head published to a second Postgres table simulating a separate trust boundary | Same tamper-evidence *properties* (hash chain, gapless seq, independent head publication) demonstrated without provisioning real object storage |
| Vault / brokered short-lived credentials | `.env`-based secrets for simulated adapter credentials | No real platform credentials exist yet to broker |
| 15-minute attestation cadence | Compressed to ~60 seconds in the demo config | Makes drift detection watchable live instead of requiring a 15-minute pause |
| Full RBAC against a corporate IdP | Three demo logins (Builder, Governance, Auditor) with hardcoded roles | Proves the authorization *model*, not the IdP integration |

### 3.3 Out of scope entirely

Matches the PRD/HLD increment-1 exclusions: policy authoring UI (git + CLI
is correct), multi-tenancy, Eval Gate, Routing, Quota & Cost, historical
evidence backfill, approval workflow engine, content (prompt/completion)
capture, and any console functionality beyond read-only views.

## 4. Architecture

The demo runs the same logical architecture as HLD §4, with adapters
pointed at fixtures instead of tenants.

```mermaid
flowchart LR
    subgraph Simulated Platforms
        BR[Simulated Bedrock]
        FD[Simulated Foundry]
        CS[Simulated Copilot Studio]
    end

    subgraph UACP Demo
        AD[Adapter Framework]
        REG[Registry Service]
        IDC[Identity Correlation]
        POL[Policy Service]
        EVD[Evidence Service]
        API[Control API]
        UI[Read-only Console]
    end

    BR & FD & CS <-- discover / compile / push / attest / collect --> AD
    AD --> REG
    AD --> IDC
    REG <--> IDC
    POL -- push policy --> BR
    POL -- LossReport --> REG
    REG -- POLICY_DECISION, DISCOVERY_FINDING, DRIFT_FINDING --> EVD
    REG & IDC & POL & EVD --> API --> UI
```

Service responsibilities, join keys (`entry_id`, `principal_id`,
`delegation_id`, `decision_id`), the evidence record schema, and the
enforcement-rung vocabulary (`NATIVE`/`BROKERED`/`INTERCEPTED`/`DETECTIVE`/
`UNCOVERABLE`/`VERIFY`) are taken as-is from HLD §1.2, §6.1 and LLD §2.1 —
not reinvented for the demo.

## 5. Suggested stack

Not yet decided — flag as an open question for the team's first planning
session. A reasonable default, chosen for speed of a solo/pair build and
direct portability into increment 1:

- **Services**: TypeScript (Node) or Python — whichever the two engineers
  are faster in; the LLD pseudocode is language-agnostic by design.
- **Policy engine**: Cedar (matches HLD ADR-1's leaning; official bindings
  exist for both Rust-backed and WASM consumption).
- **Datastore**: PostgreSQL 16, using the DDL in LLD §3.1–3.3 verbatim —
  this is the one piece of the target design worth adopting exactly as
  specified, since repartitioning evidence tables later is the expensive
  migration the LLD warns about.
- **Event bus**: skip for the demo; NATS JetStream is an increment-2+
  concern. Reconciliation and evidence emission can call each other
  in-process at this scale.
- **Console**: a minimal server-rendered or lightweight SPA app — the LLD
  is explicit that the console is read-mostly, which keeps this thin.
- **Orchestration**: Docker Compose (Postgres, API, adapters, console).

## 6. Demo narrative

The build should be sequenced so that this script works, in order, by the
end of Sprint 3 — it doubles as the acceptance test:

1. **Cold start.** Console shows an empty estate. Run discovery across the
   three simulated platforms.
2. **Shadow yield.** ~40 entries appear, most with `origin=DISCOVERED`. The
   Findings view shows `UNOWNED` and `UNAPPROVED` findings, matching the
   PRD's "arguably the point" framing of the real inventory being bigger
   than expected.
3. **Ownership.** Assign an owner to a handful of entries via the API/CLI
   (standing in for the attestation flow); their findings clear.
4. **Identity correlation.** One simulated agent exists on two platforms
   under different native principals. Show the `HEURISTIC` match queued for
   confirmation, confirm it, and show the resulting single `principal_id`.
5. **Policy authoring.** Author a Cedar rule denying a tool call without an
   active delegation. Publish the bundle; show the compile step and its
   `LossReport` (one platform translates fully, one degrades and states why).
6. **Enforcement.** Trigger the denied tool call against the simulated
   intercepted platform. It is denied. Pull the evidence record showing
   `entry_id`, `principal_id`, `decision_id`, `policy_version`, and
   `enforcement_point`.
7. **Drift.** Manually alter the pushed policy on the simulated platform
   console/fixture. Within one (compressed) attestation cycle, a `DRIFT`
   finding appears and notifies the owner.
8. **Audit.** As the "Auditor" role, run the reference query — every case an
   agent touched `customer_pii`, with the authorization behind it — and get
   a result with `coverage_caveat` attached in under five minutes. Export
   the signed archive and verify its chain.
9. **The honest close.** Show the Coverage and Blind-spots views: no blank
   cells, and an explicit statement of what the simulated Copilot Studio
   adapter cannot see — mirroring the PRD's insistence that the second half
   of the claim is what makes the first half true.

## 7. Milestones

Assumes one to two engineers; adjust proportionally. Each phase ends with a
runnable increment of the narrative in §6, not just merged code.

| Phase | Focus | Exit criterion |
|---|---|---|
| Sprint 0 — Setup | Repo scaffold, Docker Compose, Postgres migrations from LLD §3.1–3.3, evidence hash-chain skeleton (LLD §7.1), CI (lint + unit tests) | `docker compose up` gives an empty, healthy stack |
| Sprint 1 — Registry & discovery | Adapter framework + 3 fixture adapters, reconciliation algorithm (LLD §5.2), lifecycle state machine, identity correlation matching + write-back | Narrative steps 1–4 work |
| Sprint 2 — Policy & evidence | Policy bundle authoring/compile/push/attest, `LossReport`, drift detection, evidence query + signed export | Narrative steps 5–8 work |
| Sprint 3 — Enforcement, console, polish | Enforced tool-call denial wired to evidence, coverage/blind-spot views, console UI, full narrative rehearsal with a non-engineer running step 8 | Full narrative in §6 runs cleanly, twice, by two different people |

Rehearse the audit-query step (narrative step 8) with someone who did not
build the system, per the HLD's own instruction to rehearse before calling
anything done — this applies just as much to a demo as to increment 1.

## 8. Traceability to the PRD

The demo exercises these functional requirements directly: F1–F5 (registry),
F7–F8 (identity correlation), F11–F13 (policy compile/push/attest), F14–F17
(evidence and audit), F18–F19 (coverage and caveats), F20 (CI gate). F6,
F9–F10, F21–F23 (write-back tagging, delegation scope-down, auto-deprecation,
kill-switch timing, time-boxed exceptions) are designed into the schema per
the LLD but not exercised live in the narrative — flag them explicitly as
"built but not demoed" rather than silently skipping them, consistent with
how this whole document set treats claims.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Demo feels like a toy and undersells the real problem | Seed fixtures with ~40 entries and genuine-looking messiness (renamed objects, missing owners, one platform that can't be fully scanned) rather than a clean happy path |
| Team quietly builds toward the demo instead of toward increment-1-compatible contracts | Keep the adapter interface, DDL, and evidence schema identical to the LLD; review any deviation explicitly before merging |
| Scope creep toward "just add the real credentials while we're at it" | Real adapters are an explicit increment-1 task, gated on credential approval (PRD §9), not a demo task |
| Compressed timers (60s attestation) get left in and mistaken for the real SLO | Config-flag the timing constants; default them to the LLD's real values (15 min / 24h) outside `DEMO_MODE` |

## 10. Path from demo to increment 1

Swap fixture adapters for real ones against the platform adapter contract
(no change to Registry, Identity Correlation, Policy, or Evidence); move
from Docker Compose to the Kubernetes topology in HLD §11 / LLD §15; replace
the local hash-chain archival with real S3 object-lock; wire Vault for
credential brokering; and restore the real 15-minute/24-hour timers. The
demo's exit criteria are a subset of increment 1's definition of done
(HLD §15.8) by construction, so nothing built here needs to be thrown away.

## 11. Open questions for the team's first planning session

1. Language/runtime choice for the services (§5) — no strong reason to
   prefer one over the LLD's pseudocode either way.
2. Who plays "Auditor" and "Governance" for the rehearsal in narrative
   step 8, and when it's scheduled.
3. Whether the demo targets an internal audience only, or is also meant to
   be shown outside engineering (affects how much fixture realism and UI
   polish Sprint 3 needs).
