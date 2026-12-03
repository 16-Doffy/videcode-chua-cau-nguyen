// Shared Procedural Web Audio Engine (ZzFX-inspired SFX + Coastal/Zoo/Rain Ambient Soundscapes).
// Zero external MP3s, CSP-safe, autoplay-safe, and Node/headless-safe.

const MUTE_KEY = 'thirds_audio_muted';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientMode = 'none';
    this.rainOn = false;
    this.ambientNodes = null;
    this.rainNodes = null;
    this.birdTimer = null;
    this._boundUnlock = null;

    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }

    if (typeof window !== 'undefined') {
      this._boundUnlock = () => this.unlock();
      window.addEventListener('pointerdown', this._boundUnlock, { passive: true });
      window.addEventListener('keydown', this._boundUnlock, { passive: true });
    }
  }

  isMuted() {
    return this.muted;
  }

  setMuted(flag) {
    this.muted = !!flag;
    try { localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0'); } catch {}
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.06);
    }
    return this.muted;
  }

  toggleMute() {
    this.unlock();
    const next = this.setMuted(!this.muted);
    if (!next) this.play('click');
    return next;
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (this.ambientMode !== 'none' && !this.ambientNodes) {
      this._startAmbient(this.ambientMode);
    }
    if (this.rainOn && !this.rainNodes) {
      this._syncRainGain();
    }
  }

  // Lightweight ZzFX-style procedural buffer generator (warm sine/triangle/noise envelopes).
  _playTone({
    freq = 440,
    endFreq = freq,
    dur = 0.14,
    type = 'triangle',
    vol = 0.18,
    attack = 0.008,
    delay = 0,
    noise = 0,
    filterHz = 0,
  }) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const t0 = ctx.currentTime + delay;
    const t1 = t0 + dur;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    let dest = this.master;
    if (filterHz > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterHz, t0);
      f.connect(this.master);
      dest = f;
    }
    g.connect(dest);

    if (noise > 0) {
      const len = Math.max(256, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * noise;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(g);
      src.start(t0);
      src.stop(t1 + 0.02);
    } else {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t1);
      }
      osc.connect(g);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }
  }

  play(kind = 'click') {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    switch (kind) {
      case 'click':
        this._playTone({ freq: 520, endFreq: 680, dur: 0.055, type: 'sine', vol: 0.10 });
        break;
      case 'pop':
        this._playTone({ freq: 340, endFreq: 620, dur: 0.09, type: 'sine', vol: 0.13 });
        break;
      case 'build':
        this._playTone({ freq: 165, endFreq: 92, dur: 0.11, type: 'triangle', vol: 0.22 });
        this._playTone({ freq: 380, endFreq: 520, dur: 0.09, type: 'sine', vol: 0.12, delay: 0.04 });
        this._playTone({ dur: 0.08, vol: 0.08, noise: 0.6, filterHz: 900, delay: 0.01 });
        break;
      case 'demolish':
        this._playTone({ freq: 180, endFreq: 70, dur: 0.16, type: 'sawtooth', vol: 0.11, filterHz: 600 });
        this._playTone({ dur: 0.15, vol: 0.10, noise: 0.8, filterHz: 750, delay: 0.02 });
        break;
      case 'coin':
        this._playTone({ freq: 988, endFreq: 988, dur: 0.09, type: 'sine', vol: 0.13 });
        this._playTone({ freq: 1318, endFreq: 1318, dur: 0.18, type: 'sine', vol: 0.14, delay: 0.07 });
        break;
      case 'upgrade':
        this._playTone({ freq: 523, dur: 0.12, type: 'triangle', vol: 0.15, delay: 0 });
        this._playTone({ freq: 659, dur: 0.12, type: 'triangle', vol: 0.15, delay: 0.08 });
        this._playTone({ freq: 784, dur: 0.14, type: 'triangle', vol: 0.16, delay: 0.16 });
        this._playTone({ freq: 1046, dur: 0.26, type: 'sine', vol: 0.16, delay: 0.24 });
        break;
      case 'success':
        this._playTone({ freq: 587, dur: 0.11, type: 'sine', vol: 0.14, delay: 0 });
        this._playTone({ freq: 880, dur: 0.22, type: 'sine', vol: 0.16, delay: 0.09 });
        this._playTone({ freq: 1175, dur: 0.28, type: 'triangle', vol: 0.13, delay: 0.18 });
        break;
      case 'splash':
        this._playTone({ dur: 0.18, vol: 0.09, noise: 0.7, filterHz: 1400 });
        this._playTone({ freq: 420, endFreq: 760, dur: 0.11, type: 'sine', vol: 0.08, delay: 0.04 });
        break;
      case 'warn':
        this._playTone({ freq: 330, endFreq: 270, dur: 0.13, type: 'triangle', vol: 0.14 });
        this._playTone({ freq: 270, endFreq: 230, dur: 0.15, type: 'triangle', vol: 0.12, delay: 0.12 });
        break;
      case 'alert':
        this._playTone({ freq: 660, endFreq: 520, dur: 0.14, type: 'sawtooth', vol: 0.12, filterHz: 1600 });
        this._playTone({ freq: 660, endFreq: 520, dur: 0.14, type: 'sawtooth', vol: 0.12, filterHz: 1600, delay: 0.18 });
        break;
      default:
        this._playTone({ freq: 480, dur: 0.06, type: 'sine', vol: 0.09 });
        break;
    }
  }

  _makePinkNoiseBuffer(seconds = 3) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
    return buf;
  }

  setAmbient(mode = 'none') {
    if (this.ambientMode === mode && this.ambientNodes) return;
    this.ambientMode = mode;
    this._stopAmbient();
    if (mode !== 'none' && this.ctx && this.ctx.state === 'running') {
      this._startAmbient(mode);
    }
  }

  _stopAmbient() {
    if (this.birdTimer) { clearInterval(this.birdTimer); this.birdTimer = null; }
    if (!this.ambientNodes) return;
    try {
      this.ambientNodes.src.stop();
      if (this.ambientNodes.lfo) this.ambientNodes.lfo.stop();
    } catch {}
    this.ambientNodes = null;
  }

  _startAmbient(mode) {
    if (!this.ctx || !this.master) return;
    this._stopAmbient();
    const src = this.ctx.createBufferSource();
    src.buffer = this._makePinkNoiseBuffer(4);
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    let lfo = null;

    if (mode === 'coastal') {
      // Gentle rhythmic Vung Tau Bai Sau surf swell
      filter.type = 'lowpass';
      filter.frequency.value = 480;
      gain.gain.value = 0.045;

      lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.12;
      const lfoDepth = this.ctx.createGain();
      lfoDepth.gain.value = 210;
      lfo.connect(lfoDepth);
      lfoDepth.connect(filter.frequency);
      lfo.start();
    } else if (mode === 'zoo') {
      // Soft park foliage breeze + occasional distant bird chirps
      filter.type = 'bandpass';
      filter.frequency.value = 620;
      filter.Q.value = 0.8;
      gain.gain.value = 0.028;

      this.birdTimer = setInterval(() => {
        if (this.muted || this.rainOn || !this.ctx || this.ctx.state !== 'running') return;
        if (Math.random() > 0.52) return;
        const base = 1850 + Math.random() * 900;
        this._playTone({ freq: base, endFreq: base * 1.24, dur: 0.08, type: 'sine', vol: 0.032 });
        this._playTone({ freq: base * 1.18, endFreq: base * 0.94, dur: 0.11, type: 'sine', vol: 0.028, delay: 0.10 });
      }, 4500);
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    this.ambientNodes = { src, filter, gain, lfo };
  }

  setRain(active) {
    this.rainOn = !!active;
    this._syncRainGain();
  }

  _syncRainGain() {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return;
    if (this.rainOn && !this.rainNodes) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._makePinkNoiseBuffer(3);
      src.loop = true;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1750;
      hp.Q.value = 0.65;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;
      src.connect(hp);
      hp.connect(gain);
      gain.connect(this.master);
      src.start();
      this.rainNodes = { src, gain };
    }
    if (this.rainNodes) {
      this.rainNodes.gain.gain.setTargetAtTime(this.rainOn ? 0.068 : 0.0001, this.ctx.currentTime, 0.35);
    }
  }
}

export const audio = new SoundEngine();
