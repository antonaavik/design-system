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

## Variables: from Figma to code

1. The "Send to Code" plugin (`figma-plugin/`) checks the variables and opens or updates a GitHub PR. No AI.
2. The PR changes `tokens/`, in the Design Tokens format (2025.10), and `css/tokens.css`, made from it. Never edit those files by hand. The Tokens check on GitHub fails if they do not match.

`variables/` holds the rules and conversions shared by the plugin, the `figma-variables` skill and the Tokens check. Only its `scripts/` and `tests/` may use Node APIs, because the plugin bundles the rest. After changing it, run `npm test` and `npm run build:plugin`. If the change affects the CSS, also run `npm run build:css` and commit the result.

## Components

Status: sending a component from Figma to a GitHub issue is built (`figma-plugin/src/components/`). The setup for component code (React, Storybook, linters, browser tests, `npm run verify`) and the local factory (`factory/`) are built too. The rest is planned. The Button is the first component the agent builds. Once a person approves it, it is the example for every later component.

### Where the truth lives

| What | Source of truth | In code |
| --- | --- | --- |
| Colours, sizes, spacing | Figma variables | `tokens/`, `css/tokens.css` |
| How it looks | Figma component | CSS that matches it |
| When to use it, behaviour, accessibility, props | Figma spec, on the component's page | `spec.md`, an exact copy |
| How it works inside | React code | The code itself |

- Never edit `spec.md` by hand. Change the spec in Figma and send it again.
- If the spec and the Figma component disagree, stop and say so. Do not choose one.

### Structure

One folder per component:

```
components/button/
  spec.md             copy of the Figma spec
  button.tsx          React and TypeScript
  button.module.css   CSS Modules
  button.test.tsx     tests in a real browser
  button.stories.tsx  Storybook
  button.figma.ts     Code Connect
```

- Use only the Semantic and Layout names from `css/tokens.css`, such as `--accent-default`. No raw colours or sizes where a variable exists, and no `--brand-` or `--primitives-` names.
- Start from the native HTML element. Use a UI library only where the browser does not handle the behaviour, such as menus and dialogs.
- No brand or theme code in a component.
- Several apps use the components, so they ship as one npm package together with the CSS.

### From Figma to code

1. In Figma, the designer selects the component, clicks Send to Code and pastes its spec. Plugins cannot read Figma specs, but pasting keeps the Markdown intact. If Figma adds [read access for plugins](https://forum.figma.com/suggest-a-feature-11/plugin-api-read-access-to-figma-specs-content-61270), drop the paste step.
2. The plugin checks, without AI, that the spec is for this component, has every section and names the variables the component uses, that the component uses only Semantic and Layout variables, and that those are already in `main`.
3. It creates a GitHub issue with the `agent` label, the full spec and a link to the component.
4. The agent builds the component and opens a PR. A script, not the agent, copies the spec from the issue into `spec.md`. The agent cannot open Figma, so the issue must hold all it needs.
5. Checks run, and a person reviews and merges.

### The factory

`npm run factory` does step 4 on this computer. It waits for new issues with the `agent` label and builds them one at a time, until you stop it with Ctrl+C. `npm run factory -- <issue number>` builds one issue now. `factory/factory.yaml` describes it in the [Open Factory Spec](https://github.com/warpdotdev/open-factory-spec) format, and `factory/runtime/` runs it.

- Stages: prepare, build, verify, review, deliver. Prepare, verify and deliver are scripts. Build and review are agents, with their instructions in `factory/workers/`.
- Agents only have file tools, in their own copy of the repository. They have no terminal, web access, GitHub or Figma. Keep it that way: scripts run every command.
- Only the component's `.tsx`, `.ts` and `.css` files leave the agent's copy, to a clean copy that is checked and sent.
- After 4 build rounds, or when the builder has a question, the run stops and sends nothing. To answer a question, change the spec or component in Figma, send it again and rerun.
- It reads `main` on GitHub, so push changes to the setup or `CLAUDE.md` before running it.
- Runs are kept in `~/.design-system-factory/`.
- `factory/runtime/display/` only shows what happens. `npm run factory -- --demo` shows the picture without agents or GitHub, and `--plain` prints simple lines instead.
- An issue is built once, and again only when its text changes. To retry a failed one, give its number.
- Not built yet: changing a pull request after review comments.

### Commands

- `npm run verify`: every check in the repo. Run it before calling work done. `npm run verify components` runs only the component checks.
- `npm run factory`: waits for component issues, builds them and opens pull requests.
- `npm run storybook`: opens Storybook, with a switch for brand and theme.

Setup code lives in `.storybook/` and `tooling/`. `tooling/lint.test.mjs` proves that the linters catch bad code. Add a case there when you add a lint rule. ESLint stays on 9 and TypeScript on 6 until `eslint-plugin-jsx-a11y` and `typescript-eslint` support newer versions.

### Checks

- Figma, by the plugin: raw colours and sizes, missing spec sections.
- Component code, by linters: accessibility mistakes, raw colours, Brand or Primitives names.
- Component in a browser, by tests: every story is checked for accessibility, including contrast and labels, in each brand and theme. Keyboard focus and tap size need tests in `<name>.test.tsx`.
- Product apps, by shared lint rules: plain HTML elements where a component exists, raw colours, accessibility mistakes.
- Product screens, by a design review: text that does not fit, such as a Button label cut off with an ellipsis. Check the design in Figma, and the running app with real text and at 200% text size. Components do not work around it, for example with a tooltip.
- Linters do not cover all of accessibility. A person checks that labels are clear and screen readers make sense.

### For product teams

- The Figma file is published as a library. Each component's description says when to use it.
- Guidelines files in the library tell Figma's own agent how to combine components. They do not reach other agents, so the npm package carries the same rules.
- Code Connect shows the React code in Figma.

## Keeping features separate

- Each feature has its own folder, tests and GitHub check. Variables are the first: `variables/`, `figma-plugin/src/variables/`, `npm run test:variables` and the Tokens check. Component code has `components/`, `npm run verify components` and the Components check.
- A feature does not import from another feature. The one exception: component code may read the variables rules, since components are built from variables.
- The plugin and the skill may use a feature's folder. A feature's folder never imports from them, and they never import from each other.
- Code used by two features moves to a shared place, such as `figma-plugin/src/shared/`, which knows nothing about any feature. Move it when the second feature needs it, not before.
- Name each GitHub check after what it checks, and run it only when files it depends on change.
