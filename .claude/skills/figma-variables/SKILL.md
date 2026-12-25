---
name: figma-variables
description: Read, check, add, edit, rename or delete Figma variables (design tokens for colour, spacing and radius) in the Design-System file. Use for any request about Figma variables, tokens, brand colours, light/dark values or variable aliases in this project, including questions about their current values.
---

# Figma variables

Figma is the source of truth, and designers edit the same file. Always start from a fresh read, never from an earlier copy or from memory.

Read `rules.md` before proposing a change. Paths below are relative to this skill; `figma/` is the working folder at the project root. The Figma file key is in `CLAUDE.md`.

Load the Figma connector's `figma-use` skill, and call `create_session`, before the first `use_figma` call.

## Read

1. Run `scripts/figma/read.js` through `use_figma`, unchanged except `PAGE`. Start at 0 and repeat until you have all `pages`.
2. Save each result exactly as returned to `figma/page-N.json`.
3. `node scripts/merge.mjs figma/live.json figma/page-*.json`. On a checksum error, save the page again. Do not edit around it.
4. `node scripts/verify.mjs figma/live.json` and report any problems. An empty or partly built file will report missing collections.

For a question or a check, stop here.

## Change

1. Read, as above.
2. Copy `figma/live.json` to `figma/draft.json` and edit the draft. It is the full desired state: keep each `id`, change `name` to rename, leave `id` out for new variables, remove an entry to delete it. When renaming, also update the aliases that point to the old name. Aliases look like `{Brand.primary/600}`.
   - If `figma/draft.json` already exists, ask before replacing it. It may be waiting for approval.
3. `node scripts/plan.mjs figma/live.json figma/draft.json figma/plan`. It refuses drafts that break the rules. Fix the draft, never the rules, unless the user decides to change a rule.
4. Show the user what will change and wait for a clear yes. A request to change something is not approval of the exact list, unless the request already stated every value.
5. Run each `figma/plan/plan-N.js` through `use_figma` in order, copied exactly.
6. Read again, verify, and run `plan.mjs` against the draft once more. It must say "No changes". Report the result, then delete the draft.

If a plan script fails, or says Figma changed, do not rerun it. Read again and make a new plan. The new plan contains only what is still missing.

## Delete

`plan.mjs` stops on deletions until it gets `--allow-delete`. Before using it:

1. Run `scripts/figma/usage.js` with the variable IDs, once per page.
2. Show the user what uses each variable, and say that other Figma files cannot be checked.
3. If it is in use, propose a replacement and move the uses first. Delete only after explicit approval.

## By hand in Figma

Renaming or deleting collections, removing or renaming modes, and publishing the library. More than one mode per collection depends on the Figma plan. If adding a mode fails, tell the user rather than changing the structure.

## After changing the scripts or rules

The rules and checks are in `variables/` at the project root, shared with the Figma plugin and the Tokens check on GitHub. Run `npm test`, then `npm run build:plugin`.

## Sending to code

This skill only changes Figma. To bring changes into code, the user runs the "Send to Code" plugin in Figma. Claude cannot run it. Never write `tokens/` or `css/tokens.css` directly.
