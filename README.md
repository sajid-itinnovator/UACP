# UACP — Unified Control Pane

Governance layer for AI agents, skills, tools and MCP servers across AWS
Bedrock/AgentCore, Azure AI Foundry, Kong AI/MCP Gateway, GitHub Copilot,
M365 Copilot Studio, Claw-Code and custom AI gateways. UACP authors policy
intent once, distributes it into each platform's own enforcement primitive,
verifies continuously that it is still in place, and keeps the evidence.

This repository is at the start of implementation. See:

- [`docs/DEMO_DEVELOPMENT_PLAN.md`](docs/DEMO_DEVELOPMENT_PLAN.md) — the
  plan for building a working demo of the architecture against simulated
  platforms, ahead of and independent from the real credential timeline.

Companion design documents (Product Requirements, High Level Design, Low
Level Design — 5 August 2026) define the target architecture and increment 1
scope; they are referenced throughout the demo plan rather than duplicated
here.

## Status

Sprint 0 (setup) and Sprint 1 (registry, discovery, identity correlation) of
the demo plan are done — narrative steps 1-4 (cold start, shadow yield,
ownership, cross-platform identity correlation) run end to end against the
three simulated adapters. Sprint 2 (policy, evidence, telemetry) is next.

The Sprint 3 demo components are implemented. Use
[`docs/DEMO_RUNBOOK.md`](docs/DEMO_RUNBOOK.md) to start and rehearse the full
narrative.

## Getting started

Requires Node 22+ and a local PostgreSQL 16 (either `docker compose up -d
postgres`, or a local install — either way, matching the connection details
in `.env.example`).

```bash
npm install
cp .env.example .env      # adjust DATABASE_URL if not using the defaults
npm run migrate           # applies db/migrations/*.sql, idempotent
npm test                  # full suite, including hash-chain and reconciliation tests
npm run lint
npm run typecheck
```

## Running the narrative

With the database migrated, this walks through demo narrative steps 1-4
(see `docs/DEMO_DEVELOPMENT_PLAN.md` §6):

```bash
# 1-2: cold start + discovery across all three simulated platforms
npm run discover --workspace=services/registry

# 4: see the queued cross-platform identity match, then confirm it
npm run pending-links --workspace=services/registry
npm run pending-links --workspace=services/registry -- confirm <pendingLinkId> <yourName>

# 3: assign an owner to an UNOWNED entry (find one via psql or the pending-links output)
npm run set-owner --workspace=services/registry -- <entryId> <ownerEmail>
```

## Repository layout

```
db/migrations/            Postgres DDL (LLD §3.1–3.3, plus a few documented gap-fills), applied by db/migrate.ts
packages/shared/           Canonical enums (LLD Appendix A), Postgres pool, UUIDv7, .env loading
packages/evidence/         Hash-chain append/verify (LLD §7.1) — the tamper-evidence core
packages/adapter-framework/ The PlatformAdapter contract (LLD §4.1) all adapters implement
packages/identity-correlation/ Heuristic matching (LLD §6.1) and principal_link/pending_link persistence
adapters/                  Simulated Bedrock/Foundry/Copilot Studio adapters, fixture-driven
services/registry/         Reconciliation (LLD §5.2), lifecycle state machine (LLD §5.3), CLI scripts
services/                  Policy, Evidence, Telemetry services land here in Sprint 2+
console/                   Read-only console (Sprint 3)
docs/                      Design and planning documents
```
