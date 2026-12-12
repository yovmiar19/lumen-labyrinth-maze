/* Power-ups scattered through the maze. Each one is a glowing floating
   charm in 3D, a toast when grabbed, and a timed entry in the power bar. */
window.LL = window.LL || {};

LL.POWERUPS = {
  compass: { icon: '🧭', name: 'Sun Compass', seconds: 18, color: 0x2ee66b,
             blurb: '🧭 SUN COMPASS — arrow points to the EXIT!' },
  boots:   { icon: '🥾', name: 'Ember Boots', seconds: 10, color: 0xff8c42,
             blurb: '🥾 EMBER BOOTS — Pip runs much faster!' },
  map:     { icon: '🗺', name: 'Firefly Map', seconds: 8,  color: 0x4dc9ff,
             blurb: '🗺 FIREFLY MAP — whole maze revealed!' },
  freeze:  { icon: '❄',  name: 'Frost Bell',  seconds: 7,  color: 0xc77dff,
             blurb: '❄ FROST BELL — the owls are frozen!' },
};

LL.applyPowerup = function applyPowerup(state, kind) {
  const def = LL.POWERUPS[kind];
  state.powers[kind] = def.seconds;
  return def.blurb;
};

/* Tick every active power down; returns the kinds that just expired. */
LL.tickPowerups = function tickPowerups(state, dt) {
  const expired = [];
  for (const kind of Object.keys(state.powers)) {
    if (state.powers[kind] > 0) {
      state.powers[kind] -= dt;
      if (state.powers[kind] <= 0) { state.powers[kind] = 0; expired.push(kind); }
    }
  }
  return expired;
};

LL.powerActive = function powerActive(state, kind) {
  return state.powers[kind] > 0;
};
