# Design System

One design system shared by several brands, each with several themes. The current ones are listed in `.claude/skills/figma-variables/rules.json`; the brands there are examples, not final. It is designed in Figma and brought into code from there.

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
- Code token format and folder structure

## Planned, not built

A Figma plugin with a "Send to Code" button. Variables: a script opens a GitHub PR, with no AI. Components: it creates a GitHub issue with the `agent` label, and an agent implements it.
