document.addEventListener('DOMContentLoaded', function() {
  const COLORS = ["red", "green", "blue", "yellow", "purple", "turquoise"];
  const GRID_WIDTH = 20;
  const GRID_HEIGHT = 20;

  const POP_CONFIG = {
    amplitude: 0.35,
    cellDurationMs: 300
  };

  const DIRECTIONS = [
    { x: 0, y: 1 },
    { x: 1, y: 0 },
    { x: 0, y: -1 },
    { x: -1, y: 0 }
  ];

  const animationFactories = {
    ripple: createRippleAnimation,
    border: createBorderPulseAnimation,
    flash: createFlashAnimation,
    pop: createPopAnimation,
    off: createOffAnimation
  };
  let currentAnimation = createBorderPulseAnimation();

  const table = Array(GRID_HEIGHT).fill(0).map(() => Array(GRID_WIDTH));
  const startTable = Array(GRID_HEIGHT).fill(0).map(() => Array(GRID_WIDTH));
  let stepCounter = 0;
  let isGameWon = false;
  let cellTransitions = null;
  let pendingSpill = null;
  let activeSpill = false;
  let activeAnimation = null;
  let spillGeneration = 0;

  const canvas = document.getElementById("myCanvas");
  const ctx = canvas.getContext("2d");
  const stepCounterEl = document.getElementById("stepCounter");
  const colorButtons = document.querySelectorAll(".color-btn");
  const restartBtn = document.getElementById("restartBtn");
  const newGameBtn = document.getElementById("newGameBtn");
  const animationOptions = document.querySelectorAll(".animation-option");

  let canvasDisplayWidth = 0;
  let canvasDisplayHeight = 0;
  let cellWidth = 0;
  let cellHeight = 0;

  const colorRgbCache = new Map();
  const cssCache = new Map();

  let CELL_CENTERS = null;

  function colorToRgb(name) {
    const cached = colorRgbCache.get(name);
    if (cached) return cached;
    const hex = getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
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
    const value = getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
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
    const lastStart = baseStart + Math.max(0, cells.length - 1) * staggerMs;
    for (let i = 0; i < cells.length; i++) {
      const [x, y] = cells[i];
      transitions.set(y * GRID_WIDTH + x, {
        start: baseStart + i * staggerMs,
        fromColor,
        toColor,
        durationMs
      });
    }
    return { transitions, totalMs: (lastStart - baseStart) + durationMs };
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

  function setAnimation(name) {
    const factory = animationFactories[name] || createRippleAnimation;
    currentAnimation = factory();
  }

  function createOffAnimation() {
    return {
      plan() {},
      buildTransitions() {
        return { transitions: new Map(), totalMs: 0 };
      },
      sampleColor(transition) {
        return getCSSColor(transition.toColor);
      }
    };
  }

  function createBasePopAnimation(config = {}) {
    const cellDurationMs = config.cellDurationMs || POP_CONFIG.cellDurationMs;
    return {
      plan() {},
      buildTransitions(cells, fromColor, toColor, baseStart) {
        return buildStaggeredTransitions(cells, fromColor, toColor, baseStart, 0, cellDurationMs);
      },
      sampleColor: standardSampleColor
    };
  }
  function createBorderPulseAnimation() {
    const CELL_DURATION_MS = 180;
    const BASE_RING_STAGGER_MS = 50;
    const MAX_TOTAL_DURATION_MS = 800;
    
    return {
      cellDurationMs: CELL_DURATION_MS,

      plan() {},

      buildTransitions(cells, fromColor, toColor, baseStart) {
        const getCentroid = () => {
          let sumX = 0, sumY = 0;
          for (const [x, y] of cells) {
            sumX += x;
            sumY += y;
          }
          return { cx: sumX / cells.length, cy: sumY / cells.length };
        };
        
        const distToCenter = (x, y, center) => Math.sqrt((x - center.cx) ** 2 + (y - center.cy) ** 2);
        
        const centroid = getCentroid();
        const ordered = cells
          .map(([x, y]) => [x, y, distToCenter(x, y, centroid)])
          .sort((a, b) => a[2] - b[2]);

        const scaledStaggerMs = BASE_RING_STAGGER_MS * (40 / cells.length);
        
        // Scale all start offsets so the last cell's full duration fits
        // within the cap, instead of truncating transitions mid-flight.
        const offsets = ordered.map(([, , depth], i) => depth * scaledStaggerMs + i * 1);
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
          transitions.set(y * GRID_WIDTH + x, { start, fromColor, toColor, durationMs: this.cellDurationMs });
        }
        return { transitions, totalMs: Math.min((lastStart - baseStart) + CELL_DURATION_MS, MAX_TOTAL_DURATION_MS) };
      },

      sampleColor: standardSampleColor
    };
  }

  function createFlashAnimation() {
    return {
      cellDurationMs: 360,

      plan() {},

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
    const base = createBasePopAnimation();
    base.sampleScale = function(transition, now) {
      const t = progress(transition, now);
      return 1 + POP_CONFIG.amplitude * Math.sin(Math.PI * t);
    };
    return base;
  }

  function setupHighDPICanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    canvasDisplayWidth = rect.width;
    canvasDisplayHeight = rect.height;
    cellWidth = canvasDisplayWidth / GRID_WIDTH;
    cellHeight = canvasDisplayHeight / GRID_HEIGHT;

    CELL_CENTERS = new Array(GRID_HEIGHT * GRID_WIDTH);
    for (let i = 0; i < CELL_CENTERS.length; i++) {
      const x = Math.floor(i / GRID_WIDTH);
      const y = i % GRID_WIDTH;
      CELL_CENTERS[i] = {
        cx: (y + 0.5) * cellWidth,
        cy: (x + 0.5) * cellHeight
      };
    }

    canvas.width = canvasDisplayWidth * dpr;
    canvas.height = canvasDisplayHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resetState() {
    stepCounter = 0;
    isGameWon = false;
    document.body.classList.remove("win-animation");
    cellTransitions = null;
    pendingSpill = null;
    activeSpill = false;
    activeAnimation = null;
    // Invalidate any rAF loop still running from a previous game.
    spillGeneration++;
  }

  function init() {
    resetState();
    for (let i = 0; i < GRID_HEIGHT; i++) {
      for (let j = 0; j < GRID_WIDTH; j++) {
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        table[i][j] = color;
        startTable[i][j] = color;
      }
    }

    setupHighDPICanvas();
    draw();
    updateStepCounter();
  }

  function restart() {
    resetState();
    for (let i = 0; i < GRID_HEIGHT; i++) {
      for (let j = 0; j < GRID_WIDTH; j++) {
        table[i][j] = startTable[i][j];
      }
    }

    setupHighDPICanvas();
    draw();
    updateStepCounter();
  }

  function draw() {
    ctx.clearRect(0, 0, canvasDisplayWidth, canvasDisplayHeight);
    const now = performance.now();

    for (let i = 0; i < GRID_HEIGHT; i++) {
      for (let j = 0; j < GRID_WIDTH; j++) {
        const key = i * GRID_WIDTH + j;
        const transition = cellTransitions && cellTransitions.get(key);
        const animation = activeAnimation || currentAnimation;

        ctx.fillStyle = transition
          ? animation.sampleColor(transition, now)
          : getCSSColor(table[i][j]);

        const cx = CELL_CENTERS[key].cx;
        const cy = CELL_CENTERS[key].cy;
        
        let scale = 1;
        if (transition && animation.sampleScale) {
          const calculatedScale = animation.sampleScale(transition, now);
          if (calculatedScale !== 1) {
            scale = calculatedScale;
          }
        }

        const w = cellWidth * scale;
        const h = cellHeight * scale;
        ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
      }
    }
  }

  function drawReady() {
    const fontSize = Math.min(canvasDisplayWidth, canvasDisplayHeight) / 10;
    ctx.font = `${fontSize}px Arial`;
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-primary').trim() || "#1a1a2e";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Well done!", canvasDisplayWidth / 2, canvasDisplayHeight / 2);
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
    animation.plan(cells);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commitSpill(cells, toColor);
      return;
    }

    activeSpill = true;
    activeAnimation = animation;
    const baseStart = performance.now();
    const { transitions, totalMs } = animation.buildTransitions(cells, fromColor, toColor, baseStart);
    cellTransitions = transitions;

    if (totalMs === 0) {
      finishAnimatedSpill(cells, toColor, generation);
      return;
    }

    function frame(now) {
      if (generation !== spillGeneration) return;
      draw();
      if (now - baseStart < totalMs) {
        requestAnimationFrame(frame);
      } else {
        finishAnimatedSpill(cells, toColor, generation);
      }
    }

    requestAnimationFrame(frame);

    if (navigator.vibrate) {
      navigator.vibrate(10);
    }
  }

  function collectSpill(fromColor) {
    const cells = [];
    const visited = new Uint8Array(GRID_WIDTH * GRID_HEIGHT);
    const stack = [[0, 0]];
    while (stack.length > 0) {
      const [x, y] = stack.pop();
      const key = y * GRID_WIDTH + x;
      if (visited[key]) continue;
      visited[key] = 1;
      cells.push([x, y]);
      for (let i = 0; i < DIRECTIONS.length; i++) {
        const dir = DIRECTIONS[i];
        const nx = x + dir.x;
        const ny = y + dir.y;
        if (nx >= 0 && nx < GRID_WIDTH && ny >= 0 && ny < GRID_HEIGHT && table[ny][nx] === fromColor) {
          stack.push([nx, ny]);
        }
      }
    }
    return cells;
  }

  function finishAnimatedSpill(cells, toColor, generation) {
    if (generation !== undefined && generation !== spillGeneration) return;
    cellTransitions = null;
    activeAnimation = null;
    activeSpill = false;
    commitSpill(cells, toColor);
  }

  function commitSpill(cells, toColor) {
    for (const [x, y] of cells) {
      table[y][x] = toColor;
    }
    draw();
    updateStepCounter();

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
      isGameWon = true;
      drawReady();
      triggerWinAnimation();
    }
  }

  function isReady() {
    const start = table[0][0];
    for (let i = 0; i < GRID_HEIGHT; i++) {
      for (let j = 0; j < GRID_WIDTH; j++) {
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

  function triggerWinAnimation() {
    document.body.classList.add("win-animation");
    setTimeout(() => {
      document.body.classList.remove("win-animation");
    }, 3000);
  }

  function handleColorClick(e) {
    spill(e.currentTarget.dataset.color);
  }

  function handleRestartClick() {
    if (window.confirm("Restart this game? Your current progress will be lost.")) {
      restart();
    }
  }

  function handleNewGameClick() {
    if (window.confirm("Start a new game? Your current progress will be lost.")) {
      init();
    }
  }

  function handleResize() {
    setupHighDPICanvas();
    draw();
    if (isGameWon) {
      drawReady();
    }
  }

  function selectAnimation(name) {
    setAnimation(name);
    animationOptions.forEach((btn) => {
      const isActive = btn.dataset.animation === name;
      btn.setAttribute("aria-checked", isActive ? "true" : "false");
      btn.tabIndex = isActive ? 0 : -1;
    });
  }

  function handleAnimationClick(e) {
    selectAnimation(e.currentTarget.dataset.animation);
  }

  function bindEvents() {
    colorButtons.forEach((btn) => {
      btn.addEventListener("click", handleColorClick);
    });

    restartBtn.addEventListener("click", handleRestartClick);
    newGameBtn.addEventListener("click", handleNewGameClick);

    animationOptions.forEach((btn) => {
      btn.addEventListener("click", handleAnimationClick);
    });

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", () => {
      setTimeout(handleResize, 100);
    });
  }

  bindEvents();
  init();
});
