import { CONFIG, safeGetStorage, safeSetStorage } from "./config.js";

/* ============================================================================
 * Web Audio Synthesized Sound Engine (zero external audio files)
 * ============================================================================ */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = safeGetStorage(CONFIG.storageMuteKey, "0") === "1";
    this.noiseBuffer = null;
  }

  ensure() {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (!this.noiseBuffer && this.ctx) {
        const len = Math.floor(this.ctx.sampleRate * 1.2);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }
      return this.ctx;
    } catch (e) {
      return null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    safeSetStorage(CONFIG.storageMuteKey, this.muted ? "1" : "0");
    if (!this.muted) this.ensure();
    return this.muted;
  }

  tone(freq, dur, type, vol, slideTo, delay) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + (delay || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.11, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.025);
    } catch (e) {}
  }

  noiseBurst(dur, freqStart, freqEnd, vol, delay) {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    try {
      const now = ctx.currentTime + (delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(freqStart, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + dur);
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.08, now + Math.min(0.04, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + dur + 0.03);
    } catch (e) {}
  }

  playJump() {
    this.tone(260, 0.11, "triangle", 0.1, 510);
    this.noiseBurst(0.07, 600, 1400, 0.04);
  }

  playDoubleJump() {
    this.tone(420, 0.09, "sine", 0.1, 780);
    this.tone(640, 0.12, "triangle", 0.08, 1080, 0.035);
    this.noiseBurst(0.09, 900, 2200, 0.045);
  }

  playLand(perfect) {
    if (perfect) {
      this.tone(659.25, 0.11, "triangle", 0.12);
      this.tone(987.77, 0.14, "sine", 0.11, 1046.5, 0.055);
      this.tone(1318.5, 0.22, "sine", 0.1, 1360, 0.11);
    } else {
      this.tone(145, 0.07, "triangle", 0.09, 82);
      this.noiseBurst(0.05, 320, 160, 0.035);
    }
  }

  playCoin(combo, fever) {
    // Bright coin shimmer whose pitch rises with combo count
    const semitone = Math.min(18, Math.max(0, combo - 1));
    const base = 587.33 * Math.pow(2, semitone / 12) * (fever ? 1.122 : 1.0);
    this.tone(base, 0.085, "sine", 0.105, base * 1.03);
    this.tone(base * 1.5, 0.12, "triangle", 0.075, base * 1.54, 0.035);
    if (combo >= 4 || fever) {
      this.tone(base * 2.0, 0.1, "sine", 0.045, base * 2.02, 0.055);
    }
  }

  playNearMiss() {
    this.tone(760, 0.08, "sine", 0.1, 1220);
    this.tone(1220, 0.14, "triangle", 0.09, 1520, 0.055);
  }

  playFever() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, i) => {
      this.tone(f, 0.2, i % 2 ? "triangle" : "sine", 0.115, f * 1.02, i * 0.055);
    });
  }

  playBirdHit() {
    this.tone(540, 0.13, "sawtooth", 0.11, 170);
    this.tone(280, 0.2, "square", 0.075, 95, 0.045);
    this.noiseBurst(0.14, 1200, 350, 0.07);
  }

  playWallHit() {
    this.tone(135, 0.12, "triangle", 0.14, 58);
    this.tone(92, 0.14, "square", 0.06, 48, 0.02);
    this.noiseBurst(0.11, 480, 140, 0.09);
  }

  playDistrictWarp() {
    // Shimmering portal whoosh + 500m milestone fanfare
    this.noiseBurst(0.45, 320, 2200, 0.085);
    const notes = [
      { f: 523.25, d: 0.0 },
      { f: 659.25, d: 0.07 },
      { f: 783.99, d: 0.14 },
      { f: 1046.5, d: 0.22 },
      { f: 1318.5, d: 0.22 }
    ];
    notes.forEach((n) => {
      this.tone(n.f, 0.34, "triangle", 0.115, n.f * 1.01, n.d);
      this.tone(n.f * 2, 0.24, "sine", 0.045, n.f * 2, n.d + 0.02);
    });
  }

  playCityWarp() {
    // Grand multi-octave city portal fanfare
    this.noiseBurst(0.65, 240, 2800, 0.1);
    const seq = [
      { f: 392.0, d: 0.0 },
      { f: 523.25, d: 0.07 },
      { f: 659.25, d: 0.14 },
      { f: 783.99, d: 0.21 },
      { f: 1046.5, d: 0.28 },
      { f: 1318.5, d: 0.36 },
      { f: 1567.98, d: 0.36 }
    ];
    seq.forEach((n) => {
      this.tone(n.f, 0.44, "triangle", 0.11, n.f * 1.015, n.d);
      this.tone(n.f * 1.5, 0.3, "sine", 0.05, n.f * 1.5, n.d + 0.03);
    });
  }

  playGameOver() {
    this.tone(392.0, 0.17, "triangle", 0.11, 349.2, 0);
    this.tone(329.63, 0.19, "triangle", 0.1, 293.66, 0.15);
    this.tone(246.94, 0.38, "sine", 0.11, 196.0, 0.31);
  }
}
