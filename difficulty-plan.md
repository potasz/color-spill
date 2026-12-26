# Plan: reverse flood-fill generation + difficulty levels

## Decisions

1. **Default difficulty: Medium** (15×15, 5 colours, 20 reverse moves) when no saved preference exists.
2. **Visible difficulty selector above the board** — a segmented Easy / Medium / Hard control directly above the game card, not buried in Settings.
3. **Calibration targets** (greedy-solve length): Easy 8–14 moves, Medium 14–22 moves, Hard 22–35 moves.
4. **Extract `src/js/board.js`** as a pure, DOM-free module.

## Core idea

Stop generating boards cell-by-cell at random (`init()` in `src/js/main.js`). Instead, generate *backwards* from a solved board:

1. Start with every cell the same colour.
2. Apply `N` random spills from the top-left, exactly as the player would.
3. That final board is the puzzle — and the reverse of the `N` colours used is a guaranteed solution.

Difficulty becomes a tunable parameter set (grid size, colour count, number of reverse moves `N`) instead of luck. `N` is an upper bound on the optimal solution, so move counts are starting points to calibrate, not exact promises.

## Phase 1 — `src/js/board.js` + parameterise `main.js`

Add `src/js/board.js`, loaded before `main.js` in `index.html`. Exposes `window.ColorSpillBoard` (plus a `module.exports` guard so Node tests can import it):

- `floodRegion(board, width, height, fromColor)` — region from `(0,0)`, generalised from `collectSpill`.
- `generateBoard({ width, height, colors, moves, rng })` — start uniform, apply `moves` reverse spills; accept a candidate only if the region expands and the board doesn't become uniform; retry whole board (≤ 20 attempts) if the final top-left region exceeds ~45% of cells or distinct colours drop too low. Returns `{ board, solution }` where `solution` is the reversed colour history.
- Seeded RNG (mulberry32) injectable; defaults to `Math.random`.

Parameterise `main.js`:

- `DIFFICULTIES` config: Easy 10×10 / 4 colours / 14 moves, Medium 15×15 / 5, Hard 20×20 / 6 (move counts tuned in Phase 3: Medium 28, Hard 44).
- Replace fixed `GRID_WIDTH`/`GRID_HEIGHT`/`COLORS` references with live `gridWidth`/`gridHeight`/`activeColors`; `table`/`startTable` re-allocated on difficulty change.
- `init()` calls `generateBoard()` instead of filling cells randomly; `restart()` unchanged.
- Palette hides buttons outside the active colour subset (first *K* of `COLORS`).

## Phase 2 — Visible selector + persistence

- Segmented control above `.game-card` in `index.html`, using the same radio-group pattern as theme/animation (`role="radio"`, `aria-checked`, roving `tabindex`), with matching CSS.
- Clicking the active level is a no-op. Switching reuses the existing confirm dialog when `stepCounter > 0 && !isGameWon`; immediate at step 0 or after a win. Switching goes through `init()`, so the existing `spillGeneration` guard safely cancels any in-flight animation.
- Persist to `localStorage` under `color-spill-difficulty`, validated against `DIFFICULTIES`, falling back to Medium. HTML default marks Medium checked so first paint is correct.

## Phase 3 — Calibration

- Throwaway Node script (not shipped): generate ~200 boards per level, report region fraction, distinct colours, and greedy-solve length; tune `moves`/region cap to hit the agreed targets, then playtest a few boards per level.
- Commit only the tuned constants (if any change from Phase 1 starting values).

### Calibrated result (200 seeded boards per level)

The reverse step turned out to need care: recoloring the whole top-left
region is a no-op from a solved board, so generation *splits* the region
(recolors a proper connected subregion, never merging with a layer of the
same colour on its boundary). With that fixed, final constants are:

| Level | Grid / colours / moves | Greedy avg (median) | In target |
|---|---|---|---|
| Easy | 10×10 / 4 / 14 | 9.6 (10) | 194/200 |
| Medium | 15×15 / 5 / 28 | 15.4 (15) | 170/200 |
| Hard | 20×20 / 6 / 44 | 21.2 (21) | 83/200 |

Hard's greedy median sits one move below the 22 lower bound and saturates
regardless of `moves` (the region collapses to one cell after ~31 splits),
but the Easy → Medium → Hard progression (10 / 15 / 21) is clear, so the
constants are accepted as-is. All boards verified: replaying the returned
reverse history solves 100/100 sampled boards per level.

## Revision: rejection sampling instead of reverse generation

Hard at a greedy median of 21 felt too easy, and further parameter
experiments (gentler shrinkage, interior-only subregions, rim/bite peels)
confirmed the nested-layer generator caps out around there: the region
collapses to one cell after ~31 splits, and greedy play skips layers
whenever a colour repeats on the boundary. Uniform-random boards, by
contrast, already score greedy medians of Easy 12 / Medium 23 / Hard 37 —
and any board is solvable, since picking a neighbour's colour always
grows the region. So generation switched to rejection sampling:
fill uniformly at random, accept the first board whose
`estimateGreedyMoves` falls in the difficulty's range. Final ranges:
Easy 10–14, Medium 20–26, Hard 36–45 (200/200 boards per level in range,
medians 12 / 23 / 38, ~1.5 attempts per board). The `moves` parameter
and reverse-history guarantee were dropped in favour of this estimate.

## Verification

- Node unit checks: replaying `solution` always ends uniform; dimensions, palette membership, non-uniformity, region bounds.
- `node --check` on all scripts; manual browser pass for switching, palette hiding, restart, resize, animations, and persistence across reload.
