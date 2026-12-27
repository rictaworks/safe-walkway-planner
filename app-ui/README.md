# app-ui: Safe Walkway Planner mock

Static HTML mock of every screen in `instructions.md` section 10.1, built on the VELIORA IMPACT design system plus the tokens this app adds. Open any file in a browser; there is no build step and no script. All data is the fictional sample site from section 11.2 (a 40 m segment, 2.4 m sidewalk, hoarding, blocks and a tree pit).

The same design is on a Claude design canvas (private to the owner): https://claude.ai/artifact/VDDTWwXAfkRdsMA9AuBhVJ

## Screens

| File | Screen | URL in the app |
|---|---|---|
| `index.html` | Demo Home: sample site plan, key figures, role switch, End demo | `/` |
| `plan-site.html` | Planner: site, segment, building and overhead, pedestrians, detour (P-01 to P-06) | `/plan/site` |
| `plan-occupancy.html` | Planner: occupancies on the plan and as numbers (P-03) | `/plan/occupancy` |
| `plan-evaluate.html` | Planner: routes A, B, D, route diagram, measures, signs, submit (P-07 to P-11) | `/plan/evaluate` |
| `review.html` | Reviewer: submitted plan, diagram, measures, approve or return (R-01 to R-03) | `/review` |
| `inspect.html` | Inspector: today's check with Good and Bad buttons, measured width, result, record fix (F-01 to F-04, F-06) | `/inspect` |
| `inspect-history.html` | Inspector: last result of each day, closed and not-inspected counts (F-05) | `/inspect/history` |
| `notice.html` | Notice for pedestrians, light theme: where to walk and today's status (W-01 to W-04) | `/n/{markerId}` |
| `notice-dark.html` | Notice in the dark theme (for sites open at night) | `/n/{markerId}` |
| `notice-states.html` | Notice states: fix today, closed with detour, closed with staff only, not inspected, works finished | `/n/{markerId}` |
| `settings.html` | Criteria set, editable for the session | `/settings` |
| `about.html` | Purpose, what it does not replace, daily reset, fictional data | `/about` |
| `tokens.html` | Palette, both themes, status colours, plan legend, type | none |

## Tokens

- `tokens.css`: the source palette (`--palette-*`), what this app adds (`--swp-*`) and role tokens for `[data-theme="light"]` and `[data-theme="dark"]`. Mock pages use these variables.
- `tokens.json`: design tokens exported from the source design system (dark theme only, as in the source template).
- Planner, reviewer, inspector and the daytime notice use the light theme. Demo Home and the notice at night use the dark theme.
- Every text pair is 4.5:1 or more on its background in both themes. Ratios are in `tokens.css` and `tokens.html`. The orange accent is a fill on light backgrounds; as text it uses `--swp-orange-text`.
- Status always comes with a word and a symbol, never colour alone: Passable (✓), Fix today (!), Closed (✕), Not inspected (?, dashed border).
- The plan drawing tells things apart by line type and symbol as well as colour: solid fill for hoarding, hatch for blocks, dotted outline for existing obstacles, tint with arrow marks for the walkway, a thick line with ticks for the traffic fence, cross hatch for overhead protection (dashed edge while it is not in the plan), long dashes for the protection reach, and square symbols for signs.
- On the notice page, where to walk and today's status each take at least a third of the screen height (290 px on an 844 px phone) and use text and symbols only.

## Notes for implementation

- Symbols in the mock are text characters and inline SVG placeholders. The app uses Font Awesome bundled locally.
- UI wording in the mock is draft. Final strings go in `src/i18n/en.json` and are written by Gemini, as the development rules say.
- The plan drawing is a static SVG of the sample site. The app draws it in the Worker from the site data (section 9.2).
- The mock does not touch `src/`.
