# 0012. Shared UI token system and removal of customisation presets

- Status: Proposed (awaiting team approval together with [DESIGN.md](../../DESIGN.md))
- Date: 02/12/2026
- Recorded by: TV1 (platform)
- Plan code: #83 (UI design direction)

## Context

The first version of DESIGN.md (#83) described tokens living in each app's own `src/index.css`, compared only the
semantic token block between the two apps, and let users pick one of 10 accent colour presets plus three UI styles
(`clear`, `classic`, `modern`) that changed corner radii. The enterprise UI rework (branch
`feature/enterprise-ui-lockdown`) found that:

- Accent presets multiply the combinations whose contrast must be checked (10 colours × light/dark) without helping
  anyone handle tickets; colours typed in by users cannot be guaranteed to reach AA contrast.
- In dark mode the status text colours (`status-*`) are very light: used as a background under `text-white`, the
  text becomes unreadable.
- The two `index.css` files kept drifting apart outside the compared block (radii, typography, spacing).

## Decision

- One three-layer `src/styles/tokens.css` (base values → light/dark semantic tokens → component tokens), with an
  identical copy in `apps/web` and `apps/device-request`; the two apps' `tailwind.config.js` files are identical too.
  `tools/testing/check-config.mjs` compares both files.
- Remove accent presets and UI styles. Users only choose light or dark (following the operating system by default),
  stored under the `dx-desk-theme` key; old object-shaped values still have their `mode` part read.
- Add an `on-status` token for text on solid status backgrounds; drop `surface-warm` and the first version's
  `action-*` tokens (`on-status` together with `status-*-solid` replaces `action-*`).
- Two shadow tokens, `--shadow-raised` and `--shadow-overlay`, with separate light and dark values, mapped to
  `shadow-raised` and `shadow-overlay` in Tailwind.
- Keep the #83 bans (hand-written `[var(--color-…)]` colours, gradients, frosted glass, large radii, shadows other than
  the two tokens, sparkle icons) and check them in `npm run check`.

## Options considered

| Option | Pros | Cons | Conclusion |
|---|---|---|---|
| Keep accent presets and UI styles | Users choose for themselves | Many combinations to check for contrast; typed-in colours cannot guarantee AA; no benefit to the work | Rejected |
| Separate tokens in each app's `index.css`, compare one block | Few changes | The two apps still drift in the parts not compared | Rejected |
| One shared `tokens.css` and one shared Tailwind config | Both apps stay identical, checked by comparing whole files | A change must be copied to both files | **Chosen** |
| Allow `[var(--color-…)]` in components | Quick to write | Hand-written colours cannot be detected; theme classes with the same names already exist | Rejected |

## Result

- `npm run check --prefix tools/testing`: PASS for the shared token block and the #83 rule block.
- `npm run ui-audit --prefix tools/testing`: every route, light/dark, three screen sizes; no page scrolls
  horizontally any more after fixing the queue tab strip (`relative`) and the device stepper (`min-w-0`).

## Consequences

- Users who picked a different accent colour will see the default primary colour again; this must be recorded in the
  CHANGELOG.
- A new token must be added to both the light and the dark layer, then `tokens.css` copied to the other app.
- The user guide and screenshots in `docs/` need updating for the new UI.
