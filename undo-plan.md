# Plan: Undo

## Decisions

1. **Delta history, not full-board snapshots.** A spill only recolors the
   connected `(0, 0)` region, and every cell in it goes from one colour to
   another. A history entry is therefore `{ cells, fromColor, toColor }` —
   O(region) instead of O(board) (400 cells max), and `cells` is already
   computed for the animation. Restore = recolor those cells back to
   `fromColor` (via the existing `ColorSpillBoard.recolorRegion`).
2. **Record only in `commitSpill()`.** It is the single point every spill
   path converges on (animated rAF finish, `totalMs === 0`, reduced-motion
   fast path, and the `pendingSpill` drain). Recording in `spill()` /
   `startAnimatedSpill()` would log moves that are still animating — or
   never committed.
3. **Undo is blocked while a spill is animating** (`activeSpill`), and the
   button is disabled in that state. Cancelling mid-animation would
   silently drop the in-flight move instead of undoing it.
4. **Undo is allowed after a win.** It re-enables the palette, clears the
   win state, and decrements the step counter. The stored best is *not*
   rolled back — the win really happened.
5. **Instant undo, no redo, button only.** No reverse animation in v1, no
   redo stack, no persistence of history across reloads. The `U` shortcut
   belongs to the separate "Keyboard shortcuts" item and can call
   `undo()` when that lands.

## How a spill works today (the integration points)

- `spill(toColor)` — guards (won / ready / same colour), queues into
  `pendingSpill` while `activeSpill`, increments `stepCounter`, calls
  `startAnimatedSpill(toColor)`.
- `startAnimatedSpill(toColor)` — computes `fromColor` and
  `cells = collectSpill(fromColor)` (`floodRegion`), animates, then
  `finishAnimatedSpill` → `commitSpill(cells, toColor)`.
- `commitSpill(cells, toColor)` — recolors `cells`, redraws, drains a
  queued `pendingSpill` (recursing into `startAnimatedSpill`), then
  checks the win.
- `resetState()` — called by both `init()` and `restart()`; the choke
  point for clearing per-game state.

## Implementation

### Phase 1 — History state and recording

In `src/js/main.js`:

- Add `let undoHistory = [];` next to the other game state.
- Thread `fromColor` through `startAnimatedSpill` → `finishAnimatedSpill`
  → `commitSpill(cells, fromColor, toColor)` (all three already have or
  can compute it; `finishAnimatedSpill` just needs the new parameter).
- In `commitSpill`, push `{ cells, fromColor, toColor }` before recoloring.
  No defensive copy of `cells`: `animation.plan()` may sort it in place,
  but nothing mutates it afterwards.

### Phase 2 — `undo()` and button state

- `undo()`: guard `activeSpill || undoHistory.length === 0`; pop one
  entry, `ColorSpillBoard.recolorRegion(table, move.cells, move.fromColor)`,
  `stepCounter = Math.max(0, stepCounter - 1)`, clear win state
  (`isGameWon`, `wonWithNewBest`, `win-animation` class), re-enable the
  palette, then `draw()`, `updateStepCounter()`, `updateUndoButton()`.
- `updateUndoButton()`: `undoBtnEl.disabled = undoHistory.length === 0 || activeSpill`.
  Call it from `commitSpill` (after the push), `undo()`, `resetState()`,
  and `startAnimatedSpill` (when `activeSpill` flips to `true`).
- Clear the history in `resetState()` — this covers New Game, Restart,
  and difficulty switching (all go through `init()`/`restart()`), so no
  other call sites need touching.

### Phase 3 — UI

- `src/index.html`: add an Undo button to `.actions`, before Restart:
  `<button class="btn btn-secondary" id="undoBtn" disabled>Undo</button>`.
- `src/css/style.css`: add a `.btn:disabled` rule (dim + `not-allowed`
  cursor), mirroring the existing `.color-btn:disabled` treatment.
- `bindEvents()`: wire `undoBtnEl` to `undo()`.

`src/js/board.js` needed one line: `recolorRegion` was already a pure
helper but not exported, so it was added to `ColorSpillBoard` (undo and
`estimateGreedyMoves` now share it). `src/js/theme.js` is untouched.
No history cap in v1:
even a long game stores at most a few hundred small arrays.

## Verification

- `node --check` on all scripts (no test harness exists).
- Manual browser pass:
  - 3 spills, undo once → only the last region reverts, step count −1.
  - Undo to the start → board equals the initial board, step 0, button disabled.
  - Undo during a slow animation → no-op; a queued pending spill still plays.
  - Win, then undo → palette re-enabled, "Well done!" gone, stored best unchanged.
  - Undo, then spill a different colour → new move counts normally.
  - Restart / New Game / difficulty switch mid-game → history cleared, button disabled.
  - Animation "Off" and reduced-motion → undo works.
  - Resize after an undo → board redraws correctly.

## Out of scope / follow-ups

- Redo, animated undo (the entry already carries everything an animation
  builder needs: `cells`, `fromColor`, `toColor`), persisting history
  (part of "Persist more state"), and the `U` keyboard shortcut.
- Tick the Undo box in `improvement_ideas.md` once implemented.