# Improvement Ideas

**Verdict: polished enough to play and share, but not quite finished as a game.** The core loop, animations, themes, HiDPI rendering, reduced-motion handling, and race-condition fixes are in good shape. What's missing is mostly *game* depth and persistence, not visual polish.

## Highest-value improvements

1. **Undo** — A wrong spill can cost several moves, and there's currently no way back. Store a snapshot (or just the changed cells + previous color) per move; this is the single biggest quality-of-life gap.

2. **Difficulty levels** — Everything is fixed at 20×20 / 6 colors (`src/js/main.js:3-4`). Easy (10×10, 4 colors), Medium (15×15, 5), Hard (20×20, 6) would make it replayable for different players.

3. **Persist more state** — Theme is saved to `localStorage`, but the animation choice is not, and refreshing loses the current board entirely. Saving the board + step count (and animation) on every move is cheap and prevents frustration. Once progress is stored, a restart warning makes sense again: restarting would discard the saved in-progress game (it only needs skipping at step 0 or after a win, where there's nothing to lose).

4. **Current-color affordance** — Clicking the color that already matches the top-left region silently does nothing. Disable/dim that palette button (and update it after each spill) so players always know the active color.

## Worth doing next

- **Best score per difficulty** — You already track steps; storing the best result and showing it on the win screen gives a reason to replay. A move budget/par would add a goal beyond "finish."
- **Keyboard shortcuts** — `1`–`6` for colors, `R` restart, `N` new game, `U` undo. The palette is already real `<button>`s, so this is straightforward.
- **Better board generation** — Boards are currently uniform random per cell (`src/js/main.js:271-276`), which produces wildly varying difficulty. Generating by reverse flood-fill (start solved, apply *N* random spills) guarantees a solution of at most *N* moves and lets difficulty actually mean something.
- **Announce the win** — The step counter has `aria-live`, but "Well done!" is only drawn on the canvas, so screen readers miss it.

## Minor polish

- [x] Theme flash on load: `data-theme="light"` is hardcoded in `index.html` and the real theme is applied in `DOMContentLoaded`, so dark-mode users briefly see light. Fixed with an inline script in `<head>` that sets `data-theme` before first paint.
- [x] Replace native `window.confirm()` dialogs with an in-page confirm, and skip the confirm when the player is at step 0. Done — in-page `alertdialog` (Cancel/OK, backdrop click, Escape, focus restore); skipped at step 0 or after a win.
- [x] Disable the palette after a win instead of leaving clicks silently ignored. Done — color buttons are disabled/dimmed on a win and re-enabled on init/restart.
