document.addEventListener('DOMContentLoaded', function() {
  const COLORS = ["red", "green", "blue", "yellow", "purple", "turquoise"];
  const GRID_WIDTH = 20;
  const GRID_HEIGHT = 20;

  const DIRECTIONS = [
    { x: 0, y: 1 },
    { x: 1, y: 0 },
    { x: 0, y: -1 },
    { x: -1, y: 0 }
  ];

  const table = Array(GRID_HEIGHT).fill(0).map(() => Array(GRID_WIDTH).fill("red"));
  const startTable = Array(GRID_HEIGHT).fill(0).map(() => Array(GRID_WIDTH).fill("red"));
  let stepCounter = 0;
  let isGameWon = false;

  const canvas = document.getElementById("myCanvas");
  const ctx = canvas.getContext("2d");
  const stepCounterEl = document.getElementById("stepCounter");
  const colorButtons = document.querySelectorAll(".color-btn");
  const restartBtn = document.getElementById("restartBtn");
  const newGameBtn = document.getElementById("newGameBtn");

  let canvasDisplayWidth = 0;
  let canvasDisplayHeight = 0;
  let cellWidth = 0;
  let cellHeight = 0;

  function getCSSColor(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
  }

  function setupHighDPICanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    canvasDisplayWidth = rect.width;
    canvasDisplayHeight = rect.height;
    cellWidth = canvasDisplayWidth / GRID_WIDTH;
    cellHeight = canvasDisplayHeight / GRID_HEIGHT;

    canvas.width = canvasDisplayWidth * dpr;
    canvas.height = canvasDisplayHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function init() {
    stepCounter = 0;
    isGameWon = false;
    document.body.classList.remove("win-animation");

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
    stepCounter = 0;
    isGameWon = false;
    document.body.classList.remove("win-animation");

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

    for (let i = 0; i < GRID_HEIGHT; i++) {
      for (let j = 0; j < GRID_WIDTH; j++) {
        ctx.fillStyle = getCSSColor(table[i][j]);
        ctx.fillRect(j * cellWidth, i * cellHeight, cellWidth, cellHeight);
      }
    }
  }

  function drawReady() {
    const fontSize = Math.min(canvasDisplayWidth, canvasDisplayHeight) / 10;
    ctx.font = `${fontSize}px Arial`;
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--text-primary").trim();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Well done!", canvasDisplayWidth / 2, canvasDisplayHeight / 2);
  }

  function spill(toColor) {
    if (isGameWon || isReady()) {
      return;
    }

    const fromColor = table[0][0];
    if (fromColor === toColor) {
      return;
    }

    stepCounter++;
    doSpill(0, 0, fromColor, toColor);
    setupHighDPICanvas();
    draw();
    updateStepCounter();

    if (navigator.vibrate) {
      navigator.vibrate(10);
    }

    if (isReady()) {
      isGameWon = true;
      drawReady();
      triggerWinAnimation();
    }
  }

  function doSpill(x, y, fromColor, toColor) {
    if (fromColor === toColor) {
      return;
    }

    table[y][x] = toColor;

    for (let i = 0; i < DIRECTIONS.length; i++) {
      const dir = DIRECTIONS[i];
      const nx = x + dir.x;
      const ny = y + dir.y;

      if (nx >= 0 && nx < GRID_WIDTH && ny >= 0 && ny < GRID_HEIGHT && table[ny][nx] === fromColor) {
        doSpill(nx, ny, fromColor, toColor);
      }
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
    const color = e.currentTarget.dataset.color;
    spill(color);
  }

  function handleResize() {
    setupHighDPICanvas();
    draw();
    if (isGameWon) {
      drawReady();
    }
  }

  function bindEvents() {
    colorButtons.forEach(btn => {
      btn.addEventListener("click", handleColorClick);
      btn.addEventListener("touchstart", () => {}, { passive: true });
    });

    restartBtn.addEventListener("click", restart);
    newGameBtn.addEventListener("click", init);

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", () => {
      setTimeout(handleResize, 100);
    });
  }

  bindEvents();
  init();
});