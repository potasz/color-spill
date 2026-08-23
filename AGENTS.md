# Color Spill - Agent Instructions

## Project Overview
Simple static HTML/JavaScript "flood fill" color game. No build system, no dependencies, no tests.

## Run / Develop
Open `src/index.html` directly in a browser. No server required.

## Structure
- `src/index.html` - Main entry point, contains the game UI
- `src/js/main.js` - Game logic (flood fill algorithm, canvas rendering)
- `src/js/theme.js` - Light/dark theme handling
- `src/css/style.css` - Styles, incl. `--color-*` variables and win animation

## Key Implementation Notes
- Game state: 20x20 grid (`table` array), 6 colors
- Flood fill uses iterative `collectSpill()` with stack from top-left (0,0)
- Win condition: `isReady()` checks if all cells match top-left color
- Canvas rendering in `draw()` - 300x300px, 15px per cell

## No Commands Exist
- No lint, typecheck, test, or build scripts
- No package.json, no node_modules
- No CI/CD configuration