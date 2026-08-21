const COLORS = ["red", "green", "blue", "yellow", "purple", "turquoise"];
const WIDTH = 20;
const HEIGHT = 20;
const CANVAS_WIDTH = 300;
const CANVAS_HEIGHT = 300;
const TEXT_WIDTH = 150;
const DIRECTIONS = [
    { // DOWN
        "x": 0,
        "y": 1
    },
    { // LEFT
        "x": 1,
        "y": 0
    },
    { // UP
      "x": 0,
      "y": -1
    },
    { // RIGHT
        "x": -1,
        "y": 0
    }
];

const table = Array(HEIGHT).fill(0).map(x => Array(WIDTH).fill("red"))
const startTable = Array(HEIGHT).fill(0).map(x => Array(WIDTH).fill("red"));
let stepCounter = 0;

function init() {
    stepCounter = 0;
    for(let i=0; i<HEIGHT; i++) {
        for(let j=0; j<WIDTH; j++) {
            table[i][j] = COLORS[Math.floor(Math.random() * COLORS.length)];
            startTable[i][j] = table[i][j];
        }
    }
    draw();
}

function restart() {
    stepCounter = 0;
    for(let i=0; i<HEIGHT; i++) {
        for(let j=0; j<WIDTH; j++) {
            table[i][j] = startTable[i][j];
        }
    }
    draw();
}

function draw() {
    const c = document.getElementById("myCanvas");
    const ctx = c.getContext("2d");
    const w = CANVAS_WIDTH / WIDTH;
    const h = CANVAS_HEIGHT / HEIGHT;
    for(let i=0; i<HEIGHT; i++) {
        for(let j=0; j<WIDTH; j++) {
            ctx.fillStyle = table[i][j]
            ctx.fillRect(i*w,j*h, w, h);
        }
    }
    const label = document.getElementById("stepCounter")
    label.textContent = stepCounter;
}

function drawReady() {
    const c = document.getElementById("myCanvas");
    const ctx = c.getContext("2d");
    ctx.font = "30px Arial";
    ctx.fillStyle = "black";
    ctx.fillText("Well done!", (CANVAS_WIDTH / 2) - (TEXT_WIDTH / 2), CANVAS_HEIGHT / 2);
}

function spill(toColor) {
    if (isReady()) {
        return;
    }
    const fromColor = table[0][0];
    stepCounter++;
    doSpill(0, 0, fromColor, toColor);
    draw();
    if (isReady()) {
        drawReady();
    }
}

function doSpill(x, y, fromColor, toColor) {
    if (fromColor === toColor) {
        return;
    }
    table[y][x] = toColor;
    for (let i in DIRECTIONS) {
        const direction = DIRECTIONS[i];
        const nx = x + direction.x;
        const ny = y + direction.y;
        if ((nx >= 0 && nx < WIDTH) && (ny >= 0 && ny < HEIGHT) && table[ny][nx] === fromColor) {
            doSpill(nx, ny, fromColor, toColor);
        }
    }
}

function isReady() {
    const start = table[0][0];
    for(let i=0; i<HEIGHT; i++) {
        for(let j=0; j<WIDTH; j++) {
            if (table[j][i] !== start) {
                return false;
            }
        }
    }
    return true;
}