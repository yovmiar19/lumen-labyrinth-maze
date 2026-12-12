/* Patrol owls: they wander the corridors on BFS paths, and if one gets
   close to Pip it hoots, steals seconds off the clock and costs a heart.
   Frozen owls (Frost Bell) stop dead and turn icy blue. */
window.LL = window.LL || {};

LL.createGuards = function createGuards(maze, difficulty, rng) {
  return maze.guards.map((spot, i) => ({
    id: i,
    x: spot.x, y: spot.y,           // continuous cell coordinates
    path: [], pathIndex: 0,
    speed: difficulty.guardSpeed * (0.9 + rng() * 0.25),
    heading: rng() * Math.PI * 2,
    bobPhase: rng() * Math.PI * 2,
    repathIn: 0,
  }));
};

/* Pick a far-ish open cell and BFS to it; closed gates block owls too. */
LL.guardPickTarget = function guardPickTarget(guard, maze, rng, blocked) {
  for (let tries = 0; tries < 12; tries++) {
    const x = 1 + Math.floor(rng() * (maze.size - 2));
    const y = 1 + Math.floor(rng() * (maze.size - 2));
    if (maze.grid[y][x] !== 0) continue;
    const path = LL.bfsPath(maze.grid, maze.size,
      { x: Math.round(guard.x), y: Math.round(guard.y) }, { x, y }, blocked);
    if (path.length > 5) { guard.path = path; guard.pathIndex = 1; return; }
  }
  guard.path = []; guard.pathIndex = 0;
};

LL.updateGuards = function updateGuards(guards, maze, dt, frozen, rng, blocked) {
  for (const guard of guards) {
    guard.bobPhase += dt * (frozen ? 0.6 : 5);
    if (frozen) continue;
    guard.repathIn -= dt;
    if (!guard.path.length || guard.pathIndex >= guard.path.length || guard.repathIn <= 0) {
      LL.guardPickTarget(guard, maze, rng, blocked);
      guard.repathIn = 9 + rng() * 6;
    }
    const target = guard.path[guard.pathIndex];
    if (!target) continue;
    const dx = target.x - guard.x, dy = target.y - guard.y;
    const dist = Math.hypot(dx, dy);
    const step = guard.speed * dt;
    if (dist <= step) {
      guard.x = target.x; guard.y = target.y; guard.pathIndex++;
    } else {
      guard.x += (dx / dist) * step;
      guard.y += (dy / dist) * step;
      guard.heading = Math.atan2(dx, dy);
    }
  }
};

/* Returns the guard touching Pip (within 0.55 cells), or null. */
LL.guardTouchingPlayer = function guardTouchingPlayer(guards, player) {
  for (const guard of guards) {
    if (Math.hypot(guard.x - player.x, guard.y - player.y) < 0.55) return guard;
  }
  return null;
};
