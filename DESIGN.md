<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# DX-Desk user interface design direction (#83)

Status: **proposal, pending team approval**. Applies to `apps/web` and `apps/device-request`.

DX-Desk is an internal tool used all day: it favours fast reading, moderate information density and consistency.
No decoration that carries no information.

## Colour

- Every colour goes through tokens in `src/index.css` and the Tailwind theme (`apps/web/tailwind.config.js`,
  the `@theme` block of the device app). Components use classes such as `text-content-muted`,
  `border-edge-subtle`, `text-primary-ink`; never write `[var(--color-...)]` or raw colour codes.
- Both apps share the same light and dark semantic token block; `npm run check` compares them.

| Group | Tokens | Used for |
|---|---|---|
| Background, surface | `background`, `surface`, `surface-muted`, `surface-warm`, `surface-sidebar` | App background, panels, table headers |
| Text | `content`, `content-muted`, `content-subtle` | Main text, secondary text, metadata |
| Border | `edge`, `edge-subtle`, `edge-strong`, `edge-control` | Panels, dividers, inputs |
| Primary | `primary`, `primary-tint`, `primary-border`, `primary-ink`, `primary-text` | Primary buttons, links, selected items |
| Status | `status-<kind>`, `-bg`, `-border`, `-solid` | Status labels, dots, bars |
| Solid fill | `action-success`, `action-danger`, `action-warning`, `action-pending` | **Backgrounds carrying white text** |

`status-<kind>` is a **text colour**: in dark mode it is very light, so never use it as a background under white text.
A status always comes with text or an icon; it is never distinguished by colour alone.

Accent presets change the "Primary" group. Custom colours typed in by users are not guaranteed to have enough contrast.

## Typography

- Web: Be Vietnam Pro (self-hosted) with system fonts as fallback. Device app: system fonts.
- Scale: page title 24/600 (`dx-page-title`), section title 16/600 (`dx-section-title`), body 14,
  metadata 12–13 (`dx-meta`). Body text is never smaller than 12 px; 11 px is only for existing short secondary
  labels.
- Numbers compared in columns use `tabular-nums`.

## Spacing and density

4 px scale (`--space-*`, Tailwind's default scale). Touch targets are at least 44 px below the `lg` breakpoint;
on wide screens they may shrink to 32–40 px.

## Corner radius

| Level | Used for |
|---|---|
| `rounded-xs`, `rounded-sm` | Labels, badges, counters |
| `rounded`, `rounded-md` | Buttons, inputs |
| `rounded-lg` | Panels, cards, dialogs, chat bubbles |
| `rounded-full` | **Only** circles (avatars, dots, progress step buttons, spinners) and progress bars |

Never use `rounded-2xl` or `rounded-3xl`. UI presets (`clear`, `classic`, `modern`) may change the radius token
values.

## Shadows

Cards and panels use **borders**, not shadows. There are only two levels:

| Token | Used for |
|---|---|
| `shadow-raised` | Drop-down menus, bottom sticky action bars |
| `shadow-overlay` | Dialogs, drawers, floating notifications |

No gradients, frosted-glass effects (`backdrop-blur`) or cards that lift on hover.

## Icons

Use icons only when they carry information (action type, status, a robot icon for AI-assistant authorship).
No "sparkle" icons. Icon-only buttons must have an accessible name; decorative icons get `aria-hidden`.

## Checks

| Check | Command | Scope |
|---|---|---|
| Shared tokens, no forbidden styles | `npm run check --prefix tools/testing` | Source of both apps |
| AA contrast, horizontal scroll, unnamed buttons | `npm run ui-audit --prefix tools/testing` | Fixture data: every route, light/dark, 1440×1000, 375×812, 812×375, 10 accent presets on 4 pages |

These tools do **not** replace keyboard testing, screen readers, the contrast of borders and icons,
hover/focus states, or a review on a real stack.
