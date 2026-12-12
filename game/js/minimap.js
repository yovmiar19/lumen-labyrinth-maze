/* The minimap that fills as you go: unexplored maze stays dark purple,
   corridors Pip has seen light up, the walked trail is drawn in orange,
   and YOU / EXIT / KEY / GUARD markers stay readable at a glance. */
window.LL = window.LL || {};

LL.createExploration = function createExploration(maze) {
  return {
    seen: new Set(),       // "x,y" cells revealed so far
    trail: [],             // walked positions, oldest first
    deadEnds: new Set(),   // "x,y" dead ends Pip has blundered into (drawn as ✕)
    ghost: null,           // best-run trail from a previous clear, or null
    totalOpen: maze.openCount,
    pct: 0,
  };
};

/* Reveal a disc of cells around Pip (hedges included, so walls draw too). */
LL.revealAround = function revealAround(explore, maze, cx, cy, radius) {
  let added = 0;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= maze.size || y >= maze.size) continue;
      if (Math.hypot(x - cx, y - cy) > radius + 0.4) continue;
      const key = x + ',' + y;
      if (!explore.seen.has(key)) { explore.seen.add(key); added++; }
    }
  }
  let openSeen = 0;
  for (const key of explore.seen) {
    const [x, y] = key.split(',').map(Number);
    if (maze.grid[y][x] === 0) openSeen++;
  }
  explore.pct = Math.min(100, Math.round(openSeen / explore.totalOpen * 100));
  return added;
};

/* A dead end is an open cell with exactly one open neighbour (start and
   exit excluded). Marking the ones Pip finds turns the minimap into a
   memory: the ✕ says "not this way" on the next attempt. */
LL.isDeadEnd = function isDeadEnd(maze, x, y) {
  if (maze.grid[y][x] !== 0) return false;
  if ((x === maze.start.x && y === maze.start.y) || (x === maze.exit.x && y === maze.exit.y)) return false;
  let open = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < maze.size && ny < maze.size && maze.grid[ny][nx] === 0) open++;
  }
  return open === 1;
};
LL.markDeadEnd = function markDeadEnd(explore, maze, x, y) {
  const key = x + ',' + y;
  if (explore.deadEnds.has(key) || !LL.isDeadEnd(maze, x, y)) return false;
  explore.deadEnds.add(key);
  return true;
};

LL.revealEverything = function revealEverything(explore, maze) {
  for (let y = 0; y < maze.size; y++)
    for (let x = 0; x < maze.size; x++) explore.seen.add(x + ',' + y);
  explore.pct = 100;
};

LL.recordTrailPoint = function recordTrailPoint(explore, player) {
  const last = explore.trail[explore.trail.length - 1];
  if (!last || Math.hypot(player.x - last.x, player.y - last.y) > 0.35) {
    explore.trail.push({ x: player.x, y: player.y });
    if (explore.trail.length > 900) explore.trail.shift();
  }
};

LL.drawMinimap = function drawMinimap(canvas, state) {
  const ctx = canvas.getContext('2d');
  const maze = state.maze;
  const W = canvas.width;
  const cell = W / maze.size;
  const revealAll = LL.powerActive(state, 'map');

  ctx.fillStyle = '#241232';
  ctx.fillRect(0, 0, W, W);

  /* Seen cells: warm path tiles, deep-green hedges. */
  for (let y = 0; y < maze.size; y++) {
    for (let x = 0; x < maze.size; x++) {
      if (!revealAll && !state.explore.seen.has(x + ',' + y)) continue;
      ctx.fillStyle = maze.grid[y][x] === 1 ? '#1e6b34' : ((x + y) % 2 ? '#ffe3ae' : '#ffd98f');
      ctx.fillRect(x * cell, y * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }

  /* Locked gates draw as red bars until opened. */
  for (const gate of maze.gates) {
    if (!revealAll && !state.explore.seen.has(gate.x + ',' + gate.y)) continue;
    ctx.fillStyle = gate.open ? '#7ed491' : '#e63946';
    ctx.fillRect(gate.x * cell + 1, gate.y * cell + 1, cell - 2, cell - 2);
  }

  /* Coins still on the floor, only where explored. */
  ctx.fillStyle = '#ffb703';
  for (const coin of maze.coins) {
    if (coin.taken) continue;
    if (!revealAll && !state.explore.seen.has(coin.x + ',' + coin.y)) continue;
    ctx.beginPath();
    ctx.arc((coin.x + 0.5) * cell, (coin.y + 0.5) * cell, Math.max(1.6, cell * 0.16), 0, 7);
    ctx.fill();
  }

  /* Your best clear, replayed as a dashed cyan ghost to race against. */
  if (state.explore.ghost && state.explore.ghost.length > 1) {
    ctx.strokeStyle = '#4dc9ff';
    ctx.lineWidth = Math.max(2, cell * 0.26);
    ctx.setLineDash([cell * 0.55, cell * 0.42]);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    state.explore.ghost.forEach((p, i) => {
      const px = (p.x + 0.5) * cell, py = (p.y + 0.5) * cell;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* Dead ends Pip has found: red ✕, so the map remembers for you. */
  ctx.strokeStyle = '#e63946';
  ctx.lineWidth = Math.max(2.2, cell * 0.2);
  ctx.lineCap = 'round';
  for (const key of state.explore.deadEnds) {
    const [x, y] = key.split(',').map(Number);
    const cx = (x + 0.5) * cell, cy = (y + 0.5) * cell, r = Math.max(3.4, cell * 0.3);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }

  /* The orange trail of everywhere Pip has walked. */
  if (state.explore.trail.length > 1) {
    ctx.strokeStyle = '#ff7b1c';
    ctx.lineWidth = Math.max(2.8, cell * 0.42);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    state.explore.trail.forEach((p, i) => {
      const px = (p.x + 0.5) * cell, py = (p.y + 0.5) * cell;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  const marker = (x, y, color, r, ring) => {
    ctx.beginPath();
    ctx.arc((x + 0.5) * cell, (y + 0.5) * cell, r, 0, 7);
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = ring || '#fff'; ctx.stroke();
  };

  /* Keys pulse gold; the EXIT is a big green ring that is always marked,
     because the beacon in the sky already gives it away. */
  const pulse = 1 + Math.sin(state.clock * 5) * 0.18;
  for (const keyItem of maze.keys) {
    if (!keyItem.taken) marker(keyItem.x, keyItem.y, '#ffd700', Math.max(4.4, cell * 0.36) * pulse, '#7a5200');
  }
  marker(maze.exit.x, maze.exit.y, '#2ee66b', Math.max(7.5, cell * 0.58) * pulse, '#ffffff');
  ctx.fillStyle = '#063d1e';
  ctx.font = '900 ' + Math.max(10, cell * 0.66) + 'px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('E', (maze.exit.x + 0.5) * cell, (maze.exit.y + 0.54) * cell);

  for (const guard of state.guards) {
    if (!revealAll && !state.explore.seen.has(Math.round(guard.x) + ',' + Math.round(guard.y))) continue;
    marker(guard.x, guard.y, LL.powerActive(state, 'freeze') ? '#9be7ff' : '#c77dff',
      Math.max(4.6, cell * 0.38));
  }

  /* YOU: big orange fox dot with a white ring and a heading tick. */
  const p = state.player;
  marker(p.x, p.y, '#ff8c42', Math.max(7, cell * 0.54) * (1 + Math.sin(state.clock * 6) * 0.07), '#ffffff');
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo((p.x + 0.5) * cell, (p.y + 0.5) * cell);
  ctx.lineTo((p.x + 0.5 + Math.sin(p.heading) * 0.55) * cell,
             (p.y + 0.5 + Math.cos(p.heading) * 0.55) * cell);
  ctx.stroke();
};
