import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';
import { BackgroundAudioMode, DocumentCategory } from '../types';

/**
 * Procedural Web Audio Foley + 3-Way Background Audio Engine:
 *  - 'music': Calming felt-piano chords for focus & stress relief
 *  - 'ambience': Context-aware environmental ambience matched to each document type
 *                (antique library, cozy cafe/receipts, rainy study room, morning market, newsroom)
 *  - 'off': Pure silence (only optional paper SFX)
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  public soundEnabled = true;
  public audioMode: BackgroundAudioMode = 'off';
  public currentScene: DocumentCategory = 'historical';
  public hapticsEnabled = true;

  private bgTimer: number | null = null;
  private bgMaster: GainNode | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private ambientAudioEl: HTMLAudioElement | null = null;
  private ambientFadeTimer: number | null = null;
  private chordStep = 0;
  public currentTrackTitle = 'The Librarian';

  public static readonly MUSIC_PLAYLIST = [
    { url: './audio/music/librarian.mp3', title: 'The Librarian' },
    { url: './audio/music/dust-and-parchment.mp3', title: 'Dust & Parchment' },
    { url: './audio/music/sunlight.mp3', title: 'Sunlight (Spring)' },
    { url: './audio/music/raindrops.mp3', title: 'Sunlight Through the Raindrops' },
    { url: './audio/music/echoes.mp3', title: 'Fading Echoes of the Past' },
  ];

  public nextMusicTrack(): string {
    if (this.audioMode !== 'music') {
      this.setBackgroundAudioMode('music', this.currentScene);
      return this.currentTrackTitle;
    }
    this.stopBackgroundNodes();
    this.startFocusMusic();
    return this.currentTrackTitle;
  }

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
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.065;
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  /** Silence everything while the app is in the background, then pick up again. */
  public pauseForBackground(): void {
    this.ambientAudioEl?.pause();
    this.ctx?.suspend().catch(() => {});
  }

  public resumeFromBackground(): void {
    if (this.audioMode !== 'off') this.ambientAudioEl?.play().catch(() => {});
    this.ctx?.resume().catch(() => {});
  }

  /** Switch between 'music', 'ambience', or 'off' */
  public setBackgroundAudioMode(
    mode: BackgroundAudioMode,
    scene?: DocumentCategory
  ): void {
    this.audioMode = mode;
    if (scene) this.currentScene = scene;

    this.stopBackgroundNodes();

    if (mode === 'off') return;
    if (mode === 'music') {
      this.startFocusMusic();
    } else if (mode === 'ambience') {
      this.startEnvironmentAmbience(this.currentScene);
    }
  }

  /** Automatically adapt ambient environment when player switches document category */
  public setAmbienceScene(scene: DocumentCategory): void {
    if (
      this.currentScene === scene &&
      this.audioMode === 'ambience' &&
      (this.ambientAudioEl || this.bgMaster)
    ) {
      return;
    }
    this.currentScene = scene;
    if (this.audioMode === 'ambience') {
      this.stopBackgroundNodes();
      this.startEnvironmentAmbience(scene);
    }
  }

  private stopBackgroundNodes(): void {
    if (this.bgTimer !== null) {
      window.clearInterval(this.bgTimer);
      this.bgTimer = null;
    }
    if (this.ambientFadeTimer !== null) {
      window.clearInterval(this.ambientFadeTimer);
      this.ambientFadeTimer = null;
    }
    if (this.ambientAudioEl) {
      try {
        this.ambientAudioEl.pause();
        this.ambientAudioEl.src = '';
      } catch {
        // Ignore
      }
      this.ambientAudioEl = null;
    }
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources = [];

    if (this.bgMaster) {
      try {
        this.bgMaster.disconnect();
      } catch {
        // Ignore
      }
      this.bgMaster = null;
    }
  }

  private startFocusMusic(): void {
    const playlist = SoundEngine.MUSIC_PLAYLIST;
    const startIdx = this.chordStep % playlist.length;
    this.chordStep += 1;

    const playTrack = (index: number) => {
      if (this.audioMode !== 'music') return;
      const track = playlist[index % playlist.length];
      this.currentTrackTitle = track.title;
      const audio = new Audio(track.url);
      audio.volume = 0.08;
      this.ambientAudioEl = audio;

      audio.addEventListener('ended', () => {
        if (this.audioMode === 'music' && this.ambientAudioEl === audio) {
          playTrack((index + 1) % playlist.length);
        }
      });

      audio
        .play()
        .then(() => {
          if (this.ambientAudioEl !== audio || this.audioMode !== 'music') {
            audio.pause();
            return;
          }
          if (this.ambientFadeTimer !== null) {
            window.clearInterval(this.ambientFadeTimer);
          }
          this.ambientFadeTimer = window.setInterval(() => {
            if (!this.ambientAudioEl || this.ambientAudioEl !== audio) {
              if (this.ambientFadeTimer !== null) {
                window.clearInterval(this.ambientFadeTimer);
                this.ambientFadeTimer = null;
              }
              return;
            }
            const nextVol = Math.min(0.68, audio.volume + 0.06);
            audio.volume = nextVol;
            if (nextVol >= 0.68 && this.ambientFadeTimer !== null) {
              window.clearInterval(this.ambientFadeTimer);
              this.ambientFadeTimer = null;
            }
          }, 100);
        })
        .catch(() => {
          if (this.ambientAudioEl === audio) {
            this.ambientAudioEl = null;
          }
          if (this.audioMode === 'music') {
            this.startProceduralFocusMusicFallback();
          }
        });
    };

    playTrack(startIdx);
  }

  private startProceduralFocusMusicFallback(): void {
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 1.5);
    master.connect(ctx.destination);
    this.bgMaster = master;

    // Gentle warm room air
    const bed = ctx.createBufferSource();
    bed.buffer = this.createNoiseBuffer(ctx, 4.0, true);
    bed.loop = true;
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass';
    bedFilter.frequency.value = 460;
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.09;
    bed.connect(bedFilter).connect(bedGain).connect(master);
    bed.start();
    this.activeSources.push(bed);

    const chords = [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 329.63],
    ];

    const playChord = () => {
      if (this.audioMode !== 'music' || !this.ctx || !this.bgMaster) return;
      const now = this.ctx.currentTime;
      const notes = chords[this.chordStep % chords.length];
      this.chordStep += 1;

      notes.forEach((freq, i) => {
        if (!this.ctx || !this.bgMaster) return;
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

        osc.connect(lpf).connect(env).connect(this.bgMaster);
        osc.start(start);
        osc.stop(start + 4.5);
      });
    };

    playChord();
    this.bgTimer = window.setInterval(playChord, 4600);
  }

  /**
   * Plays genuine Public Domain real-world field recordings matched to each document type:
   *  - historical:    ./audio/ambience/historical.ogg    (Rain on wooden veranda)
   *  - receipt:       ./audio/ambience/receipt.ogg       (Real restaurant/cafe chatter & cups)
   *  - shopping-list: ./audio/ambience/shopping-list.ogg (Real shopping mall crowd & footsteps)
   *  - study-notes:   ./audio/ambience/study-notes.ogg   (Real rain tapping against window)
   *  - newspaper:     ./audio/ambience/newspaper.ogg     (Real city rain & footsteps)
   *  - modern-letter: ./audio/ambience/modern-letter.ogg (Real gentle breeze & birdsong)
   * Falls back seamlessly to Web Audio synthesis if audio playback is unavailable.
   */
  private startEnvironmentAmbience(scene: DocumentCategory): void {
    const file: Partial<Record<DocumentCategory, DocumentCategory>> = {
      photograph: 'historical',
      map: 'historical',
      poster: 'modern-letter',
      blueprint: 'study-notes',
      music: 'newspaper',
    };
    const trackUrl = `./audio/ambience/${file[scene] ?? scene}.ogg`;
    const targetVolume =
      scene === 'receipt' || scene === 'shopping-list' ? 0.65 : 0.72;

    const audio = new Audio(trackUrl);
    audio.loop = true;
    audio.volume = 0.08;
    this.ambientAudioEl = audio;

    audio
      .play()
      .then(() => {
        if (this.ambientAudioEl !== audio || this.audioMode !== 'ambience') {
          audio.pause();
          return;
        }
        // Smooth gentle fade-in over ~1.0 second
        this.ambientFadeTimer = window.setInterval(() => {
          if (!this.ambientAudioEl || this.ambientAudioEl !== audio) {
            if (this.ambientFadeTimer !== null) {
              window.clearInterval(this.ambientFadeTimer);
              this.ambientFadeTimer = null;
            }
            return;
          }
          const nextVol = Math.min(targetVolume, audio.volume + 0.06);
          audio.volume = nextVol;
          if (nextVol >= targetVolume && this.ambientFadeTimer !== null) {
            window.clearInterval(this.ambientFadeTimer);
            this.ambientFadeTimer = null;
          }
        }, 100);
      })
      .catch(() => {
        if (this.ambientAudioEl === audio) {
          this.ambientAudioEl = null;
        }
        if (this.audioMode === 'ambience') {
          this.startProceduralFallbackAmbience(scene);
        }
      });
  }

  private startProceduralFallbackAmbience(scene: DocumentCategory): void {
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.28, ctx.currentTime + 1.4);
    master.connect(ctx.destination);
    this.bgMaster = master;

    // Layer 1: Primary atmospheric room tone / rain / outdoor breeze
    const baseSrc = ctx.createBufferSource();
    baseSrc.buffer = this.createNoiseBuffer(ctx, 5.0, true);
    baseSrc.loop = true;

    const baseFilter = ctx.createBiquadFilter();
    const baseGain = ctx.createGain();

    if (scene === 'study-notes' || scene === 'newspaper') {
      // Gentle steady rain on windowpane
      baseFilter.type = 'bandpass';
      baseFilter.frequency.value = scene === 'study-notes' ? 950 : 760;
      baseFilter.Q.value = 0.65;
      baseGain.gain.value = 0.34;
    } else if (scene === 'receipt') {
      // Cozy cafe warm room murmur (human speech formant range)
      baseFilter.type = 'bandpass';
      baseFilter.frequency.value = 540;
      baseFilter.Q.value = 1.25;
      baseGain.gain.value = 0.32;
    } else if (scene === 'shopping-list' || scene === 'modern-letter') {
      // Airy sunlit breeze + soft neighborhood hum
      baseFilter.type = 'lowpass';
      baseFilter.frequency.value = 680;
      baseGain.gain.value = 0.25;
    } else {
      // Historical library warm wooden hush
      baseFilter.type = 'lowpass';
      baseFilter.frequency.value = 420;
      baseGain.gain.value = 0.26;
    }

    baseSrc.connect(baseFilter).connect(baseGain).connect(master);
    baseSrc.start();
    this.activeSources.push(baseSrc);

    // Layer 2: Subtle distant voice-murmur texture for Cafe / Market / Newsroom
    if (scene === 'receipt' || scene === 'shopping-list' || scene === 'modern-letter') {
      const chatterSrc = ctx.createBufferSource();
      chatterSrc.buffer = this.createNoiseBuffer(ctx, 4.5, true);
      chatterSrc.loop = true;

      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.value = scene === 'receipt' ? 880 : 720;
      formant.Q.value = 2.6;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.35;
      lfoGain.gain.value = 160;
      lfo.connect(lfoGain).connect(formant.frequency);
      lfo.start();

      const chatterGain = ctx.createGain();
      chatterGain.gain.value = scene === 'receipt' ? 0.16 : 0.1;

      chatterSrc.connect(formant).connect(chatterGain).connect(master);
      chatterSrc.start();
      this.activeSources.push(chatterSrc);
    }

    // Layer 3: Subtle organic environmental micro-events (clock tick, cup clink, distant page turn)
    let tickToggle = false;
    const intervalMs =
      scene === 'historical' || scene === 'newspaper' ? 1000 : 2800;

    this.bgTimer = window.setInterval(() => {
      if (this.audioMode !== 'ambience' || !this.ctx || !this.bgMaster) return;
      const now = this.ctx.currentTime;

      if (scene === 'historical' || scene === 'newspaper') {
        // Ultra-soft wooden antique clock tick-tock
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(tickToggle ? 1150 : 920, now);
        tickToggle = !tickToggle;
        g.gain.setValueAtTime(0.018, now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 0.032);
        osc.connect(g).connect(this.bgMaster);
        osc.start(now);
        osc.stop(now + 0.04);
      } else if (scene === 'receipt' && Math.random() > 0.45) {
        // Gentle distant porcelain coffee cup clink
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const f = 2200 + Math.random() * 900;
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.014, now);
        g.gain.exponentialRampToValueAtTime(0.0004, now + 0.18);
        osc.connect(g).connect(this.bgMaster);
        osc.start(now);
        osc.stop(now + 0.2);
      } else if (scene === 'study-notes' && Math.random() > 0.5) {
        // Faint distant library page rustle
        const src = this.ctx.createBufferSource();
        src.buffer = this.createNoiseBuffer(this.ctx, 0.22);
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 1900;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.035, now + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
        src.connect(f).connect(g).connect(this.bgMaster);
        src.start(now);
        src.stop(now + 0.22);
      }
    }, intervalMs);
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
    this.hapticLight();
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
  }

  public playRotate(): void {
    this.hapticLight();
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
  }

  public playSnap(comboStep = 0): void {
    this.hapticMedium();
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
  }

  public playWrong(): void {
    this.hapticError();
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
  }

  public playVictory(): void {
    this.hapticSuccess();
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
  }
}

export const soundEngine = new SoundEngine();
