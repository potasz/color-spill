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

  // A connected subregion of `region` containing (0, 0), with exactly
  // targetSize cells, grown by picking random frontier cells one at a
  // time. The result is a blobby, irregular region rather than a neat
  // ring (or a DFS snake covering whole rows).
  function chooseSubregion(region, width, height, targetSize, rng) {
    const inRegion = new Set(region.map(([x, y]) => y * width + x));
    const keyOf = (x, y) => y * width + x;
    const selected = new Set([keyOf(0, 0)]);
    const order = [[0, 0]];
    const frontier = new Set();
    const addFrontier = (x, y) => {
      for (const dir of DIRECTIONS) {
        const nx = x + dir.x;
        const ny = y + dir.y;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && inRegion.has(keyOf(nx, ny)) && !selected.has(keyOf(nx, ny))) {
          frontier.add(keyOf(nx, ny));
        }
      }
    };
    addFrontier(0, 0);
    while (order.length < targetSize && frontier.size > 0) {
      const keys = [...frontier];
      const key = keys[Math.floor(rng() * keys.length)];
      frontier.delete(key);
      if (selected.has(key)) continue;
      selected.add(key);
      order.push([key % width, Math.floor(key / width)]);
      addFrontier(key % width, Math.floor(key / width));
    }
    return order;
  }

  // Generate a board by reverse flood-fill: start solved, then repeatedly
  // *split* the top-left region — recolor a proper connected subregion
  // containing (0, 0) to a new colour, leaving the rest behind. A forward
  // spill to the region's previous colour undoes exactly one split, so
  // replaying the recorded before-colours in reverse is a solution and
  // the optimal solution uses at most `moves` moves.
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
      const baseColor = colors[Math.floor(random() * colors.length)];
      const board = Array(height)
        .fill(0)
        .map(() => Array(width).fill(baseColor));
      const beforeColors = [];

      for (let step = 0; step < moves; step++) {
        const region = floodRegion(board, width, height, board[0][0]);
        if (region.length <= 1) break;

        // Shrink the region by 3–20% per split so `moves` splits are
        // achievable without collapsing to a single cell too early.
        // If no colour is legal for a large subregion (its boundary
        // touches too many older layers), retry with a smaller one,
        // which is mostly surrounded by the just-peeled layer.
        // Shrink gently once the region is small, otherwise it collapses
        // to a single cell long before the move budget runs out.
        const keepRange = region.length > 40 ? [0.85, 0.98] : [0.92, 0.99];
        let targetSize = Math.max(
          1,
          Math.min(
            region.length - 1,
            Math.round(region.length * (keepRange[0] + random() * (keepRange[1] - keepRange[0])))
          )
        );
        let applied = false;
        for (let trySubregion = 0; trySubregion < 15 && !applied; trySubregion++) {
          // Retry a few different shapes at the same size first; only
          // shrink after three misses, so the region stays thick.
          if (trySubregion > 0 && trySubregion % 3 === 0 && targetSize > 1) {
            targetSize = Math.max(1, Math.floor(targetSize * 0.85));
          }
          const subregion = chooseSubregion(region, width, height, targetSize, random);
          if (subregion.length !== targetSize) break;

          // The new colour must not appear in any cell bordering the
          // subregion: otherwise recoloring it would merge it with that
          // neighbouring layer, and a forward spill would no longer undo
          // exactly this split. (Cells bordering the wider region but not
          // the subregion are the previous region's colour, which is safe.)
          const inSubregion = new Set(subregion.map(([x, y]) => y * width + x));
          const boundaryColors = new Set();
          for (const [x, y] of subregion) {
            for (const dir of DIRECTIONS) {
              const nx = x + dir.x;
              const ny = y + dir.y;
              if (nx >= 0 && nx < width && ny >= 0 && ny < height && !inSubregion.has(ny * width + nx)) {
                boundaryColors.add(board[ny][nx]);
              }
            }
          }
          const candidates = colors.filter((c) => c !== board[0][0] && !boundaryColors.has(c));
          if (candidates.length === 0) {
            if (targetSize <= 1) break;
            continue;
          }
          const candidate = candidates[Math.floor(random() * candidates.length)];
          beforeColors.push(board[0][0]);
          recolorRegion(board, subregion, candidate);
          applied = true;
        }
        if (!applied) break;
      }

      const result = { board, solution: beforeColors.slice().reverse() };
      lastResult = result;

      const distinct = new Set(board.flat()).size;
      const regionFraction = floodRegion(board, width, height, board[0][0]).length / total;
      if (
        beforeColors.length >= Math.ceil(moves * 0.5) &&
        distinct >= minDistinctColors &&
        regionFraction <= maxRegionFraction
      ) {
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
