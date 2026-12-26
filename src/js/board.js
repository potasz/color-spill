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

  function shuffled(values, rng) {
    const copy = values.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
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

  // Generate a board by reverse flood-fill: start solved, apply `moves`
  // spills from the top-left. Replaying the history in reverse is a
  // solution, so the optimal solution uses at most `moves` moves.
  function generateBoard(config, rng) {
    const random = rng || Math.random;
    const {
      width,
      height,
      colors,
      moves,
      maxRegionFraction = 0.45,
      minDistinctColors = 3,
      maxAttempts = 20
    } = config;
    const total = width * height;
    let lastResult = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const board = Array(height)
        .fill(0)
        .map(() => Array(width).fill(colors[Math.floor(random() * colors.length)]));
      const history = [];

      for (let step = 0; step < moves; step++) {
        const fromColor = board[0][0];
        const region = floodRegion(board, width, height, fromColor);
        if (region.length >= total) break;

        let accepted = false;
        for (const candidate of shuffled(colors.filter((c) => c !== fromColor), random)) {
          const trial = board.map((row) => row.slice());
          recolorRegion(trial, region, candidate);
          const newSize = floodRegion(trial, width, height, candidate).length;
          if (newSize > region.length) {
            recolorRegion(board, region, candidate);
            history.push(candidate);
            accepted = true;
            break;
          }
        }
        if (!accepted) break;
      }

      const result = { board, solution: history.slice().reverse() };
      lastResult = result;

      const distinct = new Set(board.flat()).size;
      const regionFraction = floodRegion(board, width, height, board[0][0]).length / total;
      if (history.length > 0 && distinct >= minDistinctColors && regionFraction <= maxRegionFraction) {
        return result;
      }
    }

    // All attempts failed the quality checks; still return a valid,
    // reverse-generated board rather than failing.
    return lastResult;
  }

  const ColorSpillBoard = { floodRegion, generateBoard, mulberry32 };

  if (typeof window !== "undefined") {
    window.ColorSpillBoard = ColorSpillBoard;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = ColorSpillBoard;
  }
})();
