import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

/**
 * Procedural Web Audio Foley + Relaxing Focus Ambient Music Synth + Native Haptics.
 * 100% self-contained, zero copyrighted external audio files.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  public soundEnabled = true;
  public musicEnabled = false;
  public hapticsEnabled = true;

  // Ambient focus music nodes/timer
  private musicTimer: number | null = null;
  private musicMaster: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private chordStep = 0;

  private ensureContext(force = false): AudioContext | null {
    if (!force && !this.soundEnabled) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    durationSec: number,
    pink = false
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (pink) {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.06;
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  /**
   * Starts a gentle, deeply soothing ambient focus loop:
   * soft warm felt-piano chords + subtle low-passed rain/library ambience.
   */
  public startAmbientMusic(): void {
    this.musicEnabled = true;
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    this.stopAmbientNodes();

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 1.8);
    master.connect(ctx.destination);
    this.musicMaster = master;

    // Ultra-gentle soft rain/room warmth bed
    const rainBuf = this.createNoiseBuffer(ctx, 4.0, true);
    const rain = ctx.createBufferSource();
    rain.buffer = rainBuf;
    rain.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 540;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.14;

    rain.connect(rainFilter).connect(rainGain).connect(master);
    rain.start();
    this.rainSource = rain;

    // Warm calming felt-piano progression (Fmaj7 -> Em7 -> Dm9 -> Cmaj7)
    const chords = [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 329.63],
    ];

    const playChord = () => {
      if (!this.musicEnabled || !this.ctx || !this.musicMaster) return;
      const now = this.ctx.currentTime;
      const notes = chords[this.chordStep % chords.length];
      this.chordStep += 1;

      notes.forEach((freq, i) => {
        if (!this.ctx || !this.musicMaster) return;
        const start = now + i * 0.28;
        const osc = this.ctx.createOscillator();
        const lpf = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(920, start);

        env.gain.setValueAtTime(0.0005, start);
        env.gain.linearRampToValueAtTime(0.085, start + 0.45);
        env.gain.exponentialRampToValueAtTime(0.0005, start + 4.4);

        osc.connect(lpf).connect(env).connect(this.musicMaster);
        osc.start(start);
        osc.stop(start + 4.5);
      });
    };

    playChord();
    this.musicTimer = window.setInterval(playChord, 4600);
  }

  public stopAmbientMusic(): void {
    this.musicEnabled = false;
    this.stopAmbientNodes();
  }

  private stopAmbientNodes(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.rainSource) {
      try {
        this.rainSource.stop();
      } catch {
        // Ignore
      }
      this.rainSource = null;
    }
    if (this.musicMaster) {
      try {
        this.musicMaster.disconnect();
      } catch {
        // Ignore
      }
      this.musicMaster = null;
    }
  }

  public async hapticLight(): Promise<void> {
    if (!this.hapticsEnabled || !Capacitor.isNativePlatform()) return;
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {
      // Ignore
    }
  }

  public async hapticMedium(): Promise<void> {
    if (!this.hapticsEnabled || !Capacitor.isNativePlatform()) return;
    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } catch {
      // Ignore
    }
  }

  public async hapticSuccess(): Promise<void> {
    if (!this.hapticsEnabled || !Capacitor.isNativePlatform()) return;
    try {
      await Haptics.notification({ type: NotificationType.Success });
    } catch {
      // Ignore
    }
  }

  public async hapticError(): Promise<void> {
    if (!this.hapticsEnabled || !Capacitor.isNativePlatform()) return;
    try {
      await Haptics.notification({ type: NotificationType.Error });
    } catch {
      // Ignore
    }
  }

  public playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Realistic mechanical paper shredder whir + crisp paper tearing ASMR */
  public playShredder(durationSec = 1.45): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const motorOsc = ctx.createOscillator();
    const motorFilter = ctx.createBiquadFilter();
    const motorGain = ctx.createGain();
    motorOsc.type = 'sawtooth';
    motorOsc.frequency.setValueAtTime(70, now);
    motorOsc.frequency.linearRampToValueAtTime(95, now + 0.25);
    motorOsc.frequency.linearRampToValueAtTime(82, now + durationSec - 0.25);
    motorOsc.frequency.linearRampToValueAtTime(50, now + durationSec);

    motorFilter.type = 'lowpass';
    motorFilter.frequency.setValueAtTime(320, now);

    motorGain.gain.setValueAtTime(0.001, now);
    motorGain.gain.linearRampToValueAtTime(0.095, now + 0.14);
    motorGain.gain.setValueAtTime(0.095, now + durationSec - 0.25);
    motorGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    motorOsc.connect(motorFilter).connect(motorGain).connect(ctx.destination);
    motorOsc.start(now);
    motorOsc.stop(now + durationSec + 0.05);

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.createNoiseBuffer(ctx, durationSec);
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1750, now);
    bandpass.frequency.linearRampToValueAtTime(2750, now + durationSec * 0.6);
    bandpass.frequency.linearRampToValueAtTime(1180, now + durationSec);
    bandpass.Q.value = 1.9;

    const tearGain = ctx.createGain();
    tearGain.gain.setValueAtTime(0.001, now);
    tearGain.gain.linearRampToValueAtTime(0.14, now + 0.18);
    tearGain.gain.linearRampToValueAtTime(0.17, now + durationSec * 0.55);
    tearGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    noiseSrc.connect(bandpass).connect(tearGain).connect(ctx.destination);
    noiseSrc.start(now + 0.06);
    noiseSrc.stop(now + durationSec);

    this.hapticMedium();
  }

  public playPickup(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 0.09);

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2200, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.09);
    this.hapticLight();
  }

  public playRotate(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 0.11);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(1200, now + 0.1);
    filter.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.095, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.11);
    this.hapticLight();
  }

  public playSnap(comboStep = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const scale = [
      523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51,
    ];
    const freq = scale[Math.min(comboStep, scale.length - 1)];

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.5, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.115, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.22;

    osc.connect(gain);
    osc2.connect(overtoneGain).connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.32);
    osc2.stop(now + 0.32);

    this.hapticMedium();
  }

  public playWrong(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(98, now + 0.18);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);

    this.hapticError();
  }

  public playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.72);

      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.75);
    });

    this.hapticSuccess();
  }
}

export const soundEngine = new SoundEngine();
