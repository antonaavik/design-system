# Design System

One design system shared by several brands, each with several themes. The current ones are listed in `variables/rules.json`; the brands there are examples, not final. It is designed in Figma and brought into code from there.

## Figma source

- File: https://www.figma.com/design/I484fEIdUAkZwDKauglkzT/Design-System
- File key: `I484fEIdUAkZwDKauglkzT`
- Access: the Figma MCP connector. If its tools are missing or return an access error, stop and say so. Never guess values or fill them in from memory.

## Rules

- Figma is the source of truth. Designers and Claude both edit it. Changes go from Figma to code, never the other way.
- Variables: Semantic and Layout point to Brand, and Brand points to Primitives. No exceptions.
- For any work with variables, use the `figma-variables` skill. Add, edit or delete them only when the user asks, and show the exact changes before writing.
- Do not change anything else in the Figma file unless the user asks for that change.
- The file has community libraries enabled (Material 3, Simple Design System, Apple UI kits). Do not use their variables or components unless asked.
- If something is missing or inconsistent in Figma, flag it instead of inventing a value.

## Not decided yet

Ask the user before generating code that depends on these:

- Target platform (React, plain CSS, iOS or other)

## From Figma to code

1. The "Send to Code" plugin (`figma-plugin/`) checks the variables and opens or updates a GitHub PR. No AI.
2. The PR changes `tokens/`, in the Design Tokens format (2025.10), and `css/tokens.css`, made from it. Never edit those files by hand. The Tokens check on GitHub fails if they do not match.
3. Components use only the Semantic and Layout names, such as `--accent-default`.

`variables/` holds the rules and conversions shared by the plugin, the `figma-variables` skill and the Tokens check. Only its `scripts/` and `tests/` may use Node APIs, because the plugin bundles the rest. After changing it, run `npm test` and `npm run build:plugin`. If the change affects the CSS, also run `npm run build:css` and commit the result.

Planned, not built: for components, the plugin creates a GitHub issue with the `agent` label, and an agent implements it.

## Keeping features separate

- Each feature has its own folder, tests and GitHub check. Variables are the first: `variables/`, `figma-plugin/src/variables/`, `npm run test:variables` and the Tokens check. Components will get their own.
- A feature does not import from another feature. The one exception: component code may read the variables rules, since components are built from variables.
- The plugin and the skill may use a feature's folder. A feature's folder never imports from them, and they never import from each other.
- Code used by two features moves to a shared place, such as `figma-plugin/src/shared/`, which knows nothing about any feature. Move it when the second feature needs it, not before.
- Name each GitHub check after what it checks, and run it only when files it depends on change.
