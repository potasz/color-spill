# Color Spill

A small flood-fill puzzle game. Pick a color and the region spreading
from the top-left corner changes to match — absorb your way across the
board and make every cell one color in as few moves as possible.

## How to play

1. Choose a color from the palette below the board.
2. The connected region at the top-left recolors and grows into
   neighboring cells of the same color.
3. Win when the whole board is a single color. Fewer steps is better —
   your best score is tracked per difficulty.

You can **Undo** a move, **Restart** the current board, or start a
**New Game** at any time. Switching difficulty asks for confirmation
once you've made a move.

## Features

- Three difficulties, with boards generated to a target difficulty:

  | Difficulty | Grid | Colors |
  |---|---|---|
  | Easy | 10×10 | 4 |
  | Medium | 15×15 | 5 |
  | Hard | 20×20 | 6 |

- Five spill animations (ripple, border pulse, flash, pop, off) —
  chosen in Settings; respects `prefers-reduced-motion`
- Light and dark themes, with an option to follow your system setting
- Your in-progress game, undo history, settings, and best scores are
  saved automatically and restored on reload
- Responsive and HiDPI-aware — plays well on desktop and mobile browsers

## Run it

No build step, no dependencies, no server needed:

```bash
open src/index.html        # or just double-click it
```

Or serve it statically (handy for playing on a phone over Wi-Fi):

```bash
cd src && python3 -m http.server 8000
```

Then open `http://<your-machine-ip>:8000` in the phone's browser.
It can be hosted on any static host (GitHub Pages, Netlify, …).

## Project structure

```text
src/
├── index.html     # Game UI
├── css/style.css  # Styles and theme variables
└── js/
    ├── board.js   # Pure board logic: flood region, generation
    ├── main.js    # Game state, rendering, animations, persistence
    └── theme.js   # Settings panel and light/dark theme
```

## How boards are made

Boards are filled at random, then kept only if a greedy solver — which
always picks the color that expands the top-left region the most —
needs a number of moves inside the difficulty's target range. That
keeps Easy, Medium, and Hard meaningfully different without needing a
hand-crafted puzzle.

## Tech

Vanilla HTML, CSS, and JavaScript. No frameworks, no build tools, no
backend — the whole game is the `src/` folder.
