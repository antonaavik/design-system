# Button

Starts an action, such as saving a form or opening a dialog. For moving to another page, use a link.

The component on this page shows how the Button looks. This spec covers what the picture cannot: when to use each type, how it behaves, and what the code must do.

## Types

| **Type** | **Use it for** |
|---|---|
| `primary` | The main action. Use one per view or dialog. |
| `secondary` | Other actions next to the main one. |
| `tertiary` | Low-key actions, such as Cancel or Show more. |
| `destructive` | Actions that delete or cannot be undone. |

## Sizes

| **Size** | **Use it for** |
|---|---|
| `medium` | Forms, dialogs and main actions. This is the default. |
| `small` | Tables, toolbars and other dense areas. |

Use one size within a group of Buttons.

## Colours

All colours are Semantic variables, so the Button follows the brand and theme by itself.

| **Type** | **Part** | **Default** | **Hover** | **Pressed** | **Disabled** |
|---|---|---|---|---|---|
| `primary` | Fill | `accent/default` | `accent/hover` | `accent/pressed` | `bg/disabled` |
| `primary` | Text | `text/on-solid` | `text/on-solid` | `text/on-solid` | `text/disabled` |
| `secondary` | Fill | None | `bg/hover` | `bg/pressed` | `bg/disabled` |
| `secondary` | Outline | `border/strong` | `border/strong` | `border/strong` | None |
| `secondary` | Text | `text/default` | `text/default` | `text/default` | `text/disabled` |
| `tertiary` | Fill | None | `bg/hover` | `bg/pressed` | None |
| `tertiary` | Text | `text/default` | `text/default` | `text/default` | `text/disabled` |
| `destructive` | Fill | `danger/solid` | `danger/solid-hover` | `danger/solid-pressed` | `bg/disabled` |
| `destructive` | Text | `text/on-solid` | `text/on-solid` | `text/on-solid` | `text/disabled` |

Focus adds a ring in `border/focus` and changes no colours. A focused Button that is hovered or pressed uses the hover or pressed colours and keeps the ring.

## Size and spacing

| **Property** | **medium** | **small** |
|---|---|---|
| Minimum height | `size/touch-min` | `size/control-sm` |
| Left and right padding | `padding/control` | `padding/control-sm` |
| Top and bottom padding | `padding/control-y` | `padding/control-sm-y` |
| Corners | `radius/control` | `radius/control-sm` |
| Text size | `font-size/control` | `font-size/control-sm` |
| Line height | `line-height/control` | `line-height/control-sm` |

The same in both sizes:

- **Font:** Inter Semi Bold.
- **Outline (****`secondary`****):** 1 px, inside. It must not make the Button wider.
- **Focus ring:** 2 px, with a 2 px gap outside the Button.

The Button sets no width of its own. It is as wide as its label unless the layout stretches it, and never wider than its container. The label is centred. The size does not change between states.

## Behaviour

- **Hover and pressed** come from the browser. Hover applies only on devices that can hover.
- **Focus** shows for keyboard use, not after a mouse click.
- **Disabled** Buttons do not react to hover.

## Label

- Say what happens, starting with a verb: Save changes, not OK.
- Use sentence case.
- The label always stays on one line. If it does not fit, it ends with an ellipsis (…) and never wraps.
- Keep it short, so the ellipsis is a last resort. A shortened label is a problem to fix in the product, with a shorter label or more room. The Button does not show a tooltip for it.

## Accessibility

| **Topic** | **Rule** |
|---|---|
| Element | Use a native `<button>`, so screen readers and keyboards work without extra code. |
| Name | Screen readers read the visible label. If `aria-label` is used, it must include the visible label. |
| Keyboard | Tab reaches the Button. Enter and Space activate it. |
| Focus | The ring always shows for keyboard users, with at least 3:1 contrast against the page. Draw it as an outline, not a shadow. |
| Contrast | Label text is at least 4.5:1 in every state except disabled. |
| Touch size | `medium` is at least `size/touch-min` high in every brand. `small` looks smaller, but on touch screens the area that reacts to a tap is also at least `size/touch-min` high. Leave enough space around small Buttons so these areas do not overlap. |
| Meaning | Colour is never the only signal. A destructive label says what will happen: Delete account, not Confirm. |
| Disabled | Cannot be focused or activated. Explain nearby why the action is not available. In forms, prefer keeping the Button enabled and showing what is missing. |
| Large text | The height is a minimum, not fixed, so the Button grows with the text. Leave enough room for the whole label to show at 200% text size. |
| High contrast mode | The edge of the Button and the focus ring stay visible when the system replaces the colours. |
|   |   |

## React

```tsx
<Button variant="primary" onClick={save}>Save changes</Button>
```

| **Prop** | **Values** | **Default** |
|---|---|---|
| `variant` | `primary`, `secondary`, `tertiary`, `destructive` | `primary` |
| `size` | `medium`, `small` | `medium` |
| `type` | `button`, `submit`, `reset` | `button` |
| `disabled` | `true`, `false` | `false` |
| `children` | The label | Required |

- Pass on all other button attributes and the ref to the `<button>`.
- Hover, pressed and focus are states in Figma, but not props in code.
- Use the CSS variables from `css/tokens.css`, such as `--accent-default`. No raw colours, and no `--brand-` or `--primitives-` names.

## Done when

- [ ] All four types and both sizes match the component in Figma, in every state.
- [ ] It looks right in every brand and theme, with no brand or theme code in the component.
- [ ] It works with the keyboard, and the focus ring is visible.
- [ ] Text contrast is at least 4.5:1 in every state except disabled.
- [ ] `medium` is at least as high as `size/touch-min` in every brand. On touch screens, so is the tap area of `small`.
- [ ] A screen reader reads the label and says it is a button.
- [ ] A label that does not fit stays on one line and ends with an ellipsis. Screen readers still read all of it.
- [ ] With text enlarged to 200%, the Button grows and the letters are not cut off at the top or bottom.
- [ ] In high contrast mode, the edge and the focus ring are visible.

## Not included yet

- Icons
- Loading state
