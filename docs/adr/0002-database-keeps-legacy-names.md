---
status: accepted
---

# Database keeps its legacy names; code and screens use the glossary

Some database tables and columns predate the glossary: `hermes_conversations` and `hermes_user_context` (Fixer), `proposal_pages` (Customer Page), `client_*` columns, `time_entries` (Shifts). We keep those names for now and use the glossary words in code and on screen. Renaming a table means changing every reader at the same moment, including the Fixer VPS, import scripts and stored functions, and that risk buys nothing users can see. Decided by August, 2026-12-09, as part of the codebase cleanup.

## Consequences

- When a database name and a glossary term differ, translate at the data layer; do not let the legacy name spread into new code or UI text.
- The `/api/hermes/*` routes and the `HERMES_*` environment variables are external contracts with the VPS, and keep their names on the same grounds.
- August wants to revisit this later. Renaming would be its own coordinated project, one table at a time, with the VPS updated in the same release.
