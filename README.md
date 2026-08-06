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

Sprint 0 (setup) of the demo plan is in progress: repo scaffold, Postgres
schema, and the evidence hash-chain skeleton exist and are tested. Sprint 1
(registry, discovery, identity correlation) is next.

## Getting started

Requires Node 22+ and a local PostgreSQL 16 (either `docker compose up -d
postgres`, or a local install — either way, matching the connection details
in `.env.example`).

```bash
npm install
cp .env.example .env      # adjust DATABASE_URL if not using the defaults
npm run migrate           # applies db/migrations/*.sql, idempotent
npm test                  # unit tests, including the evidence hash-chain suite
npm run lint
npm run typecheck
```

## Repository layout

```
db/migrations/     Postgres DDL (LLD §3.1–3.3), applied in order by db/migrate.ts
packages/shared/    Canonical enums (LLD Appendix A) and the Postgres pool
packages/evidence/  Hash-chain append/verify (LLD §7.1) — the tamper-evidence core
services/           Registry, Identity Correlation, Policy, Evidence, Telemetry (Sprint 1+)
adapters/           Simulated Bedrock/Foundry/Copilot Studio adapters (Sprint 1+)
console/            Read-only console (Sprint 3)
docs/               Design and planning documents
```
