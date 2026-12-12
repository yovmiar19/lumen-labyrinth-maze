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
  if (!visible) {
    LL.el('compass').classList.add('hidden');
    LL.el('powerbar').classList.add('hidden');
    LL.el('exit-pointer').classList.add('hidden');
    LL.el('popups').innerHTML = '';
  }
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

/* Floating payoff text (+100, streak flames) that rises and fades. */
let popupCount = 0;
LL.popup = function popup(text, cls) {
  const box = LL.el('popups');
  while (box.children.length >= 5) box.removeChild(box.firstChild);
  const node = document.createElement('div');
  node.className = 'popup' + (cls ? ' ' + cls : '');
  node.textContent = text;
  node.style.left = ((popupCount++ % 5) - 2) * 74 + 'px';
  box.appendChild(node);
  setTimeout(() => node.remove(), 1950);
};

LL.updateHud = function updateHud(state) {
  const level = LL.LEVELS[state.levelIndex];
  LL.el('h-time').textContent = LL.formatClock(state.elapsed);
  LL.el('h-time').style.color = state.elapsed > state.parSec ? '#d62828' : '';
  LL.el('h-par').textContent = 'par ' + LL.formatClockShort(state.parSec)
    + (state.elapsed > state.parSec ? ' · over par!' : '');
  /* Par bar: the race against par, visible without reading the clock. */
  const parFill = LL.el('parfill');
  parFill.style.width = Math.min(100, state.elapsed / state.parSec * 100) + '%';
  parFill.classList.toggle('over', state.elapsed > state.parSec);
  LL.el('h-level').textContent = (state.levelIndex + 1) + ' / ' + LL.LEVELS.length;
  LL.el('h-lname').textContent = level.name;
  LL.el('h-steps').textContent = Math.floor(state.player.distanceWalked);
  LL.el('h-coins').textContent = state.coins + ' / ' + state.maze.coins.length;
  const streakOn = state.streak >= 2 && state.streakIn > 0;
  LL.el('h-coinsub').textContent = streakOn
    ? '🔥 streak x' + state.streak + ' — keep grabbing!'
    : '+' + (state.coins * 100 + (state.streakBonus || 0)) + ' pts in coins';
  LL.el('h-coinsub').classList.toggle('streak', streakOn);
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

  /* EXIT edge pointer: always on while playing, clamped to the screen
     edge in the exit's direction, so the way out is marked even when
     the portal and its beacon are off-screen behind the hedges. */
  const pointer = LL.el('exit-pointer');
  if (state.mode === 'playing' && exitCells > 1.4) {
    pointer.classList.remove('hidden');
    const rel = Math.atan2(state.maze.exit.x - state.player.x,
                           state.maze.exit.y - state.player.y) - state.cameraYaw;
    const dx = Math.sin(rel), dy = -Math.cos(rel); // screen dir: up = away from camera
    const cx = window.innerWidth / 2, cy = window.innerHeight * 0.46;
    const maxX = window.innerWidth - 372; // stay clear of the minimap
    const tEdge = Math.min(
      dx > 0.01 ? (maxX - cx) / dx : dx < -0.01 ? (86 - cx) / dx : 1e9,
      dy > 0.01 ? (window.innerHeight - 86 - cy) / dy : dy < -0.01 ? (182 - cy) / dy : 1e9); // below the toast
    pointer.style.left = (cx + dx * tEdge) + 'px';
    pointer.style.top = (cy + dy * tEdge) + 'px';
    LL.el('exit-pointer-arrow').style.transform =
      'rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI) + 'deg)';
    LL.el('exit-pointer-text').textContent = 'EXIT ' + Math.round(exitCells * 2) + 'm';
  } else {
    pointer.classList.add('hidden');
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
