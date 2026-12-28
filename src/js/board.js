(function() {
  const DIRECTIONS = [
    { x: 0, y: 1 },
    { x: 1, y: 0 },
    { x: 0, y: -1 },
    { x: -1, y: 0 }
  ];

  // All cells connected to (0, 0) that share fromColor, as [x, y] pairs.
  function floodRegion(board, width, height, fromColor) {
    const cells = [];
    const visited = new Uint8Array(width * height);
    const stack = [[0, 0]];
    while (stack.length > 0) {
      const [x, y] = stack.pop();
      const key = y * width + x;
      if (visited[key]) continue;
      visited[key] = 1;
      cells.push([x, y]);
      for (const dir of DIRECTIONS) {
        const nx = x + dir.x;
        const ny = y + dir.y;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && board[ny][nx] === fromColor) {
          stack.push([nx, ny]);
        }
      }
    }
    return cells;
  }

  function recolorRegion(board, cells, toColor) {
    for (const [x, y] of cells) {
      board[y][x] = toColor;
    }
  }

  // Deterministic RNG for tests / reproducible boards.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Greedy difficulty estimate: repeatedly pick the colour whose spill
  // expands the top-left region the most. A valid solution, so its
  // length is an upper bound on the optimal move count — and in
  // practice a good proxy for how hard a board feels.
  function estimateGreedyMoves(board, width, height, colors) {
    const b = board.map((row) => row.slice());
    let steps = 0;
    while (!b.every((row) => row.every((c) => c === b[0][0]))) {
      const region = floodRegion(b, width, height, b[0][0]);
      let best = null;
      let bestSize = -1;
      for (const candidate of colors.filter((c) => c !== b[0][0])) {
        const trial = b.map((row) => row.slice());
        recolorRegion(trial, region, candidate);
        const size = floodRegion(trial, width, height, candidate).length;
        if (size > bestSize) {
          bestSize = size;
          best = candidate;
        }
      }
      if (!best) break;
      recolorRegion(b, region, best);
      if (++steps > width * height * 2) break;
    }
    return steps;
  }

  // Generate a board by rejection sampling: fill cells uniformly at
  // random, keep the first board whose greedy difficulty estimate falls
  // in [minGreedy, maxGreedy]. Any board is solvable (picking a
  // neighbour's colour always grows the region), so no reverse
  // construction is needed — the greedy estimate is what makes the
  // difficulty level mean something.
  function generateBoard(config, rng) {
    const random = rng || Math.random;
    const { width, height, colors, minGreedy, maxGreedy, maxAttempts = 50 } = config;
    let lastBoard = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const board = Array(height)
        .fill(0)
        .map(() => Array(width).fill(0).map(() => colors[Math.floor(random() * colors.length)]));
      lastBoard = board;
      if (minGreedy === undefined || maxGreedy === undefined) {
        return { board };
      }
      const estimate = estimateGreedyMoves(board, width, height, colors);
      if (estimate >= minGreedy && estimate <= maxGreedy) {
        return { board };
      }
    }

    // All attempts fell outside the range; still return a board rather
    // than failing.
    return { board: lastBoard };
  }

  const ColorSpillBoard = { floodRegion, recolorRegion, generateBoard, estimateGreedyMoves, mulberry32 };

  if (typeof window !== "undefined") {
    window.ColorSpillBoard = ColorSpillBoard;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = ColorSpillBoard;
  }
})();
