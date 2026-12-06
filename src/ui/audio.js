// Sons générés à la volée (aucun fichier audio à télécharger).
export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = localStorage.getItem('tdp-sound') !== '0';
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.8 : 0;
    this.master.connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02; // bruit brun
      d[i] = last * 3.5;
    }
    this.white = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.5, this.ctx.sampleRate);
    const wd = this.white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    this._startWaves();
    this._startRoll();
  }

  setEnabled(on) {
    this.enabled = on;
    localStorage.setItem('tdp-sound', on ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }

  _startWaves() {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const g = c.createGain();
    g.gain.value = 0.12;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 0.09;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(lp).connect(g).connect(this.master);
    src.start();
    lfo.start();
  }

  _startRoll() {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.white;
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.7;
    this.rollGain = c.createGain();
    this.rollGain.gain.value = 0;
    src.connect(bp).connect(this.rollGain).connect(this.master);
    src.start();
  }

  roll(speed) {
    if (!this.ctx) return;
    const v = Math.min(1, speed / 12) * 0.12;
    this.rollGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.08);
  }

  _env(node, t0, peak, dur) {
    node.gain.setValueAtTime(0.0001, t0);
    node.gain.exponentialRampToValueAtTime(peak, t0 + 0.005);
    node.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  flick(power = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1400, t);
    o.frequency.exponentialRampToValueAtTime(500, t + 0.06);
    const g = c.createGain();
    this._env(g, t, 0.25 + power * 0.3, 0.09);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.1);
  }

  clack(intensity = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const v = Math.min(1, intensity / 8);
    for (const f of [2300, 3400]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = c.createGain();
      this._env(g, t, 0.05 + v * 0.3, 0.08);
      o.connect(g).connect(this.master);
      o.start(t); o.stop(t + 0.1);
    }
  }

  thud(intensity = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.white;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    const g = c.createGain();
    this._env(g, t, Math.min(0.5, 0.08 + intensity * 0.06), 0.12);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.15);
  }

  out() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(700, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.6);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    const g = c.createGain();
    this._env(g, t, 0.18, 0.65);
    o.connect(lp).connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.7);
  }

  jingle(win = true) {
    if (!this.ctx) return;
    const c = this.ctx;
    const notes = win ? [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5] : [440, 523.25];
    notes.forEach((f, i) => {
      const t = c.currentTime + i * 0.12;
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = c.createGain();
      this._env(g, t, 0.22, 0.3);
      o.connect(g).connect(this.master);
      o.start(t); o.stop(t + 0.32);
    });
  }

  turn() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = c.createGain();
      this._env(g, t + i * 0.08, 0.1, 0.2);
      o.connect(g).connect(this.master);
      o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.22);
    });
  }
}
