// Generated voice BARKS only (not dialogue). Procedural WebAudio formant
// synth: no external audio, no voice cloning, no recorded performer.
// Shared contract: sleeves.voiceBarks.v1 (see VOICE-BARKS-CONTRACT.md).
export const VOICE_BARK_STORAGE_KEY = 'sleeves.voiceBarks.v1';
export const VOICE_BARK_EVENT = 'sleeves:voice-bark';
export const GLOBAL_COOLDOWN_MS = 1100;

export const VOICE_PROFILES = Object.freeze([
  { id: 'masc-deep', label: 'Masculine · Deep', group: 'masculine', pitch: 92, formant: 0.82, rate: 0.92, breath: 0.10 },
  { id: 'masc-bright', label: 'Masculine · Bright', group: 'masculine', pitch: 128, formant: 0.95, rate: 1.05, breath: 0.16 },
  { id: 'fem-warm', label: 'Feminine · Warm', group: 'feminine', pitch: 196, formant: 1.12, rate: 0.98, breath: 0.18 },
  { id: 'fem-bright', label: 'Feminine · Bright', group: 'feminine', pitch: 238, formant: 1.24, rate: 1.10, breath: 0.22 },
  { id: 'neutral-soft', label: 'Neutral · Soft', group: 'neutral', pitch: 152, formant: 1.00, rate: 0.95, breath: 0.20 },
  { id: 'neutral-crisp', label: 'Neutral · Crisp', group: 'neutral', pitch: 172, formant: 1.06, rate: 1.08, breath: 0.12 },
].map(Object.freeze));


// Named NPC bark roster (platinum 2026-12-16). Four named women: Ella,
// Alexis, Mother, Christina. Cipher is separate: female-presenting
// spirit-AI bonded exclusively to Ajaye, never a selectable player voice.
// Ella = Water/Tide (canon; design-sheet options pending approval).
// Mother = Ajaye's mother (canon; approved master pending selection).
// Alexis / Christina: role + design NOT in canon found -- options pending
// platinum approval, do not invent final; character Alexis is not assumed
// to be the Cards & Puzzles repo owner (no evidence found).
export const NPC_VOICE_ROSTER = Object.freeze({
  ella:      { name: 'Ella',      kind: 'named-woman', status: 'canon-water-tide; design options pending approval', pitch: 212, formant: 1.16, rate: 1.02, breath: 0.16 },
  alexis:    { name: 'Alexis',    kind: 'named-woman', status: 'role/design missing; options pending approval', pitch: 188, formant: 1.08, rate: 0.99, breath: 0.18 },
  mother:    { name: 'Mother',    kind: 'named-woman', status: 'canon-ajaye-mother; master pending selection', pitch: 176, formant: 1.04, rate: 0.94, breath: 0.20 },
  christina: { name: 'Christina', kind: 'named-woman', status: 'canon-aunty-christina relay expert; design/biography options pending approval', pitch: 226, formant: 1.20, rate: 1.06, breath: 0.14 },
  cipher:    { name: 'Cipher',    kind: 'spirit-ai',   status: 'female-presenting spirit-AI; Ajaye-only, not selectable', pitch: 204, formant: 1.28, rate: 1.00, breath: 0.06 },
});

// contour = pitch multipliers over the bark; formants = vowel F1/F2 (Hz, pre-profile scale)
export const BARK_TYPES = Object.freeze({
  hurt:        { subtitle: '[hurt grunt]',        contour: [1.15, 0.82, 0.68], duration: 0.28, formants: [520, 900],  cooldownMs: 2600, priority: 2 },
  curious:     { subtitle: '[curious hum]',       contour: [0.95, 1.08, 1.22], duration: 0.42, formants: [380, 1100], cooldownMs: 4000, priority: 1 },
  effort:      { subtitle: '[effort grunt]',      contour: [0.85, 1.05, 0.78], duration: 0.30, formants: [600, 850],  cooldownMs: 3000, priority: 1 },
  surprise:    { subtitle: '[surprised gasp]',    contour: [1.25, 1.55, 1.30], duration: 0.32, formants: [700, 1250], cooldownMs: 3500, priority: 2 },
  greeting:    { subtitle: '[friendly greeting hum]', contour: [1.0, 1.18, 1.05, 1.22], duration: 0.55, formants: [480, 1150], cooldownMs: 8000, priority: 1 },
  acknowledge: { subtitle: '[acknowledging hum]', contour: [1.05, 0.95],       duration: 0.30, formants: [420, 1000], cooldownMs: 2500, priority: 1 },
  warning:     { subtitle: '[warning call]',      contour: [1.2, 1.35, 1.2, 1.4], duration: 0.50, formants: [650, 1050], cooldownMs: 5000, priority: 3 },
  victory:     { subtitle: '[victory cheer]',     contour: [1.0, 1.25, 1.45, 1.6], duration: 0.65, formants: [620, 1200], cooldownMs: 6000, priority: 3 },
  defeat:      { subtitle: '[defeated sigh]',     contour: [1.05, 0.88, 0.70], duration: 0.60, formants: [450, 800],  cooldownMs: 6000, priority: 3 },
});

export function normalizeVoiceSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const profile = VOICE_PROFILES.some(p => p.id === s.profileId) ? s.profileId : 'neutral-soft';
  const volume = Number.isFinite(s.volume) ? Math.min(1, Math.max(0, s.volume)) : 0.7;
  return { profileId: profile, volume, muted: s.muted === true, subtitles: s.subtitles !== false, enabled: s.enabled !== false };
}
export function profileById(id) { return VOICE_PROFILES.find(p => p.id === id) || VOICE_PROFILES[4]; }

export function createVoiceBarks({ storage = null, now = () => Date.now(), synth = null, onSubtitle = null } = {}) {
  let settings = normalizeVoiceSettings(null);
  try { settings = normalizeVoiceSettings(JSON.parse(storage?.getItem(VOICE_BARK_STORAGE_KEY) || 'null')); } catch { /* keep defaults */ }
  let lastGlobalAt = -Infinity;
  const lastByType = new Map();
  function persist() { try { storage?.setItem(VOICE_BARK_STORAGE_KEY, JSON.stringify(settings)); } catch { /* private mode */ } }
  function bark(type, { combat = false, force = false, speaker = null } = {}) {
    const def = BARK_TYPES[type];
    if (!def) return { played: false, reason: 'unknown-bark', type };
    if (!settings.enabled || settings.muted || settings.volume <= 0) {
      if (settings.subtitles && onSubtitle && settings.enabled) onSubtitle(def.subtitle, type);
      return { played: false, reason: settings.muted ? 'muted' : 'disabled', type, subtitle: def.subtitle };
    }
    const t = now();
    const perCooldown = def.cooldownMs * (combat ? 1.6 : 1); // no bark spam in combat
    if (!force && t - (lastByType.get(type) ?? -Infinity) < perCooldown) return { played: false, reason: 'per-bark-cooldown', type, subtitle: def.subtitle };
    if (!force && def.priority < 3 && t - lastGlobalAt < GLOBAL_COOLDOWN_MS) return { played: false, reason: 'global-cooldown', type, subtitle: def.subtitle };
    lastByType.set(type, t); lastGlobalAt = t;
    const npc = speaker ? NPC_VOICE_ROSTER[speaker] : null;
    const profile = npc ? { id: `npc-${speaker}`, ...npc } : profileById(settings.profileId);
    const subtitle = npc ? `${npc.name}: ${def.subtitle}` : def.subtitle;
    let sounded = false;
    try { sounded = synth ? synth({ type, def, profile, volume: settings.volume }) !== false : false; } catch { sounded = false; }
    if (settings.subtitles && onSubtitle) onSubtitle(subtitle, type);
    return { played: true, sounded, type, subtitle, profileId: profile.id, speaker: speaker || null };
  }
  return {
    bark,
    preview(profileId) { // preview ignores cooldowns, respects mute/volume via bark force path only if audible
      const prev = settings.profileId;
      if (VOICE_PROFILES.some(p => p.id === profileId)) settings = { ...settings, profileId };
      const r = bark('greeting', { force: true });
      settings = { ...settings, profileId: prev };
      return r;
    },
    getSettings: () => ({ ...settings }),
    updateSettings(patch) { settings = normalizeVoiceSettings({ ...settings, ...patch }); persist(); return { ...settings }; },
  };
}

// Procedural formant synth: sawtooth glottis source through two bandpass
// formant filters + breath noise. Returns false when WebAudio unavailable.
export function synthBark(ctx, { def, profile, volume }) {
  if (!ctx || typeof ctx.createOscillator !== 'function') return false;
  const t0 = ctx.currentTime;
  const dur = def.duration / profile.rate;
  const osc = ctx.createOscillator(); osc.type = 'sawtooth';
  const n = def.contour.length;
  def.contour.forEach((m, i) => {
    const at = t0 + (dur * i) / Math.max(1, n - 1);
    const f = profile.pitch * m;
    if (i === 0) osc.frequency.setValueAtTime(f, at); else osc.frequency.exponentialRampToValueAtTime(Math.max(30, f), at);
  });
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * 0.22), t0 + Math.min(0.05, dur * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const mix = ctx.createGain(); mix.gain.value = 1;
  def.formants.forEach((f, i) => {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = f * profile.formant; bp.Q.value = i === 0 ? 4 : 7;
    const fg = ctx.createGain(); fg.gain.value = i === 0 ? 1 : 0.55;
    osc.connect(bp); bp.connect(fg); fg.connect(mix);
  });
  // breath noise
  try {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const ng = ctx.createGain(); ng.gain.value = profile.breath * 0.35;
    src.connect(hp); hp.connect(ng); ng.connect(mix);
    src.start(t0); src.stop(t0 + dur);
  } catch { /* breath is optional */ }
  mix.connect(gain); gain.connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
  return true;
}

export function mountVoiceBarks({ document: doc = globalThis.document, window: win = globalThis.window } = {}) {
  if (!doc?.body || !win) return null;
  if (doc.querySelector('[data-voice-barks]')) return win.VoiceBarks || null;
  let ctx = null;
  const ensureCtx = () => {
    const Ctor = win.AudioContext || win.webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) ctx = new Ctor();
    if (ctx.state === 'suspended') ctx.resume?.().catch(() => {});
    return ctx;
  };
  const reduced = () => win.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const sub = doc.createElement('div');
  sub.setAttribute('role', 'status'); sub.setAttribute('aria-live', 'polite');
  sub.dataset.voiceBarkSubtitle = '';
  // Subtitle only (never a button): bottom-centre, lifted clear of the
  // touch joystick/action corners and the quick-inventory strip.
  sub.style.cssText = 'position:fixed;left:50%;bottom:calc(112px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9998;pointer-events:none;background:rgba(10,10,14,.82);color:#fff;padding:6px 14px;border-radius:999px;font:600 15px system-ui,sans-serif;opacity:0;max-width:92vw;text-align:center';
  let subTimer = null;
  const showSubtitle = (text) => {
    sub.textContent = text;
    sub.style.transition = reduced() ? 'none' : 'opacity .18s ease';
    sub.style.opacity = '1';
    clearTimeout(subTimer);
    subTimer = setTimeout(() => { sub.style.opacity = '0'; }, 1800);
  };
  const engine = createVoiceBarks({
    storage: win.localStorage,
    synth: (args) => synthBark(ensureCtx(), args),
    onSubtitle: showSubtitle,
  });

  // Platinum 2026-12-17: NO stray corner "Voice" button. The voice rows
  // live inside Settings / Quick Settings as a proper settings section:
  // the host page renders <div data-voice-barks-settings></div> in its
  // audio settings and this panel is moved into it (and rescued back to
  // a hidden holder when a React settings screen unmounts). With no host
  // on screen, openSettings() shows the same panel in a centred dialog.
  const holder = doc.createElement('div');
  holder.dataset.voiceBarksHolder = '';
  holder.hidden = true;
  const panel = doc.createElement('section');
  panel.dataset.voiceBarks = '';
  panel.setAttribute('aria-label', 'Generated voice barks');
  panel.style.cssText = 'width:100%;box-sizing:border-box;background:rgba(16,16,22,.55);border:1px solid rgba(255,255,255,.22);border-radius:12px;padding:12px 14px;color:#f4f1ea;font:500 14px system-ui,sans-serif;text-align:left';
  const s = engine.getSettings();
  panel.innerHTML = `
    <h3 style="margin:0 0 4px;font-size:15px"><span aria-hidden="true">♪</span> Character voice (generated)</h3>
    <p style="margin:0 0 6px;opacity:.8;font-size:12px">Short generated barks only — no dialogue, no recordings.</p>
    <label style="display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" data-vb-enabled ${s.enabled ? 'checked' : ''}> Voice barks on</label>
    <div role="radiogroup" aria-label="Voice profile">
      ${VOICE_PROFILES.map(p => `<label style="display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer"><input type="radio" name="vb-profile" value="${p.id}" ${p.id === s.profileId ? 'checked' : ''}> ${p.label}</label>`).join('')}
    </div>
    <button type="button" data-vb-preview style="min-width:44px;min-height:44px;width:100%;margin:8px 0;border-radius:10px;cursor:pointer"><span aria-hidden="true">▶</span> Preview voice</button>
    <label style="display:block;margin:8px 0">Bark volume
      <input type="range" data-vb-volume min="0" max="100" value="${Math.round(s.volume * 100)}" style="width:100%;min-height:44px" aria-label="Bark volume">
    </label>
    <label style="display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" data-vb-mute ${s.muted ? 'checked' : ''}> Mute barks</label>
    <label style="display:flex;gap:8px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" data-vb-subs ${s.subtitles ? 'checked' : ''}> Subtitles like [hurt grunt]</label>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
      ${Object.keys(BARK_TYPES).map(t => `<button type="button" data-vb-test="${t}" style="min-height:44px;min-width:44px;padding:8px 10px;border-radius:999px;cursor:pointer">${t}</button>`).join('')}
    </div>`;
  const refresh = () => {
    const cur = engine.getSettings();
    panel.querySelectorAll('input[name="vb-profile"]').forEach((el) => { el.checked = el.value === cur.profileId; });
    const set = (sel, fn) => { const el = panel.querySelector(sel); if (el) fn(el); };
    set('[data-vb-enabled]', (el) => { el.checked = cur.enabled; });
    set('[data-vb-mute]', (el) => { el.checked = cur.muted; });
    set('[data-vb-subs]', (el) => { el.checked = cur.subtitles; });
    set('[data-vb-volume]', (el) => { el.value = String(Math.round(cur.volume * 100)); });
  };
  panel.addEventListener('change', (e) => {
    const el = e.target;
    if (el.name === 'vb-profile') { engine.updateSettings({ profileId: el.value }); ensureCtx(); engine.preview(el.value); }
    if (el.matches('[data-vb-enabled]')) engine.updateSettings({ enabled: el.checked });
    if (el.matches('[data-vb-mute]')) engine.updateSettings({ muted: el.checked });
    if (el.matches('[data-vb-subs]')) engine.updateSettings({ subtitles: el.checked });
  });
  panel.addEventListener('input', (e) => {
    if (e.target.matches('[data-vb-volume]')) engine.updateSettings({ volume: Number(e.target.value) / 100 });
  });
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-vb-preview]')) { ensureCtx(); engine.preview(engine.getSettings().profileId); }
    const test = e.target.closest('[data-vb-test]');
    if (test) { ensureCtx(); engine.bark(test.dataset.vbTest, { force: true }); }
  });

  let dialog = null;
  const attach = () => {
    if (dialog) return; // centred dialog owns the panel while open
    const host = doc.querySelector('[data-voice-barks-settings]');
    if (host) { if (panel.parentElement !== host) host.appendChild(panel); }
    else if (panel.parentElement !== holder) holder.appendChild(panel);
    refresh();
  };
  const closeDialog = () => {
    if (!dialog) return;
    dialog.remove(); dialog = null;
    attach();
  };
  const openSettings = () => {
    ensureCtx(); refresh();
    const host = doc.querySelector('[data-voice-barks-settings]');
    if (host) {
      attach();
      host.scrollIntoView?.({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
      panel.querySelector('[data-vb-enabled]')?.focus?.({ preventScroll: true });
      return true;
    }
    if (dialog) return true;
    dialog = doc.createElement('div');
    dialog.dataset.voiceBarksDialog = '';
    dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', 'Character voice settings');
    dialog.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));background:rgba(4,4,14,.72)';
    const box = doc.createElement('div');
    box.style.cssText = 'width:min(420px,100%);max-height:92dvh;overflow-y:auto';
    const close = doc.createElement('button');
    close.type = 'button'; close.textContent = 'Close voice settings';
    close.style.cssText = 'min-width:44px;min-height:44px;width:100%;margin-top:8px;border-radius:10px;cursor:pointer';
    close.addEventListener('click', closeDialog);
    box.append(panel, close);
    dialog.appendChild(box);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) closeDialog(); });
    dialog.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDialog(); });
    doc.body.appendChild(dialog);
    close.focus?.();
    return true;
  };
  holder.appendChild(panel);
  doc.body.append(sub, holder);
  attach();
  // Settings screens mount/unmount (React) or are revealed later: keep
  // the panel inside the settings host whenever one exists.
  if (typeof win.MutationObserver === 'function') {
    let queued = false;
    const observer = new win.MutationObserver(() => {
      if (queued) return; queued = true;
      queueMicrotask(() => { queued = false;
        // Fast path: already inside a settings host (HUD mutations are frequent).
        if (panel.parentElement?.hasAttribute?.('data-voice-barks-settings')) return;
        attach(); });
    });
    observer.observe(doc.body, { childList: true, subtree: true });
  }
  win.addEventListener('sleeves:open-voice-settings', openSettings);

  win.addEventListener(VOICE_BARK_EVENT, (e) => {
    const d = e.detail || {};
    if (typeof d.type === 'string') engine.bark(d.type, { combat: d.combat === true, speaker: typeof d.speaker === 'string' ? d.speaker : null });
  });
  // Greeting once per session, on first gesture (also unlocks audio).
  let greeted = false;
  const greet = () => { if (!greeted) { greeted = true; engine.bark('greeting'); } };
  win.addEventListener('pointerdown', greet, { once: true });
  win.addEventListener('keydown', greet, { once: true });

  const api = { ...engine, profiles: VOICE_PROFILES, barkTypes: BARK_TYPES, npcRoster: NPC_VOICE_ROSTER, reducedMotion: reduced, openSettings };
  win.VoiceBarks = api;
  return api;
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mountVoiceBarks(), { once: true });
  else mountVoiceBarks();
}
export default { VOICE_PROFILES, BARK_TYPES, NPC_VOICE_ROSTER, createVoiceBarks, mountVoiceBarks, normalizeVoiceSettings };
