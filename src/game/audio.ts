import { ElementDomain, MusicTrackId } from '../types/game';

const TRACK_PATTERNS: Record<Exclude<MusicTrackId, 'off'>, { bpm: number; bass: number[]; lead: number[]; wave: OscillatorType }> = {
  settlement: {
    bpm: 96,
    bass: [110, 110, 130.81, 98],
    lead: [440, 523.25, 493.88, 392, 440, 587.33, 523.25, 493.88],
    wave: 'triangle',
  },
  tower: {
    bpm: 112,
    bass: [98, 110, 123.47, 146.83],
    lead: [392, 493.88, 587.33, 739.99, 659.25, 587.33, 493.88, 440],
    wave: 'sine',
  },
  cipher: {
    bpm: 120,
    bass: [130.81, 130.81, 155.56, 116.54],
    lead: [523.25, 622.25, 783.99, 698.46, 523.25, 932.33, 783.99, 622.25],
    wave: 'triangle',
  },
  arena: {
    bpm: 136,
    bass: [82.41, 82.41, 98, 110],
    lead: [329.63, 440, 493.88, 659.25, 587.33, 493.88, 440, 392],
    wave: 'sawtooth',
  },
};

class SoundFXManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicTrack: MusicTrackId = 'off';
  private musicTimer: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (m) {
      this.stopMusicLoop();
    } else if (this.musicTrack !== 'off') {
      this.startMusicLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicTrack(track: MusicTrackId): void {
    this.musicTrack = track;
    this.musicStep = 0;
    this.stopMusicLoop();
    if (track !== 'off' && !this.muted) {
      this.startMusicLoop();
    }
  }

  public getMusicTrack(): MusicTrackId {
    return this.musicTrack;
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop(): void {
    this.stopMusicLoop();
    if (this.musicTrack === 'off') return;
    const cfg = TRACK_PATTERNS[this.musicTrack];
    const stepMs = (60 / cfg.bpm / 2) * 1000;

    this.musicTimer = window.setInterval(() => {
      if (this.muted || this.musicTrack === 'off') return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const step = this.musicStep++;
      const now = ctx.currentTime;

      // Subtle synth bass on every 2nd 8th-note
      if (step % 2 === 0) {
        const bassFreq = cfg.bass[Math.floor(step / 2) % cfg.bass.length];
        const bOsc = ctx.createOscillator();
        const bGain = ctx.createGain();
        bOsc.type = 'triangle';
        bOsc.frequency.setValueAtTime(bassFreq, now);
        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.linearRampToValueAtTime(0.045, now + 0.02);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        bOsc.connect(bGain);
        bGain.connect(ctx.destination);
        bOsc.start(now);
        bOsc.stop(now + 0.36);
      }

      // Melodic synth arp
      const leadFreq = cfg.lead[step % cfg.lead.length];
      const lOsc = ctx.createOscillator();
      const lGain = ctx.createGain();
      lOsc.type = cfg.wave;
      lOsc.frequency.setValueAtTime(leadFreq, now);
      lGain.gain.setValueAtTime(0.001, now);
      lGain.gain.linearRampToValueAtTime(0.024, now + 0.015);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      lOsc.connect(lGain);
      lGain.connect(ctx.destination);
      lOsc.start(now);
      lOsc.stop(now + 0.24);
    }, stepMs);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playJump(): void {
    this.playTone(210, 480, 0.15, 'triangle', 0.12);
  }

  public playLand(): void {
    this.playTone(130, 55, 0.1, 'sine', 0.1);
  }

  public playStep(): void {
    this.playTone(110 + Math.random() * 25, 65, 0.055, 'triangle', 0.05);
  }

  public playMelee(): void {
    this.playTone(320, 110, 0.12, 'sawtooth', 0.11);
  }

  public playHit(heavy = false): void {
    this.playTone(heavy ? 140 : 190, 48, heavy ? 0.2 : 0.12, 'square', heavy ? 0.18 : 0.12);
  }

  public playSleeveCast(domain: ElementDomain): void {
    switch (domain) {
      case 'wind':
        this.playTone(540, 260, 0.22, 'triangle', 0.14);
        break;
      case 'water':
        this.playTone(380, 620, 0.24, 'sine', 0.13);
        break;
      case 'earth':
        this.playTone(140, 55, 0.26, 'sawtooth', 0.16);
        break;
      case 'fire':
        this.playTone(460, 140, 0.22, 'sawtooth', 0.15);
        break;
      case 'cipher':
        this.playTone(760, 1080, 0.2, 'sine', 0.12);
        setTimeout(() => this.playTone(1080, 520, 0.15, 'triangle', 0.09), 65);
        break;
    }
  }

  public playBlaster(): void {
    this.playTone(680, 180, 0.11, 'square', 0.1);
  }

  public playCoin(): void {
    this.playTone(660, 990, 0.09, 'sine', 0.11);
    setTimeout(() => this.playTone(990, 1320, 0.12, 'sine', 0.1), 70);
  }

  public playHeal(): void {
    this.playTone(420, 840, 0.18, 'sine', 0.12);
  }

  public playLevelUp(): void {
    const notes = [440, 554, 659, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n * 1.04, 0.16, 'triangle', 0.13), idx * 85);
    });
  }

  public playCipherBlip(): void {
    this.playTone(920, 1240, 0.07, 'sine', 0.07);
  }

  public playRoundChime(): void {
    this.playTone(330, 440, 0.18, 'triangle', 0.15);
    setTimeout(() => this.playTone(440, 660, 0.25, 'triangle', 0.15), 140);
  }

  public playKO(): void {
    this.playTone(260, 65, 0.45, 'sawtooth', 0.18);
  }

  public playThrow(): void {
    this.playTone(180, 90, 0.16, 'triangle', 0.16);
    setTimeout(() => this.playTone(130, 55, 0.18, 'square', 0.15), 90);
  }

  public playSuper(): void {
    const chord = [330, 495, 660, 990];
    chord.forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, freq * 1.15, 0.24, 'sawtooth', 0.12), idx * 45);
    });
  }
}

export const soundFX = new SoundFXManager();
