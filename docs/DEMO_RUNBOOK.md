# UACP demo runbook

Use this runbook to start and rehearse the Sprint 3 demo. The presenter uses the
console at `http://localhost:3005`; the detailed development plan remains the
source of truth for the intended narrative.

## Start the demo

1. Start the stack with `docker compose up --build`.
2. In a second terminal, apply migrations: `npm run migrate`.
3. Run simulated platform discovery: `npm run discover --workspace=services/registry`.
4. Confirm every service and read endpoint responds: `npm run demo:verify`.
5. Open the console at `http://localhost:3005`.

## Presenter flow

1. **Estate and findings:** Open Estate, then Findings. Show discovered entries
   and unowned/unapproved findings.
2. **Identity correlation:** Use `npm run pending-links --workspace=services/registry`
   to locate the cross-platform candidate, then confirm it using the printed ID.
3. **Policy:** Send a policy bundle to `http://localhost:3001/compile`, then push
   the returned artifact to `/push`. Open Policy in the console and explain its
   deployment state and loss report.
4. **Enforcement:** Call `POST http://localhost:3003/v1/tool-calls` without a
   `delegationId`. The response must be `403` and `executed: false`. This is the
   control demonstration: the simulated tool never runs.
5. **Telemetry:** Send one known agent span and one unknown-agent span to
   `POST http://localhost:3004/v1/spans`. Show the enriched attributes and then
   open Coverage. The unknown span is retained but does not inflate coverage.
6. **Audit:** In Evidence, query `customer_pii`, review the coverage caveat, then
   export the archive. Verify the evidence chain with
   `GET http://localhost:3002/verify?platform=bedrock`.
7. **Honest close:** Open Blind spots and explain that Copilot Studio has
   detective-only coverage and unscanned personal/default environments.

## Acceptance checklist

- [ ] All six services report healthy through `npm run demo:verify`.
- [ ] Discovery populates the Estate and Findings views.
- [ ] An unauthorised tool call is denied and has linked evidence.
- [ ] Known and unknown telemetry spans are both visible with the correct tags.
- [ ] The audit query returns evidence with a coverage caveat.
- [ ] Evidence export has a SHA-256 digest and the Bedrock chain verifies.
- [ ] Two people who did not build the system can perform the flow independently.

## Recovery

If the stack is stale, stop it, then run `docker compose down` and start again.
Do not remove the named Postgres volume unless you intend to reset the demo data.
