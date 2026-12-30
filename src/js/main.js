document.addEventListener('DOMContentLoaded', function() {
  const COLORS = ["red", "green", "blue", "yellow", "purple", "turquoise"];
  // minGreedy/maxGreedy: target range for the greedy difficulty
  // estimate (see estimateGreedyMoves in board.js). Calibrated so
  // accepted boards land at roughly Easy 12, Medium 23, Hard 38 moves.
  const DIFFICULTIES = {
    easy: { width: 10, height: 10, colorCount: 4, minGreedy: 10, maxGreedy: 14 },
    medium: { width: 15, height: 15, colorCount: 5, minGreedy: 20, maxGreedy: 26 },
    hard: { width: 20, height: 20, colorCount: 6, minGreedy: 36, maxGreedy: 45 }
  };
  const DEFAULT_DIFFICULTY = "medium";
  const DIFFICULTY_STORAGE_KEY = "color-spill-difficulty";
  const SAVE_KEY = "color-spill-save";
  const SAVE_VERSION = 1;
  const ANIMATION_STORAGE_KEY = "color-spill-animation";
  const DEFAULT_ANIMATION = "border";
  let currentDifficulty = DEFAULT_DIFFICULTY;
  let gridWidth = DIFFICULTIES[DEFAULT_DIFFICULTY].width;
  let gridHeight = DIFFICULTIES[DEFAULT_DIFFICULTY].height;
  let activeColors = COLORS.slice(0, DIFFICULTIES[DEFAULT_DIFFICULTY].colorCount);
  let table;
  let startTable;

  const POP_CONFIG = {
    amplitude: 0.35,
    cellDurationMs: 300
  };

  const animationFactories = {
    ripple: createRippleAnimation,
    border: createBorderPulseAnimation,
    flash: createFlashAnimation,
    pop: createPopAnimation,
    off: createOffAnimation
  };
  let currentAnimation = createBorderPulseAnimation();
  let currentAnimationName = DEFAULT_ANIMATION;

  let stepCounter = 0;
  let isGameWon = false;
  let wonWithNewBest = false;
  let undoHistory = [];
  let cellTransitions = null;
  let pendingSpill = null;
  let activeSpill = false;
  let activeAnimation = null;
  let spillGeneration = 0;
  let confirmResolver = null;
  let confirmReturnFocus = null;

  const canvas = document.getElementById("myCanvas");
  const ctx = canvas.getContext("2d");
  const stepCounterEl = document.getElementById("stepCounter");
  const bestWrapEl = document.getElementById("bestWrap");
  const bestScoreEl = document.getElementById("bestScore");
  const colorButtons = document.querySelectorAll(".color-btn");
  const restartBtn = document.getElementById("restartBtn");
  const newGameBtn = document.getElementById("newGameBtn");
  const undoBtnEl = document.getElementById("undoBtn");
  const animationOptions = document.querySelectorAll(".animation-option");
  const difficultyOptions = document.querySelectorAll(".difficulty-option");
  const confirmBackdrop = document.getElementById("confirmBackdrop");
  const confirmMessage = document.getElementById("confirmMessage");
  const confirmCancelBtn = document.getElementById("confirmCancelBtn");
  const confirmOkBtn = document.getElementById("confirmOkBtn");

  let canvasDisplayWidth = 0;
  let canvasDisplayHeight = 0;
  let cellWidth = 0;
  let cellHeight = 0;

  const colorRgbCache = new Map();
  const cssCache = new Map();

  let CELL_CENTERS = null;

  // Fire a Umami custom event. Guarded and swallowed: the tracker is
  // loaded with defer and may be blocked/unavailable, and analytics
  // must never break the game. Data values: string, number, or boolean.
  function trackEvent(name, data) {
    if (typeof window.umami?.track !== "function") return;
    try {
      window.umami.track(name, data);
    } catch (e) {}
  }

  function getCssVariable(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function colorToRgb(name) {
    const cached = colorRgbCache.get(name);
    if (cached) return cached;
    const hex = getCssVariable(`--color-${name}`);
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    const rgb = m
      ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)]
      : [0, 0, 0];
    colorRgbCache.set(name, rgb);
    return rgb;
  }

  function getCSSColor(name) {
    const cached = cssCache.get(name);
    if (cached !== undefined) return cached;
    const value = getCssVariable(`--color-${name}`);
    cssCache.set(name, value);
    return value;
  }

  function rgbToCss(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return "#" + toHex(r) + toHex(g) + toHex(b);
  }

  function lerpRgb(a, b, t) {
    return rgbToCss(
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    );
  }

  function lerpColor(fromName, toName, t) {
    return lerpRgb(colorToRgb(fromName), colorToRgb(toName), t);
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function progress(transition, now) {
    return clamp01((now - transition.start) / transition.durationMs);
  }

  function standardSampleColor(transition, now) {
    return lerpColor(transition.fromColor, transition.toColor, progress(transition, now));
  }

  function buildStaggeredTransitions(cells, fromColor, toColor, baseStart, staggerMs, durationMs) {
    const transitions = new Map();
    for (let i = 0; i < cells.length; i++) {
      const [x, y] = cells[i];
      transitions.set(y * gridWidth + x, {
        start: baseStart + i * staggerMs,
        fromColor,
        toColor,
        durationMs
      });
    }
    return { transitions, totalMs: Math.max(0, cells.length - 1) * staggerMs + durationMs };
  }

  function createRippleAnimation() {
    return {
      cellDurationMs: 180,
      staggerMs: 1.5,

      plan(cells) {
        cells.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
      },

      buildTransitions(cells, fromColor, toColor, baseStart) {
        return buildStaggeredTransitions(cells, fromColor, toColor, baseStart, this.staggerMs, this.cellDurationMs);
      },

      sampleColor: standardSampleColor
    };
  }

  function createOffAnimation() {
    return {
      buildTransitions() {
        return { transitions: new Map(), totalMs: 0 };
      },
      sampleColor(transition) {
        return getCSSColor(transition.toColor);
      }
    };
  }

  function createBorderPulseAnimation() {
    const CELL_DURATION_MS = 180;
    const BASE_RING_STAGGER_MS = 50;
    const MAX_TOTAL_DURATION_MS = 800;
    
    return {
      cellDurationMs: CELL_DURATION_MS,

      buildTransitions(cells, fromColor, toColor, baseStart) {
        let sumX = 0, sumY = 0;
        for (const [x, y] of cells) {
          sumX += x;
          sumY += y;
        }
        const cx = sumX / cells.length;
        const cy = sumY / cells.length;
        const ordered = cells
          .map(([x, y]) => [x, y, Math.hypot(x - cx, y - cy)])
          .sort((a, b) => a[2] - b[2]);

        const scaledStaggerMs = BASE_RING_STAGGER_MS * (40 / cells.length);
        
        // Scale all start offsets so the last cell's full duration fits
        // within the cap, instead of truncating transitions mid-flight.
        const offsets = ordered.map(([, , distance], i) => distance * scaledStaggerMs + i * 1);
        const maxOffset = offsets.length ? Math.max(...offsets) : 0;
        const scale = maxOffset + CELL_DURATION_MS > MAX_TOTAL_DURATION_MS
          ? MAX_TOTAL_DURATION_MS / (maxOffset + CELL_DURATION_MS)
          : 1;

        const transitions = new Map();
        let lastStart = baseStart;
        for (let i = 0; i < ordered.length; i++) {
          const [x, y] = ordered[i];
          const start = baseStart + offsets[i] * scale;
          if (start > lastStart) lastStart = start;
          transitions.set(y * gridWidth + x, { start, fromColor, toColor, durationMs: this.cellDurationMs });
        }
        return { transitions, totalMs: Math.min((lastStart - baseStart) + CELL_DURATION_MS, MAX_TOTAL_DURATION_MS) };
      },

      sampleColor: standardSampleColor
    };
  }

  function createFlashAnimation() {
    return {
      cellDurationMs: 360,

      buildTransitions(cells, fromColor, toColor, baseStart) {
        return buildStaggeredTransitions(cells, fromColor, toColor, baseStart, 0, this.cellDurationMs);
      },

      sampleColor(transition, now) {
        const t = progress(transition, now);
        const fromRgb = colorToRgb(transition.fromColor);
        const toRgb = colorToRgb(transition.toColor);
        const white = [255, 255, 255];
        if (t < 0.3) return lerpRgb(fromRgb, white, t / 0.3);
        return lerpRgb(white, toRgb, (t - 0.3) / 0.7);
      }
    };
  }

  function createPopAnimation() {
    return {
      buildTransitions(cells, fromColor, toColor, baseStart) {
        return buildStaggeredTransitions(cells, fromColor, toColor, baseStart, 0, POP_CONFIG.cellDurationMs);
      },
      sampleColor: standardSampleColor,
      sampleScale(transition, now) {
        const t = progress(transition, now);
        return 1 + POP_CONFIG.amplitude * Math.sin(Math.PI * t);
      }
    };
  }

  function setupHighDPICanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    canvasDisplayWidth = rect.width;
    canvasDisplayHeight = rect.height;
    cellWidth = canvasDisplayWidth / gridWidth;
    cellHeight = canvasDisplayHeight / gridHeight;

    CELL_CENTERS = new Array(gridHeight * gridWidth);
    for (let i = 0; i < CELL_CENTERS.length; i++) {
      const row = Math.floor(i / gridWidth);
      const col = i % gridWidth;
      CELL_CENTERS[i] = {
        cx: (col + 0.5) * cellWidth,
        cy: (row + 0.5) * cellHeight
      };
    }

    canvas.width = canvasDisplayWidth * dpr;
    canvas.height = canvasDisplayHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Transient (per-frame / UI) state only: does not touch stepCounter
  // or undoHistory, so restoreGame() can reuse it after loading them.
  function resetTransientState() {
    isGameWon = false;
    wonWithNewBest = false;
    setPaletteEnabled(true);
    document.body.classList.remove("win-animation");
    cellTransitions = null;
    pendingSpill = null;
    activeSpill = false;
    activeAnimation = null;
    updateUndoButton();
    // Invalidate any rAF loop still running from a previous game.
    spillGeneration++;
  }

  function resetState() {
    stepCounter = 0;
    undoHistory = [];
    resetTransientState();
  }

  function refreshBoard() {
    setupHighDPICanvas();
    draw();
    updateStepCounter();
    updateBestDisplay();
  }

  function updatePaletteVisibility() {
    colorButtons.forEach((btn) => {
      btn.hidden = !activeColors.includes(btn.dataset.color);
    });
  }

  function setDifficulty(name) {
    const config = DIFFICULTIES[name] || DIFFICULTIES[DEFAULT_DIFFICULTY];
    currentDifficulty = DIFFICULTIES[name] ? name : DEFAULT_DIFFICULTY;
    gridWidth = config.width;
    gridHeight = config.height;
    activeColors = COLORS.slice(0, config.colorCount);
    table = Array(gridHeight).fill(0).map(() => Array(gridWidth));
    startTable = Array(gridHeight).fill(0).map(() => Array(gridWidth));
    updatePaletteVisibility();
  }

  function init() {
    resetState();
    const { board } = ColorSpillBoard.generateBoard({
      width: gridWidth,
      height: gridHeight,
      colors: activeColors,
      minGreedy: DIFFICULTIES[currentDifficulty].minGreedy,
      maxGreedy: DIFFICULTIES[currentDifficulty].maxGreedy
    });
    for (let i = 0; i < gridHeight; i++) {
      for (let j = 0; j < gridWidth; j++) {
        table[i][j] = board[i][j];
        startTable[i][j] = board[i][j];
      }
    }

    refreshBoard();
    saveGame();
  }

  function restart() {
    resetState();
    for (let i = 0; i < gridHeight; i++) {
      for (let j = 0; j < gridWidth; j++) {
        table[i][j] = startTable[i][j];
      }
    }

    refreshBoard();
    saveGame();
  }

  function restoreGame(saved) {
    for (let i = 0; i < gridHeight; i++) {
      for (let j = 0; j < gridWidth; j++) {
        table[i][j] = saved.table[i][j];
        startTable[i][j] = saved.startTable[i][j];
      }
    }
    stepCounter = saved.stepCounter;
    undoHistory = saved.undoHistory;
    resetTransientState();
    refreshBoard();
  }

  function draw() {
    ctx.clearRect(0, 0, canvasDisplayWidth, canvasDisplayHeight);
    const now = performance.now();
    const animation = activeAnimation || currentAnimation;

    for (let i = 0; i < gridHeight; i++) {
      for (let j = 0; j < gridWidth; j++) {
        const key = i * gridWidth + j;
        const transition = cellTransitions && cellTransitions.get(key);

        ctx.fillStyle = transition
          ? animation.sampleColor(transition, now)
          : getCSSColor(table[i][j]);

        const cx = CELL_CENTERS[key].cx;
        const cy = CELL_CENTERS[key].cy;

        let scale = 1;
        if (transition && animation.sampleScale) {
          scale = animation.sampleScale(transition, now);
        }

        const w = cellWidth * scale;
        const h = cellHeight * scale;
        ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
      }
    }
  }

  function drawReady() {
    const fontSize = Math.min(canvasDisplayWidth, canvasDisplayHeight) / 10;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = getCssVariable('--text-primary') || "#1a1a2e";
    // Dark outline keeps the text readable on light final colors
    // (e.g. yellow) in dark theme, where --text-primary is near-white.
    ctx.strokeStyle = "#1a1a2e";
    ctx.lineJoin = "round";
    const drawLine = (text, size, y) => {
      ctx.font = `${size}px Arial`;
      ctx.lineWidth = size * 0.14;
      ctx.strokeText(text, canvasDisplayWidth / 2, y);
      ctx.fillText(text, canvasDisplayWidth / 2, y);
    };
    drawLine("Well done!", fontSize, canvasDisplayHeight / 2);
    if (wonWithNewBest) {
      drawLine("New best!", fontSize * 0.55, canvasDisplayHeight / 2 + fontSize * 0.85);
    }
  }

  function spill(toColor) {
    if (isGameWon || isReady()) {
      return;
    }

    if (activeSpill) {
      pendingSpill = { toColor };
      return;
    }

    if (table[0][0] === toColor) {
      return;
    }

    stepCounter++;
    startAnimatedSpill(toColor);
  }

  function startAnimatedSpill(toColor) {
    const fromColor = table[0][0];
    const cells = collectSpill(fromColor);
    if (cells.length === 0) {
      return;
    }
    // Capture the animation and generation for this spill: changing the
    // animation setting or restarting mid-spill must not affect it.
    const animation = currentAnimation;
    const generation = spillGeneration;
    animation.plan?.(cells);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commitSpill(cells, fromColor, toColor);
      return;
    }

    activeSpill = true;
    activeAnimation = animation;
    updateUndoButton();
    const baseStart = performance.now();
    const { transitions, totalMs } = animation.buildTransitions(cells, fromColor, toColor, baseStart);
    cellTransitions = transitions;

    if (totalMs === 0) {
      finishAnimatedSpill(cells, fromColor, toColor, generation);
      return;
    }

    function frame(now) {
      if (generation !== spillGeneration) return;
      draw();
      if (now - baseStart < totalMs) {
        requestAnimationFrame(frame);
      } else {
        finishAnimatedSpill(cells, fromColor, toColor, generation);
      }
    }

    requestAnimationFrame(frame);

    if (navigator.vibrate) {
      navigator.vibrate(10);
    }
  }

  function collectSpill(fromColor) {
    return ColorSpillBoard.floodRegion(table, gridWidth, gridHeight, fromColor);
  }

  function finishAnimatedSpill(cells, fromColor, toColor, generation) {
    if (generation !== spillGeneration) return;
    cellTransitions = null;
    activeAnimation = null;
    activeSpill = false;
    commitSpill(cells, fromColor, toColor);
  }

  function commitSpill(cells, fromColor, toColor) {
    // Record before recoloring: every cell in the spill went from
    // fromColor to toColor, so this delta is enough to undo it.
    undoHistory.push({ cells, fromColor, toColor });
    for (const [x, y] of cells) {
      table[y][x] = toColor;
    }
    draw();
    updateStepCounter();
    updateUndoButton();
    // Save the committed state before draining pendingSpill: the drain
    // increments stepCounter for a spill that hasn't committed yet.
    saveGame();

    if (pendingSpill && !isGameWon && !isReady()) {
      const next = pendingSpill;
      pendingSpill = null;
      if (table[0][0] !== next.toColor) {
        stepCounter++;
        startAnimatedSpill(next.toColor);
        return;
      }
    }
    // Don't leave a queued spill behind on a win (or a no-op queued color).
    pendingSpill = null;

    if (isReady()) {
      // A won board has nothing to resume; the stored best is the record.
      clearSavedGame();
      isGameWon = true;
      wonWithNewBest = recordBest();
      trackEvent("game_won", {
        difficulty: currentDifficulty,
        steps: stepCounter,
        new_best: wonWithNewBest
      });
      setPaletteEnabled(false);
      updateBestDisplay();
      drawReady();
      triggerWinAnimation();
    }
  }

  function isReady() {
    const start = table[0][0];
    for (let i = 0; i < gridHeight; i++) {
      for (let j = 0; j < gridWidth; j++) {
        if (table[i][j] !== start) {
          return false;
        }
      }
    }
    return true;
  }

  function updateStepCounter() {
    stepCounterEl.textContent = stepCounter;
  }

  function updateUndoButton() {
    undoBtnEl.disabled = undoHistory.length === 0 || activeSpill;
  }

  function undo() {
    if (activeSpill || undoHistory.length === 0) {
      return;
    }
    const move = undoHistory.pop();
    ColorSpillBoard.recolorRegion(table, move.cells, move.fromColor);
    stepCounter = Math.max(0, stepCounter - 1);
    // Undoing the winning move un-wins the game; the stored best stays,
    // since that win did happen.
    isGameWon = false;
    wonWithNewBest = false;
    document.body.classList.remove("win-animation");
    setPaletteEnabled(true);
    draw();
    updateStepCounter();
    updateUndoButton();
    saveGame();
    trackEvent("undo_used", { difficulty: currentDifficulty, steps: stepCounter });
  }

  function bestStorageKey() {
    return `color-spill-best-${currentDifficulty}`;
  }

  function getBest() {
    try {
      const stored = parseInt(localStorage.getItem(bestStorageKey()), 10);
      return Number.isFinite(stored) && stored >= 0 ? stored : null;
    } catch (e) {
      return null;
    }
  }

  // Save the current win as the best for this difficulty if it beats
  // the stored one (or none is stored). Returns whether it's a new best.
  function recordBest() {
    const previous = getBest();
    if (previous !== null && stepCounter >= previous) return false;
    try {
      localStorage.setItem(bestStorageKey(), String(stepCounter));
    } catch (e) {
      return false;
    }
    return true;
  }

  function updateBestDisplay() {
    const best = getBest();
    bestWrapEl.hidden = best === null;
    if (best !== null) bestScoreEl.textContent = best;
  }

  function setPaletteEnabled(enabled) {
    colorButtons.forEach((btn) => {
      btn.disabled = !enabled;
    });
  }

  function triggerWinAnimation() {
    document.body.classList.add("win-animation");
    setTimeout(() => {
      document.body.classList.remove("win-animation");
    }, 3000);
  }

  function handleColorClick(e) {
    spill(e.currentTarget.dataset.color);
  }

  function resolveConfirm(value) {
    if (!confirmResolver) return;
    const resolve = confirmResolver;
    confirmResolver = null;
    confirmBackdrop.classList.remove("visible");
    confirmBackdrop.setAttribute("aria-hidden", "true");
    const returnFocus = confirmReturnFocus;
    confirmReturnFocus = null;
    if (returnFocus) returnFocus.focus();
    resolve(value);
  }

  function showConfirm(message, confirmLabel) {
    // If a dialog is already open, cancel it before showing the new one.
    if (confirmResolver) resolveConfirm(false);
    confirmMessage.textContent = message;
    confirmOkBtn.textContent = confirmLabel;
    confirmReturnFocus = document.activeElement;
    confirmBackdrop.classList.add("visible");
    confirmBackdrop.setAttribute("aria-hidden", "false");
    confirmCancelBtn.focus();
    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  async function handleRestartClick() {
    if (stepCounter === 0 || isGameWon) {
      restart();
      return;
    }
    if (await showConfirm("Restart this game? Your current progress will be lost.", "Restart")) {
      const steps = stepCounter;
      restart();
      trackEvent("game_restarted", { difficulty: currentDifficulty, steps });
    }
  }

  async function handleNewGameClick() {
    const confirmed = stepCounter === 0 || isGameWon ||
      await showConfirm("Start a new game? Your current progress will be lost.", "New Game");
    if (confirmed) {
      init();
      trackEvent("game_started", { difficulty: currentDifficulty });
    }
  }

  function handlePaletteChange(e) {
    // The caches hold palette-dependent values; a switch must invalidate
    // them or the canvas keeps rendering the old palette. A mid-animation
    // switch is fine: draw() samples the live values each frame.
    colorRgbCache.clear();
    cssCache.clear();
    draw();
    if (isGameWon) {
      drawReady();
    }
    trackEvent("palette_changed", { palette: e.detail.palette });
  }

  function handleResize() {
    setupHighDPICanvas();
    draw();
    if (isGameWon) {
      drawReady();
    }
  }

  function selectAnimation(name) {
    const resolvedName = animationFactories[name] ? name : "ripple";
    currentAnimation = animationFactories[resolvedName]();
    currentAnimationName = resolvedName;
    try {
      localStorage.setItem(ANIMATION_STORAGE_KEY, resolvedName);
    } catch (e) {}
    animationOptions.forEach((btn) => {
      const isActive = btn.dataset.animation === resolvedName;
      btn.setAttribute("aria-checked", isActive ? "true" : "false");
      btn.tabIndex = isActive ? 0 : -1;
    });
    return resolvedName;
  }

  function readSavedAnimation() {
    try {
      const saved = localStorage.getItem(ANIMATION_STORAGE_KEY);
      return animationFactories[saved] ? saved : DEFAULT_ANIMATION;
    } catch (e) {
      return DEFAULT_ANIMATION;
    }
  }

  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        version: SAVE_VERSION,
        difficulty: currentDifficulty,
        table,
        startTable,
        stepCounter,
        undoHistory
      }));
    } catch (e) {}
  }

  function clearSavedGame() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {}
  }

  function isValidBoard(board, config, activeColors) {
    return Array.isArray(board) && board.length === config.height && board.every((row) =>
      Array.isArray(row) && row.length === config.width &&
      row.every((cell) => activeColors.includes(cell)));
  }

  function isValidHistoryEntry(entry, config, activeColors) {
    return !!entry && Array.isArray(entry.cells) && entry.cells.length > 0 &&
      entry.cells.every((cell) =>
        Array.isArray(cell) && cell.length === 2 &&
        Number.isInteger(cell[0]) && Number.isInteger(cell[1]) &&
        cell[0] >= 0 && cell[0] < config.width &&
        cell[1] >= 0 && cell[1] < config.height) &&
      activeColors.includes(entry.fromColor) &&
      activeColors.includes(entry.toColor) &&
      entry.fromColor !== entry.toColor;
  }

  function readSavedGame() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!parsed || parsed.version !== SAVE_VERSION) return null;
      const config = DIFFICULTIES[parsed.difficulty];
      if (!config) return null;
      const activeColors = COLORS.slice(0, config.colorCount);
      if (!isValidBoard(parsed.table, config, activeColors) ||
          !isValidBoard(parsed.startTable, config, activeColors)) {
        return null;
      }
      if (!Number.isInteger(parsed.stepCounter) || parsed.stepCounter < 0) return null;
      if (!Array.isArray(parsed.undoHistory)) return null;
      return {
        difficulty: parsed.difficulty,
        table: parsed.table,
        startTable: parsed.startTable,
        stepCounter: parsed.stepCounter,
        // A malformed history entry is dropped, not fatal to the board.
        undoHistory: parsed.undoHistory.filter((entry) =>
          isValidHistoryEntry(entry, config, activeColors))
      };
    } catch (e) {
      return null;
    }
  }

  function handleAnimationClick(e) {
    const name = selectAnimation(e.currentTarget.dataset.animation);
    trackEvent("animation_changed", { animation: name });
  }

  function readSavedDifficulty() {
    try {
      const saved = localStorage.getItem(DIFFICULTY_STORAGE_KEY);
      return DIFFICULTIES[saved] ? saved : DEFAULT_DIFFICULTY;
    } catch (e) {
      return DEFAULT_DIFFICULTY;
    }
  }

  function syncDifficultyOptions() {
    difficultyOptions.forEach((btn) => {
      const isActive = btn.dataset.difficulty === currentDifficulty;
      btn.setAttribute("aria-checked", isActive ? "true" : "false");
      btn.tabIndex = isActive ? 0 : -1;
    });
  }

  function selectDifficulty(name) {
    setDifficulty(name);
    try {
      localStorage.setItem(DIFFICULTY_STORAGE_KEY, currentDifficulty);
    } catch (e) {}
    syncDifficultyOptions();
  }

  async function handleDifficultyClick(e) {
    const name = e.currentTarget.dataset.difficulty;
    if (name === currentDifficulty || !DIFFICULTIES[name]) return;
    const label = name.charAt(0).toUpperCase() + name.slice(1);
    const confirmed = stepCounter === 0 || isGameWon ||
      await showConfirm(`Switch to ${label}? Your current progress will be lost.`, "Switch");
    if (confirmed) {
      const from = currentDifficulty;
      selectDifficulty(name);
      init();
      trackEvent("difficulty_changed", { from, to: name });
    }
  }

  function bindEvents() {
    colorButtons.forEach((btn) => {
      btn.addEventListener("click", handleColorClick);
    });

    restartBtn.addEventListener("click", handleRestartClick);
    newGameBtn.addEventListener("click", handleNewGameClick);
    undoBtnEl.addEventListener("click", undo);

    animationOptions.forEach((btn) => {
      btn.addEventListener("click", handleAnimationClick);
    });

    difficultyOptions.forEach((btn) => {
      btn.addEventListener("click", handleDifficultyClick);
    });

    confirmOkBtn.addEventListener("click", () => resolveConfirm(true));
    confirmCancelBtn.addEventListener("click", () => resolveConfirm(false));
    confirmBackdrop.addEventListener("click", (e) => {
      if (e.target === confirmBackdrop) resolveConfirm(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && confirmResolver) resolveConfirm(false);
    });

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", () => {
      setTimeout(handleResize, 100);
    });
    document.addEventListener("palettechange", handlePaletteChange);
  }

  bindEvents();
  selectAnimation(readSavedAnimation());
  const savedGame = readSavedGame();
  if (savedGame) {
    // setDifficulty + sync, not selectDifficulty: don't rewrite the
    // difficulty key for a game that may use a different difficulty.
    setDifficulty(savedGame.difficulty);
    syncDifficultyOptions();
    restoreGame(savedGame);
  } else {
    selectDifficulty(readSavedDifficulty());
    init();
  }
});
