// Animation frames, icons, synth SFX and region BGM assignment.
// Canon: Wind/Water/Earth/Fire domains; Dark = darkness-spirit identity
// (domain null); no Cipher sprite/icon/ability. Real BGM renditions are
// Sakura Haze (menu) + Darkness Awaits (dark/Kael scenes + preview only) + KungFu
// (combat/arena/boss/raid) are real hash-pinned renditions (synth
// load-failure fallback); region cues are labelled synth. Masters
// never ship.
export const ANIM_CHARACTERS = Object.freeze(["npc-ajaye","npc-sensei","npc-merchant","npc-villager-wind","npc-villager-water","npc-villager-earth","npc-villager-fire","npc-villager-dark","enemy-wind","enemy-water","enemy-earth","enemy-fire","enemy-dark","enemy-drone","boss-rust-warden","boss-sensei-unheld","boss-gatekeeper"]);
export const ANIM_CLIPS = Object.freeze({
  idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
  walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
  attack: Object.freeze({ frames: 3, fps: 12, loop: false }),
  hurt: Object.freeze({ frames: 1, fps: 8, loop: false }),
  telegraph: Object.freeze({ frames: 1, fps: 4, loop: true })
});
export function animFramePath(character: string, clip: string, frame: number, base = "assets/anim") {
  const clipDef = (ANIM_CLIPS as Record<string, { frames: number; fps: number; loop: boolean }>)[clip];
  if (!(ANIM_CHARACTERS as readonly string[]).includes(character) || !clipDef) return null;
  const n = clipDef.frames;
  const f = ((Math.floor(frame) % n) + n) % n;
  return `${base}/${character}/${clip}-${f}.png`;
}
export function animFrameAt(character: string, clip: string, elapsedMs: number, base?: string) {
  const c = (ANIM_CLIPS as Record<string, { frames: number; fps: number; loop: boolean }>)[clip]; if (!c) return null;
  return animFramePath(character, clip, Math.floor(elapsedMs / (1000 / c.fps)), base);
}
export const ICONS = Object.freeze(["ability-gale-push","ability-tide-snare","ability-bulwark","ability-ember-lance","domain-wind","domain-water","domain-earth","domain-fire","identity-darkness-spirit","item-potion","item-elixir","item-core","item-herb","item-crystal","item-key","item-chest","currency-credits","currency-sigil","pad-a","pad-b","pad-x","pad-y","pad-lb","pad-rb","pad-lt","pad-rt","pad-dpad","key-wasd","key-arrows","touch-tap","mouse","ui-heart","ui-star","ui-quest","ui-map"]);
export const iconPath = (id: string, base = "assets/icons") => (ICONS as readonly string[]).includes(id) ? `${base}/${id}.png` : null;

// Synth SFX library: pure recipes (oscillator/noise envelopes), no assets.
type SfxRecipe =
  | { kind: "tone"; freq: number; dur: number; wave: OscillatorType; gain: number; slide: number }
  | { kind: "noise"; dur: number; gain: number; filter: number };
const tone = (freq: number, dur: number, wave: OscillatorType = "sine", gain = 0.18, slide = 0): SfxRecipe => Object.freeze({ kind: "tone", freq, dur, wave, gain, slide });
const noise = (dur: number, gain = 0.12, filter = 1200): SfxRecipe => Object.freeze({ kind: "noise", dur, gain, filter });
export const SFX = Object.freeze({
  "ui.move": tone(660,.05,"triangle",.08), "ui.confirm": tone(880,.09,"triangle",.12,220),
  "ui.back": tone(440,.08,"triangle",.1,-160), "ui.error": tone(160,.16,"square",.08),
  "combat.swing": noise(.12,.1,2400), "combat.hit": noise(.09,.18,700),
  "combat.block": tone(220,.08,"square",.12), "combat.parry": tone(1320,.14,"triangle",.16,440),
  "combat.ko": tone(98,.5,"sawtooth",.2,-50), "ability.wind": noise(.3,.1,3000),
  "ability.water": tone(520,.3,"sine",.14,-260), "ability.earth": noise(.35,.2,300),
  "ability.fire": noise(.3,.16,1600), "pickup": tone(1046,.12,"sine",.14,523),
  "chest.open": tone(784,.25,"triangle",.14,392), "door.open": noise(.25,.08,500),
  "footstep": noise(.05,.05,600), "weather.rain": noise(1,.04,2000),
  "weather.thunder": noise(.7,.22,220), "level.up": tone(659,.35,"triangle",.16,659)
});
export function playSfx(ctx: AudioContext | null | undefined, id: string, destination?: AudioNode | null, volume = 1) {
  const r = (SFX as Record<string, SfxRecipe>)[id]; if (!ctx || !r) return false;
  const t = ctx.currentTime, out = destination || ctx.destination;
  const g = ctx.createGain(); g.gain.setValueAtTime(r.gain * volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + r.dur); g.connect(out);
  if (r.kind === "tone") {
    const o = ctx.createOscillator(); o.type = r.wave; o.frequency.setValueAtTime(r.freq, t);
    if (r.slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, r.freq + r.slide), t + r.dur);
    o.connect(g); o.start(t); o.stop(t + r.dur);
  } else {
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * r.dur), ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i=0;i<d.length;i++) d[i] = Math.random()*2-1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type="lowpass"; f.frequency.value=r.filter;
    src.connect(f); f.connect(g); src.start(t);
  }
  return true;
}

// Region BGM: menu/explore/combat use real renditions; regions synth-labelled.
export const REGION_BGM = Object.freeze({
  centre: Object.freeze({ cue:"menu.main", title:"Sakura Haze", source:"real-rendition", domain:null }),
  wind: Object.freeze({ cue:"region.wind", title:"Gale Drift (synth)", source:"synth-fallback", domain:"wind", tempo:84, root:293.66 }),
  water: Object.freeze({ cue:"region.water", title:"Tide Glass (synth)", source:"synth-fallback", domain:"water", tempo:66, root:261.63 }),
  earth: Object.freeze({ cue:"region.earth", title:"Stone Breath (synth)", source:"synth-fallback", domain:"earth", tempo:58, root:196 }),
  fire: Object.freeze({ cue:"region.fire", title:"Ember Road (synth)", source:"synth-fallback", domain:"fire", tempo:96, root:220 }),
  dark: Object.freeze({ cue:"dark.scene", title:"Darkness Awaits", source:"real-rendition", domain:null, identity:"darkness-spirit" }),
  tower: Object.freeze({ cue:"combat.tower", title:"KungFu", source:"real-rendition", domain:null }),
  arena: Object.freeze({ cue:"combat.tower", title:"KungFu", source:"real-rendition", domain:null })
});
export const regionBgm = (region: unknown) =>
  (REGION_BGM as Record<string, (typeof REGION_BGM)[keyof typeof REGION_BGM]>)[String(region || "").toLowerCase()] || REGION_BGM.centre;
