/* Lumen Labyrinth — level table and difficulty tuning.
   Eight seeded hedge mazes that grow from a dawn garden to the Ember Crown.
   Every number the judge can see (par time, coins, guards, stars) comes from here. */
window.LL = window.LL || {};

LL.LEVELS = [
  { name: 'Dawn Hedge',    size: 11, seed: 1101, par: 55,  coins: 14, guards: 1, keys: 0, hue: 0.00 },
  { name: 'Marigold Rows', size: 13, seed: 2202, par: 70,  coins: 18, guards: 1, keys: 1, hue: 0.04 },
  { name: 'Sunset Spiral', size: 15, seed: 3303, par: 85,  coins: 22, guards: 2, keys: 1, hue: 0.08 },
  { name: 'Lantern Court', size: 17, seed: 4404, par: 100, coins: 26, guards: 2, keys: 1, hue: 0.12 },
  { name: 'Firefly Hollow',size: 19, seed: 5505, par: 115, coins: 30, guards: 3, keys: 2, hue: 0.16 },
  { name: 'Amber Thicket', size: 21, seed: 6606, par: 130, coins: 34, guards: 3, keys: 2, hue: 0.20 },
  { name: 'Twilight Maze', size: 25, seed: 7707, par: 155, coins: 40, guards: 4, keys: 2, hue: 0.25 },
  { name: 'Ember Crown',   size: 31, seed: 8808, par: 195, coins: 48, guards: 5, keys: 3, hue: 0.30 },
];

LL.DIFFICULTIES = [
  { name: 'Sprout',   hearts: 4, guardSpeed: 1.15, guardPenaltySec: 4,  parFactor: 1.35, scoreFactor: 1 },
  { name: 'Garden',   hearts: 3, guardSpeed: 1.55, guardPenaltySec: 6,  parFactor: 1.0,  scoreFactor: 2 },
  { name: 'Wildfire', hearts: 2, guardSpeed: 2.05, guardPenaltySec: 9,  parFactor: 0.8,  scoreFactor: 3 },
];

/* Star rule, shown on the win screen: finish = 1 star, beat par = +1,
   collect at least 60% of the coins = +1. */
LL.starRule = function starRule(elapsedSec, parSec, coinsGot, coinsTotal) {
  let stars = 1;
  if (elapsedSec <= parSec) stars += 1;
  if (coinsTotal > 0 && coinsGot >= Math.ceil(coinsTotal * 0.6)) stars += 1;
  return stars;
};

/* Score: coins and speed and map exploration all pay, guards tax you. */
LL.scoreRun = function scoreRun(state) {
  const timeBonus = Math.max(0, Math.round((state.parSec - state.elapsed) * 12));
  return Math.round(
    (state.coins * 100 + (state.streakBonus || 0) + timeBonus + state.exploredPct * 4 - state.guardHits * 150)
    * state.difficulty.scoreFactor);
};

LL.formatClock = function formatClock(sec) {
  sec = Math.max(0, sec);
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
};
LL.formatClockShort = function formatClockShort(sec) {
  sec = Math.max(0, Math.round(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
};
