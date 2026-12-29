// Procedural offline Web Audio synthesizer for PEBBLEWAKE.
// Generates pitched granite pebble rumble, rhythmic bristled sweeping hiss,
// resonant granite-on-granite clacks scaled by impulse, wooden UI clicks,
// and a warm brass pavilion end bell. Zero external audio files or requests.

export class PavilionAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.rumbleSource = null;
    this.rumbleGain = null;
    this.rumbleFilter = null;
    this.sweepSource = null;
    this.sweepGain = null;
    this.sweepFilter = null;
    this.lastSweepPulse = 0;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.buildNoiseBuffer();
      this.startContinuousBeds();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  buildNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Gentle pink-ish softening for natural ice rumble and brush texture.
      last = (last + 0.08 * white) / 1.08;
      data[i] = white * 0.45 + last * 1.4;
    }
    this.noiseBuffer = buffer;
  }

  startContinuousBeds() {
    if (!this.ctx || !this.noiseBuffer) return;

    this.rumbleSource = this.ctx.createBufferSource();
    this.rumbleSource.buffer = this.noiseBuffer;
    this.rumbleSource.loop = true;
    this.rumbleFilter = this.ctx.createBiquadFilter();
    this.rumbleFilter.type = 'bandpass';
    this.rumbleFilter.frequency.value = 110;
    this.rumbleFilter.Q.value = 1.6;
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.value = 0;
    this.rumbleSource.connect(this.rumbleFilter);
    this.rumbleFilter.connect(this.rumbleGain);
    this.rumbleGain.connect(this.ctx.destination);
    this.rumbleSource.start();

    this.sweepSource = this.ctx.createBufferSource();
    this.sweepSource.buffer = this.noiseBuffer;
    this.sweepSource.loop = true;
    this.sweepFilter = this.ctx.createBiquadFilter();
    this.sweepFilter.type = 'highpass';
    this.sweepFilter.frequency.value = 1900;
    this.sweepGain = this.ctx.createGain();
    this.sweepGain.gain.value = 0;
    this.sweepSource.connect(this.sweepFilter);
    this.sweepFilter.connect(this.sweepGain);
    this.sweepGain.connect(this.ctx.destination);
    this.sweepSource.start();
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.muted && this.ctx && this.rumbleGain && this.sweepGain) {
      this.rumbleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      this.sweepGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  updateGlide(maxStoneSpeed, sweepIntensity, sweepPhase) {
    if (this.muted || !this.ctx || !this.rumbleGain || !this.sweepGain) return;
    const now = this.ctx.currentTime;
    const speedNorm = Math.min(1, maxStoneSpeed / 560);
    this.rumbleFilter.frequency.setTargetAtTime(78 + speedNorm * 140, now, 0.05);
    this.rumbleGain.gain.setTargetAtTime(speedNorm > 0.01 ? 0.015 + speedNorm * 0.075 : 0, now, 0.06);

    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(sweepPhase));
    this.sweepFilter.frequency.setTargetAtTime(1650 + pulse * 1450, now, 0.04);
    this.sweepGain.gain.setTargetAtTime(sweepIntensity * pulse * 0.068, now, 0.03);
  }

  playRelease() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playGraniteClack(impulse) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const strength = Math.max(0.18, Math.min(1, impulse / 420));

    // Crisp dual-mode granite ring: bright transient tick + dense stone resonance.
    const freqs = [1180, 1790, 2610];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq + Math.random() * 60, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.86, now + 0.09 + i * 0.02);
      gain.gain.setValueAtTime(strength * (0.16 / (i + 1)), now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09 + i * 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    });
  }

  playEndBell() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const partials = [523.25, 1046.5, 1568.0];
    partials.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.12 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + 1.35 / (idx * 0.55 + 1));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.45);
    });
  }

  playWoodTap() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }
}
