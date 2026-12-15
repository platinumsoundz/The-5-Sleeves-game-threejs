import { ElementDomain, MusicTrackId } from '../types/game';
import { BGM_CUES, type BgmCue } from './presentation';
import type { AtmospherePlan } from './worldAtmosphere';
import { playSfx as playCatalogueSfxRecipe } from './animIconsAudio';

// Manual track selection maps onto the same Platinum Assets cues as the
// per-mode BGM: settlement=Sakura Haze, tower=Darkness Awaits,
// cipher=Ajaye jingle (one-shot over the synth bed), arena=KungFu
// (no rendition yet, synth only).
const TRACK_CUE_CONTEXT: Record<Exclude<MusicTrackId, 'off'>, string> = {
  settlement: 'menu',
  tower: 'story',
  cipher: 'cipher',
  arena: 'arena',
};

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

/**
 * Guild host BGM state (guildBridge.ts, guild.game v1). Non-persisted: it
 * only scales BGM output by `factor` and never rewrites the player's mute
 * or musicVolume, so `playing` always restores their own volume exactly.
 */
export type GuildBgmMode = 'playing' | 'paused' | 'ducked';
export type GuildBgmStateInput =
  | GuildBgmMode
  | { mode: 'playing' }
  | { mode: 'paused' }
  | { mode: 'ducked'; duckLevel?: number };
export interface GuildBgmStateSnapshot {
  mode: GuildBgmMode;
  /** Output scale applied over the player's musicVolume (0 paused, 1 playing). */
  factor: number;
  duckLevel: number | null;
  paused: boolean;
  ducked: boolean;
}

export class SoundFXManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicTrack: MusicTrackId = 'off';
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicVolume = 0.8;
  private sfxVolume = 0.9;
  // Real Platinum Assets rendition playback (hash-verified before use).
  private realSource: AudioBufferSourceNode | null = null;
  private realGain: GainNode | null = null;
  private realBufferCache = new Map<string, AudioBuffer>();
  private realLoadInFlight = new Map<string, Promise<AudioBuffer | null>>();
  private realLoadAborts = new Map<string, AbortController>();
  private musicLoadToken = 0;
  private oneShotPlayedFor: string | null = null;
  // Guild BGM overlay (see setGuildBgmState): factor scales realGain and
  // the synth loop gains; paused additionally stops synth advancement.
  private guildBgmMode: GuildBgmMode = 'playing';
  private guildBgmFactor = 1;
  private currentCue: BgmCue | null = null;
  private realLoopActive = false;
  private guildDeferredStart = false;
  private pendingRealCue: BgmCue | null = null;
  private ambienceNodes: { bus: GainNode; layers: Record<string, { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode }> } | null = null;
  private ambienceThunderStrike = -1;
  private ambienceChirpAt = 0;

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
    const wasMuted = this.muted;
    this.muted = m;
    if (m) {
      this.musicLoadToken += 1;
      this.abortRealLoads();
      this.stopMusicLoop();
      this.stopRealTrack();
      this.guildDeferredStart = false;
      this.pendingRealCue = null;
      if (this.ambienceNodes && this.ctx) {
        this.ambienceNodes.bus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
      }
    } else if (this.guildBgmMode === 'paused') {
      // Unmuting under a Guild pause stays silent until bgm-resume. A
      // repeated setMuted(false) (settings effect) must not disturb the
      // preserved real track; a real unmute defers a fresh start.
      if (wasMuted) this.guildDeferredStart = this.musicTrack !== 'off';
    } else if (this.musicTrack !== 'off') {
      this.startMusicLoop();
      void this.startRealTrackFor(this.currentCue ?? this.cueForTrack(this.musicTrack));
    }
  }

  public getGuildBgmState(): GuildBgmStateSnapshot {
    return {
      mode: this.guildBgmMode,
      factor: this.guildBgmFactor,
      duckLevel: this.guildBgmMode === 'ducked' ? this.guildBgmFactor : null,
      paused: this.guildBgmMode === 'paused',
      ducked: this.guildBgmMode === 'ducked',
    };
  }

  /**
   * Apply a Guild host BGM command. Non-persisted and orthogonal to the
   * player's mute/musicVolume (neither is read into storage nor rewritten):
   * - paused: factor 0, synth loop stops advancing (step preserved), the
   *   real track is silenced at gain 0 but kept, so resume restores it.
   * - ducked: factor = duckLevel clamped 0..1 (default 0.25), scaling both
   *   realGain and synth loop gains; playback keeps advancing.
   * - playing: factor 1, restoring the player's own musicVolume.
   * Track/cue changes made while paused are recorded (see setMusicTrack /
   * setBgmCue) and only start on the next duck/resume.
   */
  public setGuildBgmState(next: GuildBgmStateInput): GuildBgmStateSnapshot {
    const mode = typeof next === 'string' ? next : next?.mode;
    if (mode !== 'playing' && mode !== 'paused' && mode !== 'ducked') {
      return this.getGuildBgmState();
    }
    if (mode === 'paused') {
      if (this.guildBgmMode !== 'paused') {
        this.guildBgmMode = 'paused';
        this.guildBgmFactor = 0;
        this.stopMusicLoop();
        this.applyRealGain(0.03);
      }
      return this.getGuildBgmState();
    }
    const wasPaused = this.guildBgmMode === 'paused';
    const duckLevel = typeof next === 'object' && 'duckLevel' in next
      ? next.duckLevel
      : undefined;
    this.guildBgmMode = mode;
    this.guildBgmFactor = mode === 'ducked'
      ? (typeof duckLevel === 'number' && Number.isFinite(duckLevel)
        ? Math.min(1, Math.max(0, duckLevel))
        : 0.25)
      : 1;
    if (wasPaused) this.resumeFromGuildPause();
    else this.applyRealGain();
    return this.getGuildBgmState();
  }

  /** Restart whatever a Guild pause suspended, at the current factor. */
  private resumeFromGuildPause(): void {
    if (this.muted || this.musicTrack === 'off') {
      // Selection stays recorded; unmute / next track change starts it.
      this.guildDeferredStart = false;
      this.pendingRealCue = null;
      return;
    }
    if (this.guildDeferredStart) {
      // Track/cue (or unmute) arrived while paused: start it now.
      this.guildDeferredStart = false;
      this.pendingRealCue = null;
      this.startMusicLoop();
      void this.startRealTrackFor(this.currentCue ?? this.cueForTrack(this.musicTrack));
      return;
    }
    // Preserved real track (if any) just regains its scaled gain; the synth
    // bed restarts unless a looping real track had replaced it.
    this.applyRealGain();
    if (this.pendingRealCue) {
      const cue = this.pendingRealCue;
      this.pendingRealCue = null;
      if (!this.realLoopActive) this.startMusicLoop();
      void this.startRealTrackFor(cue);
    } else if (!this.realLoopActive) {
      this.startMusicLoop();
    }
  }

  /** Real-track gain target: player volume scaled by the Guild factor. */
  private effectiveRealGain(): number {
    if (this.guildBgmFactor === 0) return 0;
    return Math.max(0.001, 0.9 * this.musicVolume * this.guildBgmFactor);
  }

  private applyRealGain(timeConstant = 0.06): void {
    if (this.realGain && this.ctx) {
      this.realGain.gain.setTargetAtTime(
        this.effectiveRealGain(), this.ctx.currentTime, timeConstant,
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicTrack(track: MusicTrackId): void {
    this.musicTrack = track;
    this.currentCue = this.cueForTrack(track);
    this.pendingRealCue = null;
    this.musicStep = 0;
    this.oneShotPlayedFor = null;
    this.musicLoadToken += 1;
    // Superseded rendition downloads (2.6-3.3 MB each) are aborted, not
    // left to finish behind the synth bed; the incoming cue's own
    // in-flight load, if any, is kept.
    this.abortRealLoads(this.cueForTrack(track)?.uri ?? undefined);
    this.stopMusicLoop();
    this.stopRealTrack();
    if (this.guildBgmMode === 'paused') {
      // Recorded only: stays silent until bgm-duck / bgm-resume.
      this.guildDeferredStart = track !== 'off';
    } else if (track !== 'off' && !this.muted) {
      this.guildDeferredStart = false;
      // Synth bed starts immediately; the verified real rendition
      // replaces it once fetched + hash-checked (KungFu stays synth).
      this.startMusicLoop();
      void this.startRealTrackFor(this.currentCue);
    }
  }

  /** Per-mode BGM entry point: real rendition when eligible, synth fallback. */
  public setBgmCue(cue: BgmCue): void {
    this.musicTrack = cue.fallbackTrack;
    this.currentCue = cue;
    this.pendingRealCue = null;
    this.musicStep = 0;
    this.oneShotPlayedFor = null;
    this.musicLoadToken += 1;
    this.abortRealLoads(cue.uri ?? undefined);
    this.stopMusicLoop();
    this.stopRealTrack();
    if (this.guildBgmMode === 'paused') {
      // Recorded only: stays silent until bgm-duck / bgm-resume.
      this.guildDeferredStart = cue.fallbackTrack !== 'off';
    } else if (!this.muted) {
      this.guildDeferredStart = false;
      this.startMusicLoop();
      void this.startRealTrackFor(cue);
    }
  }

  private cueForTrack(track: MusicTrackId): BgmCue | null {
    if (track === 'off') return null;
    return BGM_CUES.find((c) => c.context === TRACK_CUE_CONTEXT[track]) ?? null;
  }

  private stopRealTrack(): void {
    try { this.realSource?.stop(); } catch { /* already stopped */ }
    try { this.realSource?.disconnect(); } catch { /* noop */ }
    try { this.realGain?.disconnect(); } catch { /* noop */ }
    this.realSource = null;
    this.realGain = null;
    this.realLoopActive = false;
  }

  /** Abort in-flight rendition fetches (except `keepUri`, the incoming cue). */
  private abortRealLoads(keepUri?: string): void {
    for (const [uri, controller] of this.realLoadAborts) {
      if (uri === keepUri) continue;
      controller.abort();
      this.realLoadAborts.delete(uri);
      // Drop the in-flight entry too, so re-requesting the same cue
      // starts a fresh fetch instead of awaiting the aborted one.
      this.realLoadInFlight.delete(uri);
    }
  }

  private loadVerifiedBuffer(cue: BgmCue): Promise<AudioBuffer | null> {
    if (!cue.runtimeEligible || !cue.uri || !cue.sha256) return Promise.resolve(null);
    const cached = this.realBufferCache.get(cue.uri);
    if (cached) return Promise.resolve(cached);
    const inFlight = this.realLoadInFlight.get(cue.uri);
    if (inFlight) return inFlight; // dedupe concurrent loads of one cue
    const ctx = this.ensureContext();
    if (!ctx || typeof fetch !== 'function' || !globalThis.crypto?.subtle) return Promise.resolve(null);
    const uri = cue.uri;
    const sha256 = cue.sha256;
    const controller = new AbortController();
    this.realLoadAborts.set(uri, controller);
    const load = (async (): Promise<AudioBuffer | null> => {
      try {
        const base = import.meta.env?.BASE_URL ?? '/';
        const response = await fetch(`${base}${uri}`, { signal: controller.signal });
        if (!response.ok) return null;
        const bytes = await response.arrayBuffer();
        const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
        const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
        if (hex !== sha256.toLowerCase()) return null; // synth fallback stays
        const buffer = await ctx.decodeAudioData(bytes.slice(0));
        this.realBufferCache.set(uri, buffer);
        return buffer;
      } catch {
        return null; // includes AbortError from a superseding cue/mute
      }
    })();
    this.realLoadInFlight.set(uri, load);
    void load.then(() => {
      if (this.realLoadAborts.get(uri) === controller) this.realLoadAborts.delete(uri);
      if (this.realLoadInFlight.get(uri) === load) this.realLoadInFlight.delete(uri);
    });
    return load;
  }

  private async startRealTrackFor(cue: BgmCue | null): Promise<boolean> {
    if (!cue || this.muted) return false;
    if (this.guildBgmMode === 'paused') {
      // Defer (do not consume one-shots silently); resume starts it.
      this.pendingRealCue = cue;
      return false;
    }
    if (!cue.loop && this.oneShotPlayedFor === cue.context) return false;
    const token = this.musicLoadToken;
    const buffer = await this.loadVerifiedBuffer(cue);
    // Superseded by a newer track/mute while loading: do not start.
    if (!buffer || token !== this.musicLoadToken || this.muted) return false;
    if (this.getGuildBgmState().paused) {
      this.pendingRealCue = cue;
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.stopRealTrack();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = cue.loop;
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(this.effectiveRealGain(), ctx.currentTime + 0.8);
    source.connect(gain);
    gain.connect(ctx.destination);
    if (cue.loop) {
      // Real BGM takes over from the synth bed.
      this.stopMusicLoop();
    } else {
      this.oneShotPlayedFor = cue.context;
      source.onended = () => {
        if (this.realSource === source) {
          this.realSource = null;
          this.realGain = null;
          this.realLoopActive = false;
        }
      };
    }
    source.start();
    this.realSource = source;
    this.realGain = gain;
    this.realLoopActive = cue.loop;
    if (this.pendingRealCue === cue) this.pendingRealCue = null;
    return true;
  }

  /**
   * Shared world-atmosphere ambience (worldAtmosphere.ts plan): filtered
   * noise layers (rain/wind/embers/water/disaster), synth birds/crickets,
   * scheduled thunder. Personal-media hooks are ineligible (no hash-pinned
   * Platinum rendition yet) — synth only, zero requests. Call ~1Hz.
   */
  public setAmbience(plan: AtmospherePlan): void {
    if (this.muted || !plan?.ambience) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.ambienceNodes) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 22222;
      for (let i = 0; i < data.length; i++) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        data[i] = (seed / 1073741824 - 1) * 0.6;
      }
      const bus = ctx.createGain();
      bus.gain.value = 0.5;
      bus.connect(ctx.destination);
      const layers: Record<string, { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode }> = {};
      for (const name of ['rain', 'wind', 'embers', 'water', 'disaster']) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate.value = name === 'wind' ? 0.5 : name === 'disaster' ? 0.35 : 1;
        const filter = ctx.createBiquadFilter();
        filter.type = name === 'rain' ? 'lowpass' : 'bandpass';
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(bus);
        source.start();
        layers[name] = { source, filter, gain };
      }
      this.ambienceNodes = { bus, layers };
    }
    const now = ctx.currentTime;
    const duck = Math.min(1, Math.max(0, plan.ambience.duckUnderMusic ?? 0.55));
    this.ambienceNodes.bus.gain.setTargetAtTime(duck * this.sfxVolume, now, 0.4);
    for (const [name, layer] of Object.entries(this.ambienceNodes.layers)) {
      const spec = (plan.ambience as unknown as Record<string, { level: number; filterHz: number }>)[name];
      if (!spec) continue;
      layer.gain.gain.setTargetAtTime(Math.min(1, Math.max(0, spec.level)) * 0.32, now, 0.5);
      layer.filter.frequency.setTargetAtTime(Math.min(8000, Math.max(60, spec.filterHz)), now, 0.5);
    }
    const lightning = plan.lightning;
    if (lightning.stormy && lightning.secondsUntilStrike !== null
      && lightning.secondsUntilStrike < 1.2
      && this.ambienceThunderStrike !== lightning.strikeId) {
      this.ambienceThunderStrike = lightning.strikeId;
      window.setTimeout(() => this.playThunder(),
        (lightning.secondsUntilStrike + lightning.thunderDelaySeconds) * 1000);
    }
    const chirp = plan.ambience.birds.level > 0.18 ? plan.ambience.birds
      : plan.ambience.crickets.level > 0.18 ? plan.ambience.crickets : null;
    if (chirp && now >= this.ambienceChirpAt) {
      this.ambienceChirpAt = now + 2.5 + (1 - chirp.level) * 6;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(chirp.filterHz, now);
      osc.frequency.exponentialRampToValueAtTime(chirp.filterHz * 1.35, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(chirp.filterHz * 0.9, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.028 * chirp.level * this.sfxVolume, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  }

  public playThunder(): void {
    if (this.muted || !this.ambienceNodes) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.ambienceNodes.layers.wind.source.buffer;
    source.playbackRate.value = 0.22;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 140;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + 2.5);
  }

  /** Two-tone disaster warning siren (watch = soft single, warning = triple). */
  public playDisasterWarning(level: 'watch' | 'warning' = 'warning'): void {
    if (this.muted) return;
    const tones = level === 'watch' ? [660] : [880, 660, 880];
    tones.forEach((freq, i) => {
      window.setTimeout(() => this.playTone(freq, freq, 0.24, 'triangle', 0.09), i * 280);
    });
  }

  public setMusicVolume(v: number): void {
    this.musicVolume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8;
    // Scaled by the Guild factor: changing volume while paused/ducked
    // updates the stored player volume without breaking the silence/duck.
    this.applyRealGain();
  }
  public setSfxVolume(v: number): void { this.sfxVolume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.9; }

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
    if (this.musicTrack === 'off' || this.guildBgmMode === 'paused') return;
    const cfg = TRACK_PATTERNS[this.musicTrack];
    const stepMs = (60 / cfg.bpm / 2) * 1000;

    this.musicTimer = window.setInterval(() => {
      // Guild pause stops advancement too: the step does not move.
      if (this.muted || this.musicTrack === 'off' || this.guildBgmMode === 'paused') return;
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
        bGain.gain.linearRampToValueAtTime(Math.max(0.0001, 0.045 * this.musicVolume * this.guildBgmFactor), now + 0.02);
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
      lGain.gain.linearRampToValueAtTime(Math.max(0.0001, 0.024 * this.musicVolume * this.guildBgmFactor), now + 0.015);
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
    gain.gain.linearRampToValueAtTime(Math.max(0.001, gainPeak * this.sfxVolume), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Catalogue synth SFX (animIconsAudio.ts): ui/combat/ability/weather
   *  recipes, through the same mute + sfx volume as every other effect. */
  public playCatalogueSfx(id: string): boolean {
    if (this.muted) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    return playCatalogueSfxRecipe(ctx, id, null, this.sfxVolume);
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
    // Real Ajaye jingle PA-0384 once its verified buffer is cached;
    // synth arpeggio until then (and preloads the jingle for next time).
    const jingle = BGM_CUES.find((c) => c.context === 'cipher') ?? null;
    const cached = jingle?.uri ? this.realBufferCache.get(jingle.uri) : undefined;
    const ctx = cached ? this.ensureContext() : null;
    if (cached && ctx) {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = cached;
      gain.gain.value = Math.max(0.001, 0.9 * this.sfxVolume);
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      return;
    }
    if (jingle) void this.loadVerifiedBuffer(jingle);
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
