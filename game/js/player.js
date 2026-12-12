/* Pip the lantern fox: continuous movement with circle-vs-wall collision,
   step counting, and the camera-relative steering the keys feed into. */
window.LL = window.LL || {};

LL.createPlayer = function createPlayer(maze) {
  return {
    x: maze.start.x, y: maze.start.y,
    heading: Math.PI * 0.75,
    radius: 0.30,
    distanceWalked: 0,       // in cells; the HUD shows it as STEPS
    trotPhase: 0,
    moving: false,
    invulnerableIn: 0,
  };
};

/* A cell blocks Pip if it is a hedge wall or a still-locked gate. */
LL.cellBlocksPlayer = function cellBlocksPlayer(maze, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= maze.size || cy >= maze.size) return true;
  if (maze.grid[cy][cx] === 1) return true;
  for (const gate of maze.gates) {
    if (!gate.open && gate.x === cx && gate.y === cy) return true;
  }
  return false;
};

/* Slide along walls: try the full move, then each axis on its own. */
LL.movePlayer = function movePlayer(player, maze, vx, vy, dt) {
  const tryMove = (nx, ny) => {
    const r = player.radius;
    const corners = [
      [nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r],
      [nx, ny - r], [nx, ny + r], [nx - r, ny], [nx + r, ny],
    ];
    for (const [px, py] of corners) {
      if (LL.cellBlocksPlayer(maze, Math.floor(px + 0.5), Math.floor(py + 0.5))) return false;
    }
    return true;
  };
  const ox = player.x, oy = player.y;
  let nx = ox + vx * dt, ny = oy + vy * dt;
  if (!tryMove(nx, ny)) {
    if (tryMove(nx, oy)) ny = oy;
    else if (tryMove(ox, ny)) nx = ox;
    else { nx = ox; ny = oy; }
  }
  player.distanceWalked += Math.hypot(nx - ox, ny - oy);
  player.moving = Math.hypot(nx - ox, ny - oy) > 0.0005;
  if (player.moving) {
    player.heading = Math.atan2(nx - ox, ny - oy);
    player.trotPhase += dt * 13;
  }
  player.x = nx; player.y = ny;
};

/* Which maze cell Pip is standing in right now. */
LL.playerCell = function playerCell(player) {
  return { x: Math.round(player.x), y: Math.round(player.y) };
};
