import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LAUNCH_PREVIEW_AUDIO, LAUNCH_STAGES, LAUNCH_WATCHDOG, TRANSITION_FADE_MS,
  launchPreviewAudioAudible, launchPreviewAudioGain,
  type LaunchSequenceModel,
} from '../game/presentation';
import { useFocusTrap } from './accessibility';

// Launch sequence (platinum 2026-12-16): Platinum Studioz ident first,
// then the approved 30s Logo 1 showcase, then title. Mounted on the
// first App render (black fullscreen, above loading/title); App preloads
// behind it and defers engine construction until the ident ends.
// Skip = current stage, Skip all = straight to title/loading gate.
// Reduced-motion/data-saver/low-power: static poster + Continue, no
// video bytes and no forced audio.
// Darkness Awaits plays UNDER the 30s preview only (the showcase video
// is silent as authored): synced to the preview clock, fade in/out,
// stopped before Sakura Haze title BGM starts (App onDone), so the two
// never overlap. Muted autoplay: tap-for-sound enables ident + preview
// together (Replay intro is an explicit gesture, so it starts with
// sound); settings musicVolume scales both, settings muted and the
// launchPreviewMusic toggle gate them. Every failure path fails
// through; never stuck, never synth-substituted.
export interface LaunchDoneInfo {
  /** Sound was enabled (tap-for-sound / replay / skip gesture) and
   *  settings allow it: App may start Sakura Haze title BGM once. */
  soundEnabled: boolean;
}
export function LaunchSequence({
  model, baseUri, musicVolume = 0.8, muted = false, launchPreviewMusic = true,
  onStage, onDone,
}: {
  model: LaunchSequenceModel;
  baseUri: string;
  musicVolume?: number;
  muted?: boolean;
  launchPreviewMusic?: boolean;
  onStage?: (stageId: 'studioz' | 'showcase') => void;
  onDone: (reason: string, info: LaunchDoneInfo) => void;
}) {
  const stages = LAUNCH_STAGES.filter((s) => model.stages.includes(s.id));
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<'video' | 'static'>(model.mode === 'static' ? 'static' : 'video');
  const [leaving, setLeaving] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  // Replay intro is clicked in Settings: that gesture enables sound for
  // ident + preview (unless settings-muted). Cold launch starts muted.
  const [soundOn, setSoundOn] = useState(model.reason === 'replay' && !muted);
  const [status, setStatus] = useState('');
  const skipRef = useRef<HTMLButtonElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewFailedRef = useRef(false);
  // Guild music priority: Guild playing suppresses preview Darkness
  // (factor 0/duck), Guild pause/end/stop/mute reverts it. Element
  // keeps playing silently so it stays synced to the preview.
  const guildBgmFactorRef = useRef(1);
  useEffect(() => {
    const onGuildBgm = (event: Event) => {
      const detail = (event as CustomEvent).detail ?? {};
      guildBgmFactorRef.current = detail.state === 'paused' ? 0
        : detail.state === 'ducked'
          ? Math.max(0, Math.min(1, Number.isFinite(detail.duckLevel) ? detail.duckLevel : 0.25))
          : detail.state === 'playing' ? 1 : guildBgmFactorRef.current;
    };
    window.addEventListener('sleeves:guild-bgm', onGuildBgm);
    return () => window.removeEventListener('sleeves:guild-bgm', onGuildBgm);
  }, []);
  const fadeTimerRef = useRef<number | null>(null);
  const doneRef = useRef(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  useFocusTrap(rootRef, { initialFocusRef: skipRef });
  const stage = stages[Math.min(index, stages.length - 1)];
  const effectiveSound = soundOn && !muted && mode === 'video';
  const previewAudible = launchPreviewAudioAudible({
    mode, soundOn, muted, launchPreviewMusic, musicVolume,
  });

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);
  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  // Sync Darkness Awaits to the preview clock. Preview-only: pauses the
  // moment the showcase is not the playing stage (ident, static, stall,
  // skip fade handled by finish), seeks on drift / late tap-for-sound so
  // it joins at the video position instead of restarting, and applies
  // the fade envelope x settings musicVolume.
  const syncPreviewAudio = useCallback(() => {
    const audio = previewAudioRef.current;
    const video = videoRef.current;
    if (!audio || previewFailedRef.current) return;
    const audible = stage?.id === LAUNCH_PREVIEW_AUDIO.syncStage && previewAudible
      && !!video && !video.paused && !video.ended && !doneRef.current;
    if (!audible) { if (!audio.paused) audio.pause(); return; }
    const target = video.currentTime + LAUNCH_PREVIEW_AUDIO.startOffsetSeconds;
    if (Math.abs(audio.currentTime - target) > LAUNCH_PREVIEW_AUDIO.driftToleranceSeconds) {
      try { audio.currentTime = target; } catch { /* metadata not ready; next tick retries */ }
    }
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 30;
    audio.volume = Math.min(1, Math.max(0,
      musicVolume * guildBgmFactorRef.current
        * launchPreviewAudioGain(video.currentTime, duration)));
    if (audio.paused) {
      audio.play().catch(() => { /* gesture/policy: stays silent, video continues */ });
    }
  }, [stage?.id, previewAudible, musicVolume]);

  // Envelope/drift ticker while the preview is on screen.
  useEffect(() => {
    if (mode !== 'video' || stage?.id !== 'showcase') return;
    syncPreviewAudio();
    const timer = window.setInterval(syncPreviewAudio, 200);
    return () => window.clearInterval(timer);
  }, [mode, stage?.id, syncPreviewAudio]);

  // Ident sound follows the same tap-for-sound state; the showcase
  // video itself stays muted (Darkness Awaits is the separate track).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = Math.min(1, Math.max(0, musicVolume));
    video.muted = !(effectiveSound && stage?.id === 'studioz');
  }, [effectiveSound, stage?.id, musicVolume, index]);

  const stopPreviewAudio = useCallback((fadeMs: number) => {
    const audio = previewAudioRef.current;
    if (fadeTimerRef.current !== null) window.clearInterval(fadeTimerRef.current);
    if (!audio) return;
    if (fadeMs <= 0 || audio.paused || audio.volume <= 0.001) {
      audio.pause(); audio.removeAttribute('src'); audio.load();
      return;
    }
    // Skip/end fade: ramp to silence and STOP before onDone fires, so
    // Sakura Haze title BGM can never overlap Darkness Awaits.
    const startVolume = audio.volume;
    const startedAt = performance.now();
    fadeTimerRef.current = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - startedAt) / fadeMs);
      audio.volume = startVolume * (1 - t);
      if (t >= 1) {
        if (fadeTimerRef.current !== null) window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
        audio.pause(); audio.removeAttribute('src'); audio.load();
      }
    }, 30);
  }, []);

  const finish = useCallback((reason: string, gestured = false) => {
    if (doneRef.current) return;
    doneRef.current = true;
    clearTimers();
    const video = videoRef.current;
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    stopPreviewAudio(LAUNCH_PREVIEW_AUDIO.skipFadeMs);
    setLeaving(true);
    const soundEnabled = mode === 'video' && !muted && (soundOn || gestured);
    window.setTimeout(() => onDone(reason, { soundEnabled }), TRANSITION_FADE_MS + 60);
  }, [clearTimers, onDone, stopPreviewAudio, mode, muted, soundOn]);

  const next = useCallback((reason: string, gestured = false) => {
    clearTimers();
    if (index + 1 >= stages.length) { finish(reason, gestured); return; }
    // Ident -> preview keeps the tap-for-sound state: sound enabled on
    // the ident carries into Darkness Awaits under the preview.
    setVideoReady(false); setStatus('');
    setIndex(index + 1);
  }, [clearTimers, finish, index, stages.length]);

  // Stage start: notify App (ident end => engine build may start),
  // arm watchdogs, attempt autoplay (muted unless sound enabled).
  useEffect(() => {
    if (!stage) { finish('no-stages'); return; }
    onStage?.(stage.id);
    (window as unknown as { __launchTiming?: Record<string, unknown> }).__launchTiming = {
      ...((window as unknown as { __launchTiming?: Record<string, unknown> }).__launchTiming || {}),
      [stage.id + 'StartedAt']: performance.now(),
    };
    if (mode === 'static') return;
    let playing = false;
    let lastTime = -1;
    let lastAdvanceAt = Date.now();
    const video = videoRef.current;
    const onPlaying = () => { playing = true; setVideoReady(true); syncPreviewAudio(); };
    const onPause = () => { previewAudioRef.current?.pause(); };
    const onTime = () => {
      if (video && video.currentTime !== lastTime) {
        lastTime = video.currentTime; lastAdvanceAt = Date.now();
      }
    };
    video?.addEventListener('playing', onPlaying);
    video?.addEventListener('pause', onPause);
    video?.addEventListener('waiting', onPause);
    video?.addEventListener('timeupdate', onTime);
    later(() => { if (!playing) { setStatus('Intro unavailable — continuing'); next('canplay-timeout'); } },
      LAUNCH_WATCHDOG.canplayMs);
    later(() => next('max-duration'), stage.maxMs);
    const stallCheck = () => {
      if (doneRef.current) return;
      if (playing && Date.now() - lastAdvanceAt > LAUNCH_WATCHDOG.stallMs) { next('stall'); return; }
      later(stallCheck, 1000);
    };
    later(stallCheck, 1000);
    video?.play().catch(() => {
      // Sound-on autoplay rejected (replay gesture expired): retry muted
      // so the sequence still plays; tap-for-sound re-enables audio.
      if (video && !video.muted) {
        video.muted = true;
        setSoundOn(false);
        setStatus('Tap for sound');
        video.play().catch(() => {
          setStatus('Tap to play, or Skip');
          later(() => { if (!playing) next('autoplay-rejected'); }, LAUNCH_WATCHDOG.autoplayRejectMs);
        });
        return;
      }
      setStatus('Tap to play, or Skip');
      later(() => { if (!playing) next('autoplay-rejected'); }, LAUNCH_WATCHDOG.autoplayRejectMs);
    });
    skipRef.current?.focus();
    return () => {
      video?.removeEventListener('playing', onPlaying);
      video?.removeEventListener('pause', onPause);
      video?.removeEventListener('waiting', onPause);
      video?.removeEventListener('timeupdate', onTime);
      clearTimers();
    };
  }, [index, mode]);

  // Low-power downgrade: brief battery check behind the black poster.
  // Static mode forces no audio: preview track pauses with the video.
  useEffect(() => {
    if (mode !== 'video') return;
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ charging: boolean; level: number }>;
    };
    let cancelled = false;
    nav.getBattery?.()
      .then((b) => {
        if (!cancelled && b && !b.charging && b.level <= 0.2 && !videoReady) {
          previewAudioRef.current?.pause();
          setMode('static');
        }
      })
      .catch(() => { /* video continues */ });
    return () => { cancelled = true; };
  }, []);

  const toggleSound = () => {
    if (muted) { setStatus('Muted in settings'); return; }
    const turningOn = !soundOn;
    setSoundOn(turningOn);
    const video = videoRef.current;
    if (turningOn) {
      // Enables ident + preview together: unmute the ident now, and
      // Darkness Awaits joins the preview at its current position.
      if (video && stage?.id === 'studioz') {
        video.muted = false;
        video.volume = Math.min(1, Math.max(0, musicVolume));
      }
      if (video?.paused && !doneRef.current) {
        video.play().catch(() => next('play-rejected'));
      }
      // Preview sync runs on the next ticker tick / playing event with
      // the new soundOn state; seek happens there, synced not restarted.
      setStatus(stage?.id === 'showcase' && launchPreviewMusic
        ? 'Darkness Awaits — sound on' : 'Sound on');
    } else {
      if (video) video.muted = true;
      previewAudioRef.current?.pause();
      setStatus('Sound off');
    }
  };


  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); finish('skip-all-key', true); }
      else if ((e.key === 'Enter' || e.key === ' ')
        && (document.activeElement as HTMLElement | null)?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (mode === 'static') finish('continue-key'); else next('skip-key', true);
      } else if (e.key.toLowerCase() === 'm' && mode === 'video') {
        e.preventDefault(); toggleSound();
      }
    };
    window.addEventListener('keydown', onKey, true);
    let prev: boolean[] = [];
    const padTimer = window.setInterval(() => {
      try {
        const pads = [...(navigator.getGamepads?.() || [])].filter(Boolean) as Gamepad[];
        const pressed = [0, 1, 9].map((i) => pads.some((pad) => pad.buttons?.[i]?.pressed));
        // Edge-trigger: a held button from the previous screen never skips.
        if ((pressed[1] && !prev[1]) || (pressed[2] && !prev[2])) finish('skip-all-pad');
        else if (pressed[0] && !prev[0]) {
          if (mode === 'static') finish('continue-pad'); else next('skip-pad');
        }
        prev = pressed;
      } catch { /* other skips still work */ }
    }, 80);
    return () => { window.removeEventListener('keydown', onKey, true); window.clearInterval(padTimer); };
  }, [finish, mode, next, toggleSound]);

  if (!stage) return null;
  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`sleeves-startup launch-sequence${leaving ? ' sleeves-startup-leaving' : ''}${videoReady ? ' sleeves-startup-has-video' : ''}${mode === 'static' ? ' is-static' : ''}`}
      data-mode={mode}
      data-stage={stage.id}
      data-rendition={stage.uri}
      data-preview-audio={mode === 'video' ? LAUNCH_PREVIEW_AUDIO.uri : undefined}
      data-sound={effectiveSound ? 'on' : 'off'}
      role="dialog"
      aria-modal="true"
      aria-label="Launch intro. Skip goes to the next part, Skip all goes to the title."
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        if (mode === 'video') toggleSound();
      }}
    >
      <img className="launch-poster" src={`${baseUri}${stage.poster}`} alt="" decoding="async" />
      {mode === 'video' && (
        <video
          key={stage.id}
          ref={videoRef}
          className="sleeves-startup-video"
          src={`${baseUri}${stage.uri}`}
          poster={`${baseUri}${stage.poster}`}
          muted={!effectiveSound || stage.id !== 'studioz'}
          autoPlay
          playsInline
          preload="auto"
          aria-hidden="true"
          onEnded={() => next('ended')}
          onError={() => next('error')}
        />
      )}
      {mode === 'video' && launchPreviewMusic && !muted && musicVolume > 0 && (
        // Darkness Awaits rendition: preloads behind the ident, plays
        // only under the preview (syncPreviewAudio), never loops.
        <audio
          ref={previewAudioRef}
          src={`${baseUri}${LAUNCH_PREVIEW_AUDIO.uri}`}
          preload="auto"
          aria-hidden="true"
          onError={() => { previewFailedRef.current = true; }}
        />
      )}
      <div className="sleeves-startup-fallback" aria-hidden="true">
        <div className="sleeves-startup-monogram">PS</div>
        <div className="sleeves-startup-wordmark">PLATINUM STUDIOZ</div>
        <div className="sleeves-startup-sub">THE 5 SLEEVES</div>
      </div>
      <div className="launch-status" role="status" aria-live="polite">
        {status || (stage.id === 'studioz'
          ? 'Platinum Studioz'
          : launchPreviewMusic
            ? 'The 5 Sleeves — showcase · Darkness Awaits'
            : 'The 5 Sleeves — showcase')}
      </div>
      <div className="launch-controls">
        {mode === 'video' && stage.hasAudio && (
          <button type="button" className="launch-btn" onClick={toggleSound}
            aria-label={muted ? 'Sound is muted in settings' : 'Tap for sound'}>
            {muted ? '🔇 Muted in settings' : effectiveSound ? '🔊 Sound on' : '🔇 Tap for sound'}
          </button>
        )}
        {mode === 'static' ? (
          <>
            {index + 1 < stages.length && (
              <button ref={skipRef} type="button" className="launch-btn" onClick={() => next('next-static')}
                aria-label="Next part (controller A or Cross, Enter or Space)">Next Ⓐ/✕</button>
            )}
            <button type="button" className="launch-btn" onClick={() => finish('continue')}
              aria-label="Continue to the title">Continue Ⓐ/✕</button>
          </>
        ) : (
          <button ref={skipRef} type="button" className="launch-btn" onClick={() => next('skip', true)}
            aria-label="Skip this part (controller A or Cross, Enter or Space)">Skip Ⓐ/✕</button>
        )}
        <button type="button" className="launch-btn"
          onClick={() => finish('skip-all', mode === 'video')}
          aria-label="Skip all intro (controller B or Circle, Escape)">Skip all ⓑ/○</button>
      </div>
      <div className="sleeves-startup-hint launch-hint" aria-hidden="true">
        Ⓐ/✕ SKIP · ⓑ/○ SKIP ALL · ENTER SKIP · ESC SKIP ALL · TAP VIDEO FOR SOUND
      </div>
    </div>
  );
}

// Back-compat name.
export const StartupOverlay = LaunchSequence;
