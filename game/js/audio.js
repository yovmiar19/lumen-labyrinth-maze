/* All sound is synthesised with WebAudio — footsteps, coin chimes, the key
   jingle, owl hoots and a little sunset arpeggio. No audio files at all. */
window.LL = window.LL || {};

LL.audio = {
  ctx: null, muted: false, stepFlip: false,

  ensureStarted() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol || 0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  },

  footstep() { this.stepFlip = !this.stepFlip; this.tone(this.stepFlip ? 150 : 125, 0.07, 'triangle', 0.035, 90); },
  coin(combo) { const base = 880 + Math.min(combo || 0, 10) * 60; this.tone(base, 0.12, 'sine', 0.14); this.tone(base * 1.5, 0.18, 'sine', 0.11, null, 0.06); },
  key() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.14, null, i * 0.08)); },
  gateOpen() { this.tone(220, 0.4, 'sawtooth', 0.05, 440); this.tone(440, 0.3, 'triangle', 0.12, 660, 0.15); },
  gateLocked() { this.tone(180, 0.15, 'square', 0.06, 140); this.tone(180, 0.15, 'square', 0.06, 140, 0.18); },
  power() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'sine', 0.13, null, i * 0.07)); },
  hoot() { this.tone(392, 0.22, 'sine', 0.16, 330); this.tone(392, 0.3, 'sine', 0.16, 294, 0.28); },
  hurt() { this.tone(320, 0.3, 'sawtooth', 0.1, 110); },
  dash() { this.tone(300, 0.18, 'sine', 0.06, 700); },
  click() { this.tone(740, 0.06, 'triangle', 0.08); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.15, null, i * 0.13)); },
  lose() { [440, 392, 330, 262].forEach((f, i) => this.tone(f, 0.36, 'triangle', 0.13, null, i * 0.18)); },
  star(i) { this.tone(1047 + i * 262, 0.35, 'sine', 0.16, null, i * 0.22); },
};
