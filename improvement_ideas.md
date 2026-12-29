# Improvement Ideas

**Verdict: polished enough to play and share, but not quite finished as a game.** The core loop, animations, themes, HiDPI rendering, reduced-motion handling, and race-condition fixes are in good shape. What's missing is mostly *game* depth and persistence, not visual polish.

## Highest-value improvements

1. [x] **Undo** — Done: delta history (`{ cells, fromColor, toColor }`) recorded in `commitSpill()`, Undo button restores the region and decrements the step counter; blocked while a spill animates, allowed after a win (stored best is kept), cleared on init/restart/difficulty switch. (No redo, no reverse animation, not persisted — see `undo-plan.md`.)

2. [x] **Difficulty levels** — Done: visible Easy (10×10, 4 colors) / Medium (15×15, 5, default) / Hard (20×20, 6) selector above the board, persisted in `localStorage`.

3. [x] **Persist more state** — Done: animation choice saved in `localStorage` (`color-spill-animation`); in-progress game saved as versioned JSON under `color-spill-save` (`{ version, difficulty, table, startTable, stepCounter, undoHistory }`) on every commit/undo/init/restart and restored (validated) on load; cleared on a win. Restart/new-game/difficulty confirms already skip at step 0 or after a win and only discard on confirmation. (See `persist-plan.md`.)

4. **Current-color affordance** — Clicking the color that already matches the top-left region silently does nothing. Disable/dim that palette button (and update it after each spill) so players always know the active color.

## Worth doing next

- [x] **Best score per difficulty** — Done: fewest-steps best stored per difficulty in `localStorage` (`color-spill-best-<difficulty>`), shown next to the step counter when one exists, and flagged as “New best!” on the win screen. (A move budget/par was not added.)
- **Keyboard shortcuts** — `1`–`6` for colors, `R` restart, `N` new game, `U` undo. The palette is already real `<button>`s, so this is straightforward.
- [x] **Better board generation** — Done (different approach than proposed): boards are filled uniformly at random and rejection-sampled until a greedy-solve estimate falls in the difficulty's range (Easy 10–14, Medium 20–26, Hard 36–45 moves). Reverse flood-fill generation was tried first but capped out at a Hard greedy median of ~21; see `difficulty-plan.md`.
- **Announce the win** — The step counter has `aria-live`, but "Well done!" is only drawn on the canvas, so screen readers miss it.

## Minor polish

- [x] Theme flash on load: `data-theme="light"` is hardcoded in `index.html` and the real theme is applied in `DOMContentLoaded`, so dark-mode users briefly see light. Fixed with an inline script in `<head>` that sets `data-theme` before first paint.
- [x] Replace native `window.confirm()` dialogs with an in-page confirm, and skip the confirm when the player is at step 0. Done — in-page `alertdialog` (Cancel/OK, backdrop click, Escape, focus restore); skipped at step 0 or after a win.
- [x] Disable the palette after a win instead of leaving clicks silently ignored. Done — color buttons are disabled/dimmed on a win and re-enabled on init/restart.
