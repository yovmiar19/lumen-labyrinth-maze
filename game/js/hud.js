/* HUD wiring: the big readable chips (time, steps, coins, keys, exit
   distance, hearts, score), toasts, the compass, and panel show/hide. */
window.LL = window.LL || {};

LL.el = function el(id) { return document.getElementById(id); };

LL.showOnly = function showOnly(panelId) {
  for (const id of ['menu', 'pause', 'win', 'lose']) {
    LL.el(id).classList.toggle('hidden', id !== panelId);
  }
};
LL.setHudVisible = function setHudVisible(visible) {
  for (const id of ['hud', 'mapbox', 'hint']) {
    LL.el(id).classList.toggle('hidden', !visible);
  }
  if (!visible) { LL.el('compass').classList.add('hidden'); LL.el('powerbar').classList.add('hidden'); }
};

let toastTimer = 0;
LL.toast = function toast(message, seconds) {
  const node = LL.el('toast');
  node.textContent = message;
  node.classList.remove('hidden');
  /* Restart the pop animation even for back-to-back toasts. */
  node.style.animation = 'none'; void node.offsetWidth; node.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.add('hidden'), (seconds || 2.4) * 1000);
};

LL.updateHud = function updateHud(state) {
  const level = LL.LEVELS[state.levelIndex];
  LL.el('h-time').textContent = LL.formatClock(state.elapsed);
  LL.el('h-time').style.color = state.elapsed > state.parSec ? '#d62828' : '';
  LL.el('h-par').textContent = 'par ' + LL.formatClockShort(state.parSec)
    + (state.elapsed > state.parSec ? ' · over par!' : '');
  LL.el('h-level').textContent = (state.levelIndex + 1) + ' / ' + LL.LEVELS.length;
  LL.el('h-lname').textContent = level.name;
  LL.el('h-steps').textContent = Math.floor(state.player.distanceWalked);
  LL.el('h-coins').textContent = state.coins + ' / ' + state.maze.coins.length;
  LL.el('h-coinsub').textContent = '+' + (state.coins * 100) + ' pts in coins';
  LL.el('h-keys').textContent = state.keysHeld;
  const gatesLeft = state.maze.gates.filter((g) => !g.open).length;
  LL.el('h-keysub').textContent = gatesLeft === 0 ? 'all gates open!'
    : state.keysHeld > 0 ? 'open the red gate!' : gatesLeft + ' locked gate' + (gatesLeft > 1 ? 's' : '');
  const exitCells = Math.hypot(state.maze.exit.x - state.player.x, state.maze.exit.y - state.player.y);
  LL.el('h-exit').textContent = Math.round(exitCells * 2) + ' m';
  LL.el('h-hearts').textContent = '♥'.repeat(Math.max(0, state.hearts))
    + '♡'.repeat(Math.max(0, state.difficulty.hearts - state.hearts));
  LL.el('h-score').textContent = 'score ' + LL.scoreRun(state).toLocaleString('en-US');
  LL.el('map-pct').textContent = state.explore.pct + '%';

  /* Active power-ups as pills, bottom-left. */
  const pills = Object.keys(state.powers)
    .filter((kind) => state.powers[kind] > 0)
    .map((kind) => '<div class="pw">' + LL.POWERUPS[kind].icon + ' ' + LL.POWERUPS[kind].name
      + ' · ' + Math.ceil(state.powers[kind]) + 's</div>')
    .join('');
  const bar = LL.el('powerbar');
  bar.innerHTML = pills;
  bar.classList.toggle('hidden', !pills);

  /* Sun Compass: arrow rotated relative to the camera, so up = away. */
  const compass = LL.el('compass');
  if (LL.powerActive(state, 'compass')) {
    compass.classList.remove('hidden');
    const toExit = Math.atan2(state.maze.exit.x - state.player.x,
                              state.maze.exit.y - state.player.y);
    const rel = toExit - state.cameraYaw;
    LL.el('compass-arrow').style.transform = 'rotate(' + (rel * 180 / Math.PI - 90) + 'deg)';
  } else {
    compass.classList.add('hidden');
  }
};

/* Level-select grid with earned stars; locked levels stay dimmed. */
LL.renderLevelGrid = function renderLevelGrid(progress, onPick) {
  const grid = LL.el('levelgrid');
  grid.innerHTML = '';
  LL.LEVELS.forEach((level, i) => {
    const unlocked = i === 0 || (progress.stars[i - 1] || 0) > 0;
    const btn = document.createElement('button');
    btn.className = unlocked ? '' : 'locked';
    const stars = progress.stars[i] || 0;
    btn.innerHTML = '<b>' + (unlocked ? (i + 1) : '🔒') + '</b><small>'
      + (unlocked ? ('★'.repeat(stars) + '☆'.repeat(3 - stars)) : level.size + '×' + level.size)
      + '</small>';
    btn.title = level.name + ' — ' + level.size + '×' + level.size;
    if (unlocked) btn.addEventListener('click', () => onPick(i));
    grid.appendChild(btn);
  });
};
