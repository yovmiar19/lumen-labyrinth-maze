/* Maze generation: seeded recursive backtracker on an odd grid, then a few
   walls are braided away so there are loops to outrun the owls through.
   Also BFS distances, the solution path, and item placement. */
window.LL = window.LL || {};

/* Small deterministic RNG so every level is the same maze for every player. */
LL.makeRng = function makeRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

LL.generateMaze = function generateMaze(level) {
  const size = level.size;
  const rng = LL.makeRng(level.seed);
  const grid = [];
  for (let y = 0; y < size; y++) grid.push(new Array(size).fill(1));

  /* Carve passages between rooms on odd coordinates. */
  const stack = [[1, 1]];
  grid[1][1] = 0;
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = dirs.filter(([dx, dy]) => {
      const nx = cx + dx, ny = cy + dy;
      return nx > 0 && ny > 0 && nx < size - 1 && ny < size - 1 && grid[ny][nx] === 1;
    });
    if (!options.length) { stack.pop(); continue; }
    const [dx, dy] = options[Math.floor(rng() * options.length)];
    grid[cy + dy / 2][cx + dx / 2] = 0;
    grid[cy + dy][cx + dx] = 0;
    stack.push([cx + dx, cy + dy]);
  }

  /* Braid: knock out ~8% of interior walls that join two open cells -> loops. */
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (grid[y][x] !== 1) continue;
      const joins = (grid[y][x - 1] === 0 && grid[y][x + 1] === 0)
        || (grid[y - 1][x] === 0 && grid[y + 1][x] === 0);
      if (joins && rng() < 0.09) grid[y][x] = 0;
    }
  }

  const start = { x: 1, y: 1 };
  const exit = { x: size - 2, y: size - 2 };
  const dist = LL.bfsDistances(grid, size, start);
  const solution = LL.bfsPath(grid, size, start, exit);
  const open = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (grid[y][x] === 0) open.push({ x, y, d: dist[y][x] });

  /* Locked gates sit ON the solution path; their keys hide off the path,
     nearer the start than the gate, so the detour is always possible. */
  const onSolution = new Set(solution.map((c) => c.x + ',' + c.y));
  const gates = [];
  const keys = [];
  const used = new Set([start.x + ',' + start.y, exit.x + ',' + exit.y]);
  for (let i = 0; i < level.keys; i++) {
    const frac = (i + 1) / (level.keys + 1);
    const idx = Math.min(solution.length - 3, Math.max(4, Math.floor(solution.length * frac)));
    const gate = solution[idx];
    if (!gate || used.has(gate.x + ',' + gate.y)) continue;
    used.add(gate.x + ',' + gate.y);
    gates.push({ x: gate.x, y: gate.y, open: false });
    const gateDist = dist[gate.y][gate.x];
    const keySpots = open.filter((c) => !onSolution.has(c.x + ',' + c.y)
      && !used.has(c.x + ',' + c.y) && c.d > 3 && c.d < gateDist);
    const spot = keySpots.length
      ? keySpots[Math.floor(rng() * keySpots.length)]
      : open[Math.floor(open.length / 3)];
    used.add(spot.x + ',' + spot.y);
    keys.push({ x: spot.x, y: spot.y, taken: false });
  }

  /* Coins favour dead ends and far corners so exploring pays. */
  const coinSpots = open.filter((c) => !used.has(c.x + ',' + c.y) && c.d > 2)
    .map((c) => ({ ...c, w: rng() + (LL.openNeighbours(grid, size, c.x, c.y) === 1 ? 0.9 : 0) }))
    .sort((a, b) => b.w - a.w)
    .slice(0, level.coins);
  const coins = coinSpots.map((c) => { used.add(c.x + ',' + c.y); return { x: c.x, y: c.y, taken: false }; });

  /* One of each power-up, scattered mid-maze. */
  const powerKinds = ['compass', 'boots', 'map', 'freeze'];
  const powers = [];
  for (const kind of powerKinds) {
    const spots = open.filter((c) => !used.has(c.x + ',' + c.y) && c.d > 4);
    if (!spots.length) break;
    const spot = spots[Math.floor(rng() * spots.length)];
    used.add(spot.x + ',' + spot.y);
    powers.push({ x: spot.x, y: spot.y, kind, taken: false });
  }

  /* Guards start far from Pip, spread across the maze. */
  const guardStarts = open.filter((c) => c.d > size * 0.7 && !used.has(c.x + ',' + c.y))
    .sort((a, b) => b.d - a.d);
  const guards = [];
  for (let i = 0; i < level.guards && guardStarts.length; i++) {
    const pick = guardStarts[Math.floor((i + 0.5) * guardStarts.length / level.guards)] || guardStarts[0];
    guards.push({ x: pick.x, y: pick.y });
  }

  return { size, grid, start, exit, solution, dist, gates, keys, coins, powers, guards, openCount: open.length };
};

LL.openNeighbours = function openNeighbours(grid, size, x, y) {
  let n = 0;
  if (x > 0 && grid[y][x - 1] === 0) n++;
  if (x < size - 1 && grid[y][x + 1] === 0) n++;
  if (y > 0 && grid[y - 1][x] === 0) n++;
  if (y < size - 1 && grid[y + 1][x] === 0) n++;
  return n;
};

LL.bfsDistances = function bfsDistances(grid, size, from) {
  const dist = Array.from({ length: size }, () => new Array(size).fill(-1));
  const queue = [from];
  dist[from.y][from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.x + dx, ny = c.y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      if (grid[ny][nx] === 1 || dist[ny][nx] !== -1) continue;
      dist[ny][nx] = dist[c.y][c.x] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
};

/* Shortest path as a list of cells, used for gates, demo mode and guard brains. */
LL.bfsPath = function bfsPath(grid, size, from, to, blocked) {
  const key = (x, y) => y * size + x;
  const prev = new Map();
  const seen = new Set([key(from.x, from.y)]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    if (c.x === to.x && c.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.x + dx, ny = c.y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      if (grid[ny][nx] === 1 || seen.has(key(nx, ny))) continue;
      if (blocked && blocked.has(nx + ',' + ny)) continue;
      seen.add(key(nx, ny));
      prev.set(key(nx, ny), c);
      queue.push({ x: nx, y: ny });
    }
  }
  if (!seen.has(key(to.x, to.y))) return [];
  const path = [];
  let cur = to;
  while (cur) { path.push(cur); cur = prev.get(key(cur.x, cur.y)); }
  return path.reverse();
};
