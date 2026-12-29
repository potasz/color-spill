# Plan: Persist more state

## Decisions

1. **One versioned save for the in-progress game, separate key for the
   animation.** Existing settings already use separate keys
   (`color-spill-theme`, `color-spill-difficulty`, `color-spill-best-*`),
   so the animation gets `color-spill-animation`. The game itself goes
   under a single `color-spill-save` JSON key holding
   `{ version, difficulty, table, startTable, stepCounter, undoHistory }`:
   one synchronous write per move, no window where board and step count
   disagree. `version` (currently `1`) gates future schema changes —
   unknown versions are ignored, not migrated.
2. **Store colours as strings, not indices.** A Hard board is 400 cells;
   the JSON is a few KB, well within `localStorage` limits, and the
   payload stays human-readable in devtools. No compression needed.
3. **Save at the same choke points undo uses.** `commitSpill()` is the
   single point every spill path converges on (animated rAF finish,
   `totalMs === 0`, reduced-motion fast path, `pendingSpill` drain);
   `undo()` is the only other mutator. `init()`/`restart()` save the
   fresh/reset state, so a reload at step 0 restores *that* board
   instead of generating a new one. No save is written while a spill
   is animating: a reload mid-animation restores the last committed
   move, which is consistent (see Phase 1 ordering).
4. **Persist `undoHistory` too.** The undo plan deferred this to here.
   Entries are already compact deltas (`{ cells, fromColor, toColor }`),
   and `undo()`/`updateUndoButton()` need no changes to work on a
   restored history. Core state is validated strictly; a malformed
   history is dropped on its own rather than discarding the board.
5. **Clear the save on a win.** A won board is all one colour and
   carries nothing to resume — the stored best (already persisted by
   `recordBest()`) is the record. This also makes the existing confirm
   logic correct as-is: `handleRestartClick`/`handleNewGameClick`/
   `handleDifficultyClick` already skip the confirm at step 0 or after
   a win and confirm otherwise, and they only call `init()`/`restart()`
   after confirmation, so a cancelled confirm leaves the save untouched
   and a confirmed one overwrites it via the save in `init()`/`restart()`.
   Undoing the winning move re-creates an in-progress game, so `undo()`
   saves again.
6. **Restore is all-or-nothing for the board, best-effort for history.**
   If the save is missing, unparseable, wrong version, has an unknown
   difficulty, or `table`/`startTable` don't match that difficulty's
   dimensions and active colours, fall through to the current startup
   path (`selectDifficulty(readSavedDifficulty())` + `init()`). Storage
   access is wrapped in `try/catch` like the existing helpers, so
   private-mode/quota failures degrade to "no persistence", never a
   crash.

## How state works today (the integration points)

- Startup: `selectDifficulty(readSavedDifficulty())` → `bindEvents()` →
  `init()`. `init()` rejection-samples a fresh board into `table` and
  `startTable`; `restart()` copies `startTable` back into `table`.
- `spill()` increments `stepCounter` up front, then animates;
  `commitSpill()` recolors, redraws, drains `pendingSpill`, then
  checks the win. `undo()` recolors one history entry and decrements.
- Animation: `selectAnimation(name)` builds `currentAnimation` and
  syncs the radio buttons; nothing is read or written to storage, and
  the name isn't tracked (the factory map is the source of truth).
  Default is `border`, matching the hardcoded `aria-checked` in
  `index.html`.
- Difficulty is already persisted (`color-spill-difficulty`) and best
  scores per difficulty already are too — both stay as-is.

## Implementation

### Phase 1 — Storage helpers and save points

In `src/js/main.js`, next to the other storage helpers (`getBest`,
`recordBest`, `readSavedDifficulty`):

- `const SAVE_KEY = "color-spill-save";` and
  `const ANIMATION_STORAGE_KEY = "color-spill-animation";`
- `saveGame()`: write the versioned payload from `currentDifficulty`,
  `table`, `startTable`, `stepCounter`, `undoHistory`. `try/catch`
  around `localStorage.setItem`.
- `clearSavedGame()`: `localStorage.removeItem(SAVE_KEY)`, `try/catch`.
- `readSavedGame()`: parse and validate (see Decisions 2, 6). Returns
  the payload or `null`. History validation is per-entry: array of
  `[x, y]` in-bounds pairs, `fromColor`/`toColor` in the difficulty's
  active colours; bad entries are filtered, not fatal.

Save calls:

- `commitSpill()`: after recoloring, `draw()`, `updateStepCounter()`
  and `updateUndoButton()`, but **before** the `pendingSpill` drain —
  the drain increments `stepCounter` for a spill that hasn't committed
  yet, so saving after it would persist a step count ahead of the
  board. If `isReady()` wins, call `clearSavedGame()` instead of
  `saveGame()`.
- `undo()`: `saveGame()` after the recolor/counter/UI updates.
- `init()` and `restart()`: `saveGame()` after `refreshBoard()`, so
  the saved `startTable` matches the board on screen.

### Phase 2 — Persist the animation choice

- Track `let currentAnimationName = "border"` (the current default);
  set it in `selectAnimation()` and write it to
  `ANIMATION_STORAGE_KEY` (the existing `try/catch` pattern).
- `readSavedAnimation()`: return the stored name only if it's a key of
  `animationFactories`, else the default. Call it at startup before
  `init()` and apply via `selectAnimation()`, so the factory and the
  radio-button state stay in sync exactly as a click would.

### Phase 3 — Restore on startup

Replace the startup tail with:

1. `bindEvents()` (unchanged).
2. `selectAnimation(readSavedAnimation())`.
3. Read the save. If valid, apply its difficulty first
   (`setDifficulty(saved.difficulty)` + `syncDifficultyOptions()` —
   **not** `selectDifficulty()`, which would rewrite the difficulty
   key needlessly, and not `readSavedDifficulty()`, which may point
   at a different difficulty than the saved game), copy `table` and
   `startTable`, set `stepCounter` and `undoHistory`, `resetState()`
   is *not* called — instead set the transient flags the same way
   `resetState()` does minus clearing history/steps, then
   `refreshBoard()`. If invalid or absent, keep the current
   `selectDifficulty(readSavedDifficulty())` + `init()` path.

   In practice the cleanest shape is a `restoreGame(saved)` that
   mirrors `init()`'s copy loop but from the payload instead of
   `generateBoard()`, with `resetState()` replaced by a small
   `resetTransientState()` (palette, win class, pending/animation
   state, `spillGeneration++`) shared with `resetState()`.

4. Confirm handlers: no changes (see Decision 5). Verify only.

### Phase 4 — Docs

- Tick "Persist more state" in `improvement_ideas.md` once
  implemented, noting the save format and that a win clears it.

`src/js/board.js`, `src/js/theme.js`, `src/index.html`, and
`src/css/style.css` need no changes: no new UI, and `generateBoard`
is simply skipped when a valid save exists.

## Verification

- `node --check` on all scripts (no test harness exists).
- Manual browser pass:
  - Make 3 spills, reload → same board, step 3, undo works and
    decrements; undo to step 0, reload → still the same start board.
  - Restart (confirmed), reload → reset board, step 0, undo disabled.
  - New Game, reload → the new board, not the previous game.
  - Switch difficulty mid-game (confirmed), reload → new difficulty's
    fresh board, difficulty selector in sync.
  - Cancel a restart/new-game/difficulty confirm → reload restores
    the game you were playing.
  - Win, reload → fresh board generated, best score still shown.
    Undo the winning move, reload → in-progress board restored,
    palette enabled.
  - Change animation to Flash/Off, reload → Flash/Off selected and
    used; corrupt the `color-spill-animation` value → falls back to
    Border pulse.
  - Reload mid-animation → last committed move restored, no stuck
    `activeSpill`, undo button state correct.
  - Tamper with `color-spill-save` (bad JSON, wrong dimensions,
    colour outside the difficulty's palette, unknown version) →
    fresh board, no errors.
  - Animation "Off" and reduced-motion → saves/restores work.
  - Resize after a reload-restore → board redraws correctly.

## Out of scope / follow-ups

- Persisting across difficulties simultaneously (only the current
  in-progress game is kept — switching discards it, as today).
- Undo history cap (not needed: bounded by move count, small entries).
- Any UI for "Resume"/"Discard saved game" — restore is automatic,
  New Game/Restart remain the discard paths.
- The `U` keyboard shortcut belongs to the separate "Keyboard
  shortcuts" item; it can call `undo()` once that lands.
