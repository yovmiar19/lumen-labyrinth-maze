/* The minimap that fills as you go: unexplored maze stays dark purple,
   corridors Pip has seen light up, the walked trail is drawn in orange,
   and YOU / EXIT / KEY / GUARD markers stay readable at a glance. */
window.LL = window.LL || {};

LL.createExploration = function createExploration(maze) {
  return {
    seen: new Set(),       // "x,y" cells revealed so far
    trail: [],             // walked positions, oldest first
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

  /* The orange trail of everywhere Pip has walked. */
  if (state.explore.trail.length > 1) {
    ctx.strokeStyle = '#ff7b1c';
    ctx.lineWidth = Math.max(2.2, cell * 0.34);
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
    if (!keyItem.taken) marker(keyItem.x, keyItem.y, '#ffd700', Math.max(3.4, cell * 0.3) * pulse, '#7a5200');
  }
  marker(maze.exit.x, maze.exit.y, '#2ee66b', Math.max(5.5, cell * 0.46) * pulse, '#ffffff');
  ctx.fillStyle = '#063d1e';
  ctx.font = '900 ' + Math.max(8, cell * 0.52) + 'px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('E', (maze.exit.x + 0.5) * cell, (maze.exit.y + 0.54) * cell);

  for (const guard of state.guards) {
    if (!revealAll && !state.explore.seen.has(Math.round(guard.x) + ',' + Math.round(guard.y))) continue;
    marker(guard.x, guard.y, LL.powerActive(state, 'freeze') ? '#9be7ff' : '#c77dff',
      Math.max(3.6, cell * 0.32));
  }

  /* YOU: big orange fox dot with a white ring and a heading tick. */
  const p = state.player;
  marker(p.x, p.y, '#ff8c42', Math.max(5.5, cell * 0.44), '#ffffff');
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo((p.x + 0.5) * cell, (p.y + 0.5) * cell);
  ctx.lineTo((p.x + 0.5 + Math.sin(p.heading) * 0.55) * cell,
             (p.y + 0.5 + Math.cos(p.heading) * 0.55) * cell);
  ctx.stroke();
};
