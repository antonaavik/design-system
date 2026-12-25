# Variable rules

This file explains the structure. `variables/rules.json` holds what may change: current mode names, contrast pairs and limits. Do not repeat those here.

## Checked by `variables/verify.mjs`

1. Semantic and Layout point to Brand, and Brand points to Primitives. No exceptions.
2. Only Primitives hold raw values.
3. Each collection varies by one thing only, and its modes are the options for it: Brand has one mode per brand, Semantic has one mode per theme. Primitives never vary, so they have a single mode. Layout has a single mode until spacing needs to vary by something other than brand, such as screen size.
4. Every variable has a value in every mode.
5. Names are lowercase `group/name` with hyphens. Semantic and Layout names describe purpose, not appearance: `accent/default`, not `green/button`.
6. Primitives and Brand have no scopes, which hides them from Figma's pickers. Semantic and Layout have specific scopes, never `ALL_SCOPES`.
7. Contrast pairs in `variables/rules.json` reach 4.5:1 for text and 3:1 for focus rings and input borders, in every brand and theme. Disabled text is exempt. A new text colour needs a pair.
8. The minimum touch size is met in every brand.

## Needs judgement

9. Add a Semantic or Layout variable only when no existing one covers the use.
10. No component-specific variables, such as `button/bg`, for now.
11. All brands choose from the same Primitives scales. No one-off sizes.

## For components (not checked by this skill)

12. Components use only Semantic and Layout variables, never Primitives or Brand.
13. Status is never shown by colour alone. Pair it with an icon or label.
14. Solid primary colour is for actions and selected states, not success or info messages.
15. Components use auto layout, and are checked in every brand and theme.
