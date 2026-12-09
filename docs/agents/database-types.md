# Database types

`src/types/database.ts` describes every table, view and function in the live Supabase `public`
schema. It is generated, never edited by hand. The Supabase clients in `src/lib/supabase/` are
typed with it, so a query against a missing table or column, or a write with the wrong field,
fails `npx tsc` instead of failing in production.

**Regenerate after every migration**, in the same commit:

- From Claude Code: call the Supabase MCP tool `generate_typescript_types`, and write its `types`
  string into `src/types/database.ts` below the two header comment lines.
- Then run `npx tsc --noEmit -p .` and fix what it reports.

Use the helpers it exports rather than restating a table's shape:
`Tables<'jobs'>` (a row), `TablesInsert<'jobs'>`, `TablesUpdate<'jobs'>`.
Hand-written types in `src/types/index.ts` add what the database cannot say (for example a
status column's allowed values); derive them from `Tables<...>` where you can.
