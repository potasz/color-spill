# Color Spill - Agent Instructions

## Project Overview

Static HTML/JavaScript flood-fill puzzle game. Pick a color and the
connected region growing from the top-left corner recolors; the goal is
to make the whole board one color in as few moves as possible.

No build system, no dependencies, no tests, no backend.

## Run / Develop

Open `src/index.html` directly in a browser — no server required.
Script load order in `index.html`: `js/theme.js`, then `js/board.js`,
then `js/main.js`. Plain classic scripts (no modules, no `fetch()`),
so it also works from `file://` or any static host.

Optional local server (e.g. for phone testing over Wi-Fi):

```bash
cd src && python3 -m http.server 8000
```

## Structure

- `src/index.html` — UI markup: difficulty selector, canvas, color
  palette, actions, settings panel, in-page confirm dialog. Inline
  `<head>` script applies the saved/system theme before first paint.
- `src/favicon.svg`, `src/manifest.json`, `src/icons/` — favicon and
  PWA install assets (192/512 PNGs, 180px apple-touch-icon). No
  service worker: installability needs only the manifest + icons.
- `src/css/style.css` — All styles, `--color-*` palette variables,
  light/dark (`[data-theme]`), responsive breakpoints, win animation,
  `prefers-reduced-motion` handling.
- `src/js/board.js` — Pure, DOM-free board logic. Exposes
  `window.ColorSpillBoard` (plus a `module.exports` guard). See below.
- `src/js/main.js` — Game state, spill/undo/win logic, canvas rendering
  and animations, persistence, and all UI event wiring.
- `src/js/theme.js` — Settings panel, light/dark theme, and board
  palette (standard / colorblind-friendly) handling.

## Game Model

Difficulties are configured in `DIFFICULTIES` in `main.js`:

| Difficulty | Grid | Colors | Greedy-estimate range |
|---|---|---|---|
| Easy | 10×10 | 4 | 10–14 moves |
| Medium (default) | 15×15 | 5 | 20–26 moves |
| Hard | 20×20 | 6 | 36–45 moves |

Colors are strings (`red`, `green`, `blue`, `yellow`, `purple`,
`turquoise`); each difficulty uses the first *K* of that list and the
palette hides the rest. The board is `table[row][col]` (plus
`startTable` for Restart). Win condition: `isReady()` — every cell
equals `table[0][0]`.

## Board Generation (`board.js`)

`generateBoard()` fills cells uniformly at random and rejection-samples
until `estimateGreedyMoves()` — repeatedly spilling the color that
expands the top-left region most — lands in the difficulty's range.
Any board is solvable, so no reverse construction is needed. Helpers:
`floodRegion(board, width, height, fromColor)` (iterative stack from
`(0, 0)`), `recolorRegion()`, and seeded `mulberry32()` RNG.

## Spill Pipeline (`main.js`)

`spill()` → `startAnimatedSpill()` → `finishAnimatedSpill()` →
`commitSpill()`. `commitSpill()` is the single choke point: it records
undo history, recolors, saves the game, drains a queued `pendingSpill`,
and checks the win. Spills clicked mid-animation queue as one
`pendingSpill`. `spillGeneration` cancels stale `requestAnimationFrame`
loops when a restart/difficulty change happens mid-animation.
`prefers-reduced-motion` commits instantly. Animations are factories
(`ripple`, `border` — default, `flash`, `pop`, `off`) producing
per-cell transitions; the canvas is sized HiDPI-aware from
`getBoundingClientRect()` on load, resize, and orientation change.

## Undo & Persistence

Undo is delta history, recorded only in `commitSpill()`:
`{ cells, fromColor, toColor }`. Blocked while a spill animates,
allowed after a win (stored best is kept).

All state lives in `localStorage` under `color-spill-*` keys:

- `color-spill-theme`, `color-spill-theme-auto` — theme + follow system
- `color-spill-palette` — board palette: `standard` or `colorblind`
  (Okabe–Ito). Orthogonal to theme via `data-palette`; the board stores
  color names only, so saves are palette-independent.
- `color-spill-difficulty` — validated against `DIFFICULTIES`
- `color-spill-animation` — animation choice
- `color-spill-best-<difficulty>` — fewest-steps best per difficulty
- `color-spill-save` — versioned (currently `1`) JSON:
  `{ version, difficulty, table, startTable, stepCounter, undoHistory }`,
  written on commit/undo/init/restart, validated on restore (malformed
  history entries are dropped, not fatal), cleared on a win.

## Analytics

Umami Cloud (cookie-free). The tracker script lives in `src/index.html`
(`data-website-id` is a public identifier, not a secret — dashboard
credentials/API tokens must never be committed or put in client code).
Custom events go through the guarded `trackEvent(name, data)` helper in
`main.js` only — never call `window.umami.track` directly, and never
track clicks: fire on committed actions only (after confirm dialogs
resolve, on the successful path). Property values are strings, numbers,
or booleans only; no board contents or personal data.

- `game_won` — `commitSpill()`: `difficulty`, `steps`, `new_best`
- `game_started` — New Game button only (not initial load/restore): `difficulty`
- `game_restarted` — confirmed Restart only: `difficulty`, `steps` (pre-restart)
- `undo_used` — successful `undo()`: `difficulty`, `steps` (after decrement)
- `difficulty_changed` — confirmed/step-0/win switch: `from`, `to`
- `animation_changed` — `handleAnimationClick()`: `animation` (resolved name)
- `palette_changed` — `setPalette()` in `theme.js` via `palettechange`
  event: `palette` (resolved name; init-time dispatch precedes the
  `main.js` listener, so only user switches are tracked)

## Conventions

- No `window.confirm()` — use the in-page `alertdialog` (skipped at
  step 0 or after a win).
- Settings/difficulty/animation controls follow the radio-group
  pattern: `role="radio"`, `aria-checked`, roving `tabindex`.

## No Commands Exist

- No lint, typecheck, test, or build scripts
- No `package.json`, no `node_modules`
- No CI/CD configuration
