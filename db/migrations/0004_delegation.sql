-- Delegation: the human-authorization chain behind an agent action.
-- Ported verbatim from LLD §6.3 Listing 10.

CREATE TABLE delegation (
  delegation_id       uuid PRIMARY KEY,
  human_principal     text NOT NULL,
  agent_principal_id  uuid NOT NULL,
  scope               text[] NOT NULL,       -- narrowest set the task requires
  granted_at          timestamptz NOT NULL,
  not_after           timestamptz NOT NULL,  -- NOT NULL by design, no open-ended delegation
  parent_delegation   uuid REFERENCES delegation(delegation_id),
  evidence_ref        text NOT NULL
);

CREATE INDEX ON delegation (agent_principal_id);
CREATE INDEX ON delegation (parent_delegation) WHERE parent_delegation IS NOT NULL;
