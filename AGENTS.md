<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## A feature isn't done until Fixer knows about it

Fixer (the in-app AI) learns what BuildOS can do only from `src/lib/fixer/guide.ts`, served live by the `get_buildos_guide` tool. When you add or change a feature:
- Add or update its guide entry: what it is, its pages, and what Fixer can read or do there. Use `GLOSSARY.md` words.
- Add a dated line to `whatsNew` for anything a user would notice.
- If Fixer should act on it, add a tool in `src/lib/fixer/tools/` and name it in the entry.

`npm run build` runs `src/lib/fixer/guide.test.ts` first: a page under `src/app` with no guide entry, or an entry naming a page that is gone, fails the build. `navigate_to`'s page list is derived from the guide, so never hand-edit it.

## GitHub Commit Workflow

Use the GitHub plugin for all repository commits and pushes.

Do not rely on local `git push` or GitHub CLI authentication in this workspace. The local Codex sandbox may block writes to `.git` and may not have GitHub credentials available.

When the user asks to commit or push:
1. Inspect local changes.
2. Confirm no secrets or generated artifacts are included.
3. Use the GitHub plugin to create or update files in `maptap123/BuildOS`.
4. Create the commit through the GitHub plugin.
5. Report the GitHub commit URL.

Repository: https://github.com/maptap123/BuildOS

Never ask the user to run terminal commands for GitHub pushing unless the GitHub plugin is unavailable.
