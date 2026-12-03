<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# DX-Desk user interface design direction (#83)

Status: **proposal, pending team approval**. Applies to `apps/web` and `apps/device-request`.
The reasons for the new token system and for removing presets are in [ADR 0012](docs/adr/0012-he-token-giao-dien-doanh-nghiep.md).

DX-Desk is an internal tool used all day: it favours fast reading, moderate information density and consistency.
No decoration that carries no information.

## Colour

- Every colour goes through tokens in `src/styles/tokens.css` and the Tailwind theme (`tailwind.config.js`).
  Components use classes such as `text-content-muted`, `border-edge-subtle`, `text-primary-ink`; never write
  `[var(--color-...)]` or raw colour codes.
- Both apps share **one** `tokens.css` file and **one** `tailwind.config.js` (identical copies);
  `npm run check` compares them. When you change one, copy the whole file to the other app.
- `tokens.css` has three layers: base values (colours, font sizes, spacing, radii), semantic tokens for light and
  dark mode (same names, so components need no `dark:` variants), and component tokens (buttons, inputs, tables,
  stepper, kanban). Components only use the semantic layer through Tailwind classes.

| Group | Tokens | Used for |
|---|---|---|
| Background, surface | `background`, `surface`, `surface-muted`, `surface-card`, `surface-hover`, `surface-sidebar` | App background, panels, table headers |
| Text | `content`, `content-muted`, `content-subtle` | Main text, secondary text, metadata |
| Border | `edge`, `edge-subtle`, `edge-strong`, `edge-control` | Panels, dividers, inputs |
| Primary | `primary`, `primary-hover`, `primary-active`, `primary-tint`, `primary-border`, `primary-text` | Primary buttons, selected items |
| Primary text | `primary-ink` | Links, primary-coloured text/icons on a normal background (dark mode: a light blue with enough contrast) |
| Interaction | `state-hover`, `state-selected`, `state-selected-edge`, `state-disabled-bg`, `state-disabled-text`, `ring` | Hover, selected rows, disabled controls, focus ring |
| Status | `status-<kind>`, `-bg`, `-border`, `-solid` (`success`, `warning`, `danger`, `info`, `pending`, `neutral`) | Status labels, dots, bars |
| Text on solid fill | `on-status` | Text/icons placed on `bg-status-*` or `bg-status-*-solid` |

`status-<kind>` is a **text colour**: in dark mode it is very light. When it is used as a solid background (step dots,
confirm buttons), the text on top must be `text-on-status` (white in light mode, dark in dark mode), not
`text-white`. A status always comes with text or an icon; it is never distinguished by colour alone.

The primary colour is fixed (enterprise blue `#2563eb`); users only choose **light** or **dark**
(following the operating system by default, stored under the `dx-desk-theme` key shared by both apps). Choices stored
in the old format (`{ mode, accent, ... }`) are still read; only light/dark is kept.

## Typography

- Both apps: Be Vietnam Pro (self-hosted) with system fonts as fallback (`--font-sans`).
- Scale: page title 24/600 (`dx-page-title`), section title 16/600 (`dx-section-title`), body 14,
  metadata 12–13 (`dx-meta`). Body text is never smaller than 12 px; 11 px is only for existing short secondary
  labels.
- Numbers compared in columns use `tabular-nums`.

## Spacing and density

4 px scale (`--space-*`, Tailwind's default scale). Touch targets are at least 44 px below the `lg` breakpoint;
on wide screens they may shrink to 32–40 px.

Flexible items in a row (`flex-1`) that contain text must have `min-w-0` so the text wraps instead of widening the
page. A separate horizontal scroll area (the tab strip) must be `relative` so `sr-only` labels inside it are not
positioned against the whole page.

## Corner radius

| Level | Used for |
|---|---|
| `rounded-xs`, `rounded-sm` | Labels, badges, counters |
| `rounded`, `rounded-md` | Buttons, inputs |
| `rounded-lg` | Panels, cards, dialogs, chat bubbles |
| `rounded-full` | **Only** circles (avatars, dots, progress step buttons, spinners) and progress bars |

Never use `rounded-2xl` or `rounded-3xl`. Radius values are fixed (4/6/8 px); there are no presets.

## Shadows

Cards and panels use **borders**, not shadows. There are only two levels, defined separately for light and dark:

| Token | Used for |
|---|---|
| `shadow-raised` | Drop-down menus, bottom sticky action bars (even shadow on all four sides) |
| `shadow-overlay` | Dialogs, drawers, floating notifications, the "skip to content" link when shown |

No gradients, frosted-glass effects (`backdrop-blur`) or cards that lift on hover.

## Icons

Use icons only when they carry information (action type, status, a robot icon for AI-assistant authorship).
No "sparkle" icons. Icon-only buttons must have an accessible name; decorative icons get `aria-hidden`.

## Checks

| Check | Command | Scope |
|---|---|---|
| Identical tokens and Tailwind config, no forbidden styles, shadow tokens for both light and dark | `npm run check --prefix tools/testing` | Source of both apps |
| AA contrast, horizontal scroll, unnamed buttons | `npm run ui-audit --prefix tools/testing` | Fixture data: every route, light/dark, 1440×1000, 375×812, 812×375 |
| No horizontal scroll on the queue and approval pages | `node tools/testing/week4-browser.mjs` | Real stack, 375×812 and 812×375 |

These tools do **not** replace keyboard testing, screen readers, the contrast of borders and icons,
hover/focus states, or a review on a real stack.
