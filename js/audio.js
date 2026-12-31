/* Astro-Mineur — effets sonores synthétisés avec Web Audio (aucun fichier externe) */
(function () {
  'use strict';

  const A = (window.Astro = window.Astro || {});

  class Sfx {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = true;
      this.noiseBuf = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          try { this.ctx.resume(); } catch (e) { /* ignoré */ }
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.2 : 0;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 0.6);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      } catch (e) {
        this.ctx = null;
        this.master = null;
      }
    }

    setEnabled(on) {
      this.enabled = !!on;
      if (this.master && this.ctx) {
        try {
          this.master.gain.setTargetAtTime(this.enabled ? 0.2 : 0, this.ctx.currentTime, 0.02);
        } catch (e) { /* ignoré */ }
      }
      if (this.enabled) this.init();
    }

    _on() {
      return this.enabled && this.ctx && this.master && this.ctx.state !== 'closed';
    }

    _tone(freq, freqEnd, dur, type, vol, delay) {
      if (!this._on()) return;
      try {
        const t = this.ctx.currentTime + (delay || 0);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        g.connect(this.master);
        o.start(t);
        o.stop(t + dur + 0.04);
      } catch (e) { /* le son ne doit jamais bloquer le jeu */ }
    }

    _noise(dur, vol, freqStart, freqEnd, delay, filterType) {
      if (!this._on() || !this.noiseBuf) return;
      try {
        const t = this.ctx.currentTime + (delay || 0);
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = this.ctx.createBiquadFilter();
        f.type = filterType || 'lowpass';
        f.frequency.setValueAtTime(freqStart, t);
        f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
        f.Q.value = 0.8;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f);
        f.connect(g);
        g.connect(this.master);
        src.start(t, Math.random() * 0.25);
        src.stop(t + dur + 0.05);
      } catch (e) { /* ignoré */ }
    }

    laser() {
      this._tone(980, 260, 0.1, 'sawtooth', 0.085);
      this._tone(1900, 700, 0.055, 'triangle', 0.045);
    }

    hit() {
      this._noise(0.06, 0.11, 2400, 500);
      this._tone(180, 90, 0.07, 'square', 0.035);
    }

    explosion(type) {
      const base = type === 'ether' ? 150 : type === 'titane' ? 125 : 105;
      this._noise(0.48, 0.32, 1100, 70);
      this._tone(base, 34, 0.5, 'sine', 0.28);
      this._tone(base * 1.8, 60, 0.22, 'triangle', 0.09);
      if (type === 'ether') this._tone(1320, 660, 0.35, 'sine', 0.05, 0.03);
    }

    pickup(type) {
      const notes = type === 'ether' ? [880, 1320, 1760] : type === 'titane' ? [740, 1110, 1480] : [620, 930];
      for (let i = 0; i < notes.length; i++) this._tone(notes[i], null, 0.085, 'triangle', 0.07, i * 0.045);
    }

    sell() {
      const notes = [784, 1046, 1318, 1568];
      for (let i = 0; i < notes.length; i++) this._tone(notes[i], null, 0.16, 'triangle', 0.07, i * 0.055);
    }

    buy() {
      this._tone(520, null, 0.08, 'triangle', 0.075);
      this._tone(780, null, 0.13, 'triangle', 0.075, 0.07);
    }

    deny() {
      this._tone(150, 108, 0.16, 'square', 0.045);
    }

    dock() {
      this._tone(330, null, 0.22, 'sine', 0.1);
      this._tone(440, null, 0.22, 'sine', 0.08, 0.09);
      this._tone(660, null, 0.3, 'sine', 0.08, 0.18);
    }

    launch() {
      this._noise(0.55, 0.17, 240, 1400, 0, 'bandpass');
      this._tone(70, 190, 0.5, 'sawtooth', 0.06);
      this._tone(520, 1040, 0.2, 'triangle', 0.05, 0.12);
    }

    tow() {
      this._tone(520, 100, 0.7, 'sine', 0.1);
      this._tone(260, 55, 0.8, 'triangle', 0.08, 0.1);
    }

    wreck() {
      this._noise(0.8, 0.4, 1500, 50);
      this._tone(180, 28, 0.9, 'sawtooth', 0.15);
      this._tone(90, 30, 0.9, 'sine', 0.22);
    }
  }

  A.Sfx = Sfx;
})();
