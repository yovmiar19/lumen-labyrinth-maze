/* Lumen Labyrinth — game state machine and main loop.
   Menu -> playing -> pause / win / lose, eight levels, three difficulties.
   Demo query (?demo=1&level=3&reveal=0.6&screen=play|menu|win) poses a real
   mid-run scene for screenshots: same code, same render, no compositing. */
window.LL = window.LL || {};

const params = new URLSearchParams(window.location.search);
const DEMO = params.get('demo') === '1';

const progress = loadProgress();
function loadProgress() {
  try {
    const raw = window.localStorage.getItem('lumen-labyrinth-progress');
    if (raw) return JSON.parse(raw);
  } catch (err) { /* private mode: progress just does not persist */ }
  return { stars: {}, bestScore: 0, ghosts: {} };
}
function saveProgress() {
  try { window.localStorage.setItem('lumen-labyrinth-progress', JSON.stringify(progress)); }
  catch (err) { /* ignore */ }
}

const state = {
  mode: 'menu',           // menu | playing | paused | won | lost
  levelIndex: 0,
  difficultyIndex: 1,
  difficulty: LL.DIFFICULTIES[1],
  maze: null, player: null, guards: [], explore: null,
  clock: 0, elapsed: 0, parSec: 60,
  coins: 0, coinCombo: 0, keysHeld: 0, hearts: 3, guardHits: 0,
  streak: 0, streakIn: 0, streakBonus: 0, bestStreak: 0, dashing: false,
  lastCellKey: '', deadEndHintIn: 0,
  powers: { compass: 0, boots: 0, map: 0, freeze: 0 },
  cameraYaw: Math.PI * 0.75, cameraPitch: 0.60, cameraDist: 22,
  rng: LL.makeRng(999),
  gateHintIn: 0, stepSoundIn: 0,
  exploredPct: 0,
};
window.LL.state = state; /* handy for play-testing in devtools */

function startLevel(levelIndex, difficultyIndex) {
  state.levelIndex = levelIndex;
  state.difficultyIndex = difficultyIndex;
  state.difficulty = LL.DIFFICULTIES[difficultyIndex];
  const level = LL.LEVELS[levelIndex];
  state.maze = LL.generateMaze(level);
  state.player = LL.createPlayer(state.maze);
  state.rng = LL.makeRng(level.seed * 31 + 7);
  state.guards = LL.createGuards(state.maze, state.difficulty, state.rng);
  state.explore = LL.createExploration(state.maze);
  state.elapsed = 0;
  state.parSec = Math.round(level.par * state.difficulty.parFactor);
  state.coins = 0; state.coinCombo = 0; state.keysHeld = 0;
  state.streak = 0; state.streakIn = 0; state.streakBonus = 0; state.bestStreak = 0;
  state.dashing = false; state.lastCellKey = ''; state.deadEndHintIn = 0;
  const savedGhost = (progress.ghosts || {})[levelIndex];
  state.explore.ghost = savedGhost ? savedGhost.trail : null;
  state.hearts = state.difficulty.hearts;
  state.guardHits = 0;
  state.powers = { compass: 0, boots: 0, map: 0, freeze: 0 };
  /* Face down the first corridor so W immediately runs into the maze. */
  const firstSteps = state.maze.solution[Math.min(3, state.maze.solution.length - 1)];
  state.cameraYaw = Math.atan2(firstSteps.x - state.maze.start.x,
                               firstSteps.y - state.maze.start.y);
  state.player.heading = state.cameraYaw;
  state.cameraPitch = 0.60;
  state.cameraDist = level.size >= 25 ? 27 : 22;
  LL.revealAround(state.explore, state.maze, state.maze.start.x, state.maze.start.y, 3);
  LL.recordTrailPoint(state.explore, state.player);
  LL.renderer3d.buildLevel(state);
  state.mode = 'playing';
  LL.showOnly(null);
  LL.setHudVisible(true);
  LL.updateHud(state);
  LL.drawMinimap(LL.el('minimap'), state);
}

function toMenu() {
  state.mode = 'menu';
  LL.setHudVisible(false);
  LL.showOnly('menu');
  LL.renderLevelGrid(progress, (i) => { LL.audio.ensureStarted(); LL.audio.click(); startLevel(i, state.difficultyIndex); });
  /* Live maze behind the menu so the first screen is already the game. */
  if (!state.maze) {
    state.maze = LL.generateMaze(LL.LEVELS[2]);
    state.player = LL.createPlayer(state.maze);
    state.guards = LL.createGuards(state.maze, state.difficulty, state.rng);
    state.explore = LL.createExploration(state.maze);
    poseDemoRun(0.45);
    LL.renderer3d.buildLevel(state);
  }
}

/* Pose a believable mid-run: Pip partway along the solution, map partly
   filled, some coins banked, timer running. Used by the menu backdrop
   and by ?demo=1 screenshots — always the real game rendering itself. */
function poseDemoRun(revealFrac) {
  const maze = state.maze;
  const path = maze.solution;
  const idx = Math.max(2, Math.min(path.length - 3, Math.floor(path.length * revealFrac)));
  const here = path[idx];
  state.player.x = here.x; state.player.y = here.y;
  const ahead = path[Math.min(path.length - 1, idx + 2)];
  state.player.heading = Math.atan2(ahead.x - here.x, ahead.y - here.y);
  state.cameraYaw = state.player.heading;
  state.explore = LL.createExploration(maze);
  for (let i = 0; i <= idx; i++) {
    LL.revealAround(state.explore, maze, path[i].x, path[i].y, 3);
    state.explore.trail.push({ x: path[i].x, y: path[i].y });
  }
  state.player.distanceWalked = idx * 1.15;
  state.elapsed = state.parSec * revealFrac * 0.92;
  let banked = 0;
  for (const coin of maze.coins) {
    const nearPath = path.slice(0, idx).some((c) => Math.hypot(c.x - coin.x, c.y - coin.y) < 2.2);
    if (nearPath && banked < Math.ceil(maze.coins.length * 0.45)) { coin.taken = true; banked++; }
  }
  state.coins = banked;
  /* One key in paw if a locked gate still waits ahead. */
  if (maze.gates.some((g) => !g.open) && maze.keys.length) {
    const keyItem = maze.keys.find((k) => !k.taken);
    if (keyItem) { keyItem.taken = true; state.keysHeld = 1; }
  }
  /* Bring one owl into frame near Pip so the threat reads in screenshots. */
  if (state.guards.length) {
    const owlSpot = path[Math.min(path.length - 1, idx + 5)];
    state.guards[0].x = owlSpot.x; state.guards[0].y = owlSpot.y;
    state.guards[0].heading = Math.atan2(here.x - owlSpot.x, here.y - owlSpot.y);
    LL.revealAround(state.explore, maze, owlSpot.x, owlSpot.y, 2);
  }
  state.exploredPct = state.explore.pct;
  /* A hot coin streak and a best-run ghost to race, as a real mid-run
     of a returning player would have; dead ends already found are ✕-ed. */
  state.streak = 6; state.streakIn = 4; state.bestStreak = 6; state.streakBonus = 150;
  if (!state.explore.ghost) {
    state.explore.ghost = path.filter((c, i) => i % 2 === 0 || i === path.length - 1)
      .map((c) => ({ x: c.x, y: c.y }));
  }
  let marked = 0;
  for (const key of state.explore.seen) {
    if (marked >= 4) break;
    const [x, y] = key.split(',').map(Number);
    if (LL.markDeadEnd(state.explore, maze, x, y)) marked++;
  }
}

function winLevel() {
  state.mode = 'won';
  const stars = LL.starRule(state.elapsed, state.parSec, state.coins, state.maze.coins.length);
  const score = LL.scoreRun(state);
  progress.stars[state.levelIndex] = Math.max(progress.stars[state.levelIndex] || 0, stars);
  progress.bestScore = Math.max(progress.bestScore, score);
  /* Save this run as the ghost to race next time, if it is the fastest. */
  progress.ghosts = progress.ghosts || {};
  const oldGhost = progress.ghosts[state.levelIndex];
  const newBest = !oldGhost || state.elapsed < oldGhost.time;
  if (newBest && state.explore.trail.length > 4) {
    progress.ghosts[state.levelIndex] = {
      time: state.elapsed,
      trail: state.explore.trail.filter((c, i) => i % 2 === 0).slice(0, 450),
    };
  }
  saveProgress();
  LL.audio.win();
  for (let i = 0; i < stars; i++) LL.audio.star(i);
  LL.renderer3d.burstConfetti(state);
  const isLast = state.levelIndex >= LL.LEVELS.length - 1;
  LL.el('win-title').textContent = isLast ? '👑 EMBER CROWN CLAIMED!' : 'LEVEL ' + (state.levelIndex + 1) + ' COMPLETE!';
  LL.el('win-stars').innerHTML = '★'.repeat(stars) + '<span class="dim">' + '★'.repeat(3 - stars) + '</span>';
  LL.el('win-stats').innerHTML =
    '⏱ Time <b>' + LL.formatClock(state.elapsed) + '</b> (par ' + LL.formatClockShort(state.parSec) + ')<br>'
    + '👣 Steps <b>' + Math.floor(state.player.distanceWalked) + '</b> · 🪙 Coins <b>'
    + state.coins + ' / ' + state.maze.coins.length + '</b><br>'
    + '🗺 Map explored <b>' + state.explore.pct + '%</b> · ❤ Hearts left <b>' + state.hearts + '</b><br>'
    + '🏅 Score <b>' + score.toLocaleString('en-US') + '</b>'
    + ' · 🔥 Best streak <b>x' + state.bestStreak + '</b><br>'
    + (newBest ? '👻 <b>NEW BEST GHOST!</b> Race it next run!'
               : '👻 Ghost to beat: <b>' + LL.formatClock(oldGhost.time) + '</b>')
    + (stars < 3 ? '<br><small>Beat par + grab 60% of coins for ★★★</small>' : '<br><small>Perfect run!</small>');
  LL.el('btn-next').textContent = isLast ? '↻ PLAY AGAIN FROM LEVEL 1' : 'NEXT LEVEL ' + (state.levelIndex + 2) + ' ➜';
  LL.showOnly('win');
}

function loseLevel() {
  state.mode = 'lost';
  LL.audio.lose();
  LL.el('lose-stats').innerHTML =
    'The patrol owls caught Pip on <b>' + LL.LEVELS[state.levelIndex].name + '</b>.<br>'
    + '⏱ ' + LL.formatClock(state.elapsed) + ' · 👣 ' + Math.floor(state.player.distanceWalked)
    + ' steps · 🪙 ' + state.coins + ' coins · 🗺 ' + state.explore.pct + '% explored';
  LL.showOnly('lose');
}

function pauseGame() {
  if (state.mode !== 'playing') return;
  state.mode = 'paused';
  LL.el('pause-stats').innerHTML =
    LL.LEVELS[state.levelIndex].name + ' · ⏱ ' + LL.formatClock(state.elapsed)
    + ' · 🪙 ' + state.coins + ' · 🗺 ' + state.explore.pct + '%';
  LL.showOnly('pause');
}
function resumeGame() {
  if (state.mode !== 'paused') return;
  state.mode = 'playing';
  LL.showOnly(null);
}

/* ---------- pickups, gates, owls, exit ---------- */
function checkInteractions(dt) {
  const p = state.player;
  const maze = state.maze;
  state.gateHintIn -= dt;

  for (const coin of maze.coins) {
    if (!coin.taken && Math.hypot(coin.x - p.x, coin.y - p.y) < 0.62) {
      coin.taken = true;
      state.coins++;
      state.coinCombo++;
      /* Coin streak: grab the next coin within 4s to keep the flame
         alive; each link adds +10 bonus (capped), shown as a popup. */
      state.streak = state.streakIn > 0 ? state.streak + 1 : 1;
      state.streakIn = 4;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      const bonus = Math.min(90, (state.streak - 1) * 10);
      state.streakBonus += bonus;
      LL.audio.coin(state.streak);
      LL.popup('+' + (100 + bonus) + ' 🪙' + (state.streak >= 3 ? ' 🔥x' + state.streak : ''),
        state.streak >= 3 ? 'streak' : '');
      if (state.coins % 10 === 0) LL.toast('🪙 ' + state.coins + ' COINS! +' + (state.coins * 100) + ' pts');
    }
  }
  for (const keyItem of maze.keys) {
    if (!keyItem.taken && Math.hypot(keyItem.x - p.x, keyItem.y - p.y) < 0.7) {
      keyItem.taken = true;
      state.keysHeld++;
      LL.audio.key();
      LL.toast('🗝 GOT THE KEY! Find the red GATE!');
    }
  }
  for (const power of maze.powers) {
    if (!power.taken && Math.hypot(power.x - p.x, power.y - p.y) < 0.72) {
      power.taken = true;
      LL.audio.power();
      LL.toast(LL.applyPowerup(state, power.kind), 3);
    }
  }
  for (const gate of maze.gates) {
    if (gate.open) continue;
    const near = Math.hypot(gate.x - p.x, gate.y - p.y) < 1.25;
    if (near && state.keysHeld > 0) {
      gate.open = true;
      state.keysHeld--;
      LL.audio.gateOpen();
      LL.toast('🔓 GATE OPEN! The way is clear!');
    } else if (near && state.gateHintIn <= 0) {
      state.gateHintIn = 3;
      LL.audio.gateLocked();
      LL.toast('🔒 LOCKED GATE — you need a 🗝 KEY!');
    }
  }

  if (p.invulnerableIn > 0) p.invulnerableIn -= dt;
  const owl = LL.guardTouchingPlayer(state.guards, p);
  if (owl && p.invulnerableIn <= 0 && !LL.powerActive(state, 'freeze')) {
    state.hearts--;
    state.guardHits++;
    state.elapsed += state.difficulty.guardPenaltySec;
    p.invulnerableIn = 2.2;
    state.coinCombo = 0;
    state.streak = 0; state.streakIn = 0;
    LL.audio.hoot();
    LL.audio.hurt();
    LL.toast('🦉 CAUGHT! −1 ❤ and +' + state.difficulty.guardPenaltySec + 's on the clock!', 2.8);
    /* The owl flutters off so one touch is never a double hit. */
    LL.guardPickTarget(owl, maze, state.rng, closedGateSet());
    if (state.hearts <= 0) { loseLevel(); return; }
  }

  if (Math.hypot(maze.exit.x - p.x, maze.exit.y - p.y) < 0.72) winLevel();
}

function closedGateSet() {
  return new Set(state.maze.gates.filter((g) => !g.open).map((g) => g.x + ',' + g.y));
}

/* ---------- input: keys, mouse-drag camera, wheel zoom, buttons ---------- */
const keysDown = new Set();
window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
  keysDown.add(k);
  LL.audio.ensureStarted();
  if (k === 'p' || k === 'escape') { state.mode === 'paused' ? resumeGame() : pauseGame(); }
  if (k === 'r' && (state.mode === 'playing' || state.mode === 'paused')) startLevel(state.levelIndex, state.difficultyIndex);
  if (k === 'm') toggleSound();
  if (k === 'enter' && state.mode === 'menu') startLevel(0, state.difficultyIndex);
});
window.addEventListener('keyup', (event) => keysDown.delete(event.key.toLowerCase()));

let dragging = false, dragX = 0, dragY = 0;
const canvas = LL.el('gl');
canvas.addEventListener('pointerdown', (event) => {
  dragging = true; dragX = event.clientX; dragY = event.clientY;
  canvas.setPointerCapture(event.pointerId);
  LL.audio.ensureStarted();
});
canvas.addEventListener('pointermove', (event) => {
  if (!dragging) return;
  state.cameraYaw -= (event.clientX - dragX) * 0.0055;
  state.cameraPitch = Math.max(0.38, Math.min(1.25, state.cameraPitch + (event.clientY - dragY) * 0.004));
  dragX = event.clientX; dragY = event.clientY;
});
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  state.cameraDist = Math.max(11, Math.min(38, state.cameraDist + Math.sign(event.deltaY) * 2.2));
}, { passive: false });

function toggleSound() {
  LL.audio.muted = !LL.audio.muted;
  LL.el('btn-sound').textContent = LL.audio.muted ? '🔇' : '🔊';
}

function wireButtons() {
  const click = (id, fn) => LL.el(id).addEventListener('click', () => {
    LL.audio.ensureStarted(); LL.audio.click(); fn();
  });
  click('btn-play', () => startLevel(0, state.difficultyIndex));
  click('btn-pause', pauseGame);
  click('btn-resume', resumeGame);
  click('btn-restart', () => startLevel(state.levelIndex, state.difficultyIndex));
  click('btn-pause-restart', () => startLevel(state.levelIndex, state.difficultyIndex));
  click('btn-menu', toMenu);
  click('btn-pause-menu', toMenu);
  click('btn-win-menu', toMenu);
  click('btn-lose-menu', toMenu);
  click('btn-retry', () => startLevel(state.levelIndex, state.difficultyIndex));
  click('btn-replay', () => startLevel(state.levelIndex, state.difficultyIndex));
  click('btn-next', () => startLevel((state.levelIndex + 1) % LL.LEVELS.length, state.difficultyIndex));
  LL.el('btn-sound').addEventListener('click', toggleSound);
  LL.el('diffrow').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      LL.audio.ensureStarted(); LL.audio.click();
      state.difficultyIndex = Number(btn.dataset.diff);
      state.difficulty = LL.DIFFICULTIES[state.difficultyIndex];
      LL.el('diffrow').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b === btn));
    });
  });
}

/* ---------- per-frame update ---------- */
function updatePlaying(dt) {
  state.elapsed += dt;
  LL.tickPowerups(state, dt);
  if (state.streakIn > 0) {
    state.streakIn -= dt;
    if (state.streakIn <= 0) state.streak = 0;
  }
  state.deadEndHintIn -= dt;

  /* Camera-relative movement: W runs away from the camera, into the maze. */
  let ix = 0, iz = 0;
  if (keysDown.has('w') || keysDown.has('arrowup')) iz += 1;
  if (keysDown.has('s') || keysDown.has('arrowdown')) iz -= 1;
  if (keysDown.has('a') || keysDown.has('arrowleft')) ix -= 1;
  if (keysDown.has('d') || keysDown.has('arrowright')) ix += 1;
  if (ix || iz) {
    const len = Math.hypot(ix, iz);
    ix /= len; iz /= len;
    const sin = Math.sin(state.cameraYaw), cos = Math.cos(state.cameraYaw);
    let speed = 3.1;
    if (LL.powerActive(state, 'boots')) speed *= 1.55;
    state.dashing = keysDown.has('shift');
    if (state.dashing) speed *= 1.45;
    const vx = (sin * iz + cos * ix) * speed;
    const vy = (cos * iz - sin * ix) * speed;
    LL.movePlayer(state.player, state.maze, vx, vy, dt);
    state.stepSoundIn -= dt;
    if (state.player.moving && state.stepSoundIn <= 0) {
      state.stepSoundIn = keysDown.has('shift') ? 0.19 : 0.27;
      LL.audio.footstep();
    }
  } else {
    state.player.moving = false;
    state.dashing = false;
    state.coinCombo = Math.max(0, state.coinCombo - dt * 2);
  }

  const cell = LL.playerCell(state.player);
  /* Blunder into a dead end once and the map remembers it with a ✕. */
  const cellKey = cell.x + ',' + cell.y;
  if (cellKey !== state.lastCellKey) {
    state.lastCellKey = cellKey;
    if (LL.markDeadEnd(state.explore, state.maze, cell.x, cell.y)
        && state.deadEndHintIn <= 0) {
      state.deadEndHintIn = 5;
      LL.toast('↩ DEAD END! Marked ✕ on your map — turn back!', 2.2);
    }
  }
  LL.revealAround(state.explore, state.maze, cell.x, cell.y, 3);
  LL.recordTrailPoint(state.explore, state.player);
  state.exploredPct = state.explore.pct;

  LL.updateGuards(state.guards, state.maze, dt,
    LL.powerActive(state, 'freeze'), state.rng, closedGateSet());
  checkInteractions(dt);
  LL.updateHud(state);
  LL.drawMinimap(LL.el('minimap'), state);
}

let lastTime = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  state.clock += dt;
  /* Demo posing freezes the simulation (owls cannot catch the posed fox)
     while the render clock keeps coins, portal and pollen animating. */
  if (state.mode === 'playing' && !DEMO) updatePlaying(dt);
  if (state.mode === 'menu' && state.maze) {
    /* Slow orbit over the sunset maze behind the menu. */
    state.cameraYaw += dt * 0.07;
    state.cameraDist = 30;
    state.cameraPitch = 0.95;
    LL.updateGuards(state.guards, state.maze, dt, false, state.rng, closedGateSet());
  }
  if (state.maze) LL.renderer3d.sync(state, state.mode === 'paused' ? 0 : dt);
}

/* ---------- boot (normal play, or a posed demo scene for screenshots) ---------- */
LL.renderer3d.init(canvas);
wireButtons();
window.addEventListener('resize', () => LL.renderer3d.resize());

if (DEMO) {
  const levelIndex = Math.max(0, Math.min(LL.LEVELS.length - 1, Number(params.get('level') || 3) - 1));
  const reveal = Math.max(0.05, Math.min(0.95, Number(params.get('reveal') || 0.6)));
  const screen = params.get('screen') || 'play';
  startLevel(levelIndex, 1);
  poseDemoRun(reveal);
  if (params.get('compass') === '1') state.powers.compass = 15;
  if (params.get('boots') === '1') state.powers.boots = 8;
  if (params.get('freeze') === '1') state.powers.freeze = 6;
  if (params.get('dist')) state.cameraDist = Number(params.get('dist'));
  if (params.get('pitch')) state.cameraPitch = Number(params.get('pitch'));
  if (params.get('yaw')) state.cameraYaw += Number(params.get('yaw'));
  if (params.get('yawabs')) state.cameraYaw = Number(params.get('yawabs'));
  if (screen === 'menu') {
    state.mode = 'menu';
    LL.setHudVisible(false);
    LL.showOnly('menu');
    LL.renderLevelGrid(progress, () => {});
    /* Unlock the whole grid visually for the menu shot via earned stars. */
    progress.stars = { 0: 3, 1: 3, 2: 2, 3: 2, 4: 1 };
    LL.renderLevelGrid(progress, () => {});
  } else if (screen === 'win') {
    state.player.x = state.maze.exit.x; state.player.y = state.maze.exit.y;
    state.elapsed = state.parSec * 0.78;
    state.coins = Math.ceil(state.maze.coins.length * 0.72);
    LL.updateHud(state);
    LL.drawMinimap(LL.el('minimap'), state);
    winLevel();
  } else {
    LL.toast(params.get('toast') || '🗝 KEY GOT! Follow the EXIT beacon ↑', 60);
    /* Mid-streak payoff popups, as a coin grab a second ago left them. */
    const demoPopups = () => {
      LL.popup('+150 🪙 🔥x6', 'streak');
      setTimeout(() => LL.popup('+140 🪙 🔥x5', 'streak'), 320);
    };
    demoPopups();
    setInterval(demoPopups, 2400); /* demo posing loop, like the 60s toast */
    LL.updateHud(state);
    LL.drawMinimap(LL.el('minimap'), state);
  }
  /* Settle the camera instantly so the first frame is the posed shot. */
  LL.renderer3d.sync(state, 0);
} else {
  toMenu();
}
requestAnimationFrame(frame);
