// @ts-nocheck — portable JS kit, JSDoc-typed, shared across games
// Framework-agnostic character customizer panel (vanilla DOM, no deps).
// Usage in any web game (Three.js, Multiverse, legacy 3D, Fighting):
//   import { createCharacterCustomizer } from "./customizer.mjs";
//   const ui = createCharacterCustomizer(document.querySelector("#panel"), {
//     config: getPreset("operative-wind"),
//     onChange: (cfg) => applyToThreeObject(model, cfg, THREE),
//   });
//   ui.getConfig(); ui.setConfig(cfg); ui.destroy();
// Rules honoured: 44px touch targets, panel is a scrollable column that
// leaves BOTH bottom corners free (bottom margin reserved for touch
// controls/HUD), keyboard-focusable native inputs, Dark/Kael and Spirit are
// never offered as selectable choices, Sleeve side is shown locked-left.
import {
  BODY_VARIANTS, OPERATIVE_DOMAINS, DOMAINS, HAIR_STYLES, FACE_PRESETS,
  WEAPONS, SHIELDS, BACKPACKS, HATS, PRESETS, SELECTABLE_PRESET_IDS,
  getPreset, normalizeConfig, randomize, validateConfig, saveSlot, loadSlot,
} from "./character-kit.mjs";

const CSS = `
.sleeves-customizer{font:14px/1.45 system-ui,sans-serif;color:#eef1f8;background:rgba(16,20,32,.92);
 border:1px solid #39445c;border-radius:14px;padding:14px;width:min(320px,92vw);
 max-height:calc(100dvh - 128px);overflow:auto;box-sizing:border-box}
.sleeves-customizer h2{font-size:16px;margin:0 0 8px}
.sleeves-customizer label{display:flex;align-items:center;justify-content:space-between;gap:10px;
 min-height:44px;padding:2px 0}
.sleeves-customizer select,.sleeves-customizer input[type=text]{min-height:44px;min-width:132px;
 background:#1d2436;color:#eef1f8;border:1px solid #39445c;border-radius:8px;padding:6px 8px}
.sleeves-customizer input[type=color]{width:56px;height:44px;border:1px solid #39445c;
 border-radius:8px;background:#1d2436;padding:2px}
.sleeves-customizer input[type=checkbox]{width:24px;height:24px}
.sleeves-customizer button{min-height:44px;padding:8px 14px;border-radius:10px;border:1px solid #4a5a7d;
 background:#274b8f;color:#fff;cursor:pointer}
.sleeves-customizer .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.sleeves-customizer .note{color:#aab6cc;font-size:12px}
.sleeves-customizer :focus-visible{outline:3px solid #b9a7ff;outline-offset:2px}`;

export function createCharacterCustomizer(container, options = {}) {
  let config = normalizeConfig(options.config || getPreset("operative-wind"));
  const onChange = options.onChange || (() => {});
  if (!document.querySelector("style[data-sleeves-customizer]")) {
    const style = document.createElement("style");
    style.dataset.sleevesCustomizer = "1";
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const el = document.createElement("section");
  el.className = "sleeves-customizer";
  el.setAttribute("aria-label", "Character customizer");
  container.appendChild(el);

  const select = (label, values, get, set, labelOf = (v) => v) => {
    const wrap = document.createElement("label");
    wrap.textContent = label;
    const input = document.createElement("select");
    for (const v of values) {
      const o = document.createElement("option");
      o.value = v; o.textContent = labelOf(v);
      input.appendChild(o);
    }
    input.value = get();
    input.addEventListener("change", () => { set(input.value); emit(); });
    wrap.appendChild(input);
    el.appendChild(wrap);
    return input;
  };
  const colour = (label, get, set) => {
    const wrap = document.createElement("label");
    wrap.textContent = label;
    const input = document.createElement("input");
    input.type = "color"; input.value = get();
    input.addEventListener("input", () => { set(input.value); emit(); });
    wrap.appendChild(input);
    el.appendChild(wrap);
    return input;
  };
  const toggle = (label, get, set) => {
    const wrap = document.createElement("label");
    wrap.textContent = label;
    const input = document.createElement("input");
    input.type = "checkbox"; input.checked = !!get();
    input.addEventListener("change", () => { set(input.checked); emit(); });
    wrap.appendChild(input);
    el.appendChild(wrap);
    return input;
  };

  const title = document.createElement("h2");
  title.textContent = "Operative";
  el.appendChild(title);

  select("Preset", SELECTABLE_PRESET_IDS, () => config.id,
    (v) => { config = getPreset(v); render(); },
    (v) => PRESETS[v].name);
  select("Body", Object.keys(BODY_VARIANTS), () => config.body,
    (v) => { config.body = v; }, (v) => BODY_VARIANTS[v].label);
  select("Domain", OPERATIVE_DOMAINS, () => config.domain, (v) => {
    config.domain = v;
    config.sleeve.colour = DOMAINS[v].colour;
    config.sleeve.moduleElement = v;
    render();
  }, (v) => DOMAINS[v].label);
  colour("Skin", () => config.colours.skin, (v) => { config.colours.skin = v; });
  colour("Hair colour", () => config.colours.hair, (v) => { config.colours.hair = v; });
  select("Hair style", HAIR_STYLES, () => config.hairStyle, (v) => { config.hairStyle = v; });
  colour("Top", () => config.clothing.top, (v) => { config.clothing.top = v; });
  colour("Bottom", () => config.clothing.bottom, (v) => { config.clothing.bottom = v; });
  colour("Boots", () => config.clothing.boots, (v) => { config.clothing.boots = v; });
  colour("Sleeve (left arm)", () => config.sleeve.colour, (v) => { config.sleeve.colour = v; });
  toggle("Hood", () => config.clothing.showHood, (v) => { config.clothing.showHood = v; });
  toggle("Cape", () => config.clothing.showCape, (v) => { config.clothing.showCape = v; });
  toggle("Gloves", () => config.clothing.showGloves, (v) => { config.clothing.showGloves = v; });
  select("Weapon", WEAPONS, () => config.accessories.weapon, (v) => { config.accessories.weapon = v; });
  select("Shield", SHIELDS, () => config.accessories.shield, (v) => { config.accessories.shield = v; });
  select("Backpack", BACKPACKS, () => config.accessories.backpack, (v) => { config.accessories.backpack = v; });
  select("Hat", HATS, () => config.accessories.hat, (v) => { config.accessories.hat = v; });
  select("Face", FACE_PRESETS, () => config.facePreset, (v) => { config.facePreset = v; });

  const note = document.createElement("p");
  note.className = "note";
  note.textContent = "Sleeve: left arm (locked). Spirit/Dark are story-only, not customizer choices.";
  el.appendChild(note);

  const row = document.createElement("div");
  row.className = "row";
  const mkButton = (text, fn) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = text;
    b.addEventListener("click", fn);
    row.appendChild(b);
  };
  mkButton("Randomize", () => {
    config = randomize(Date.now() + ":" + Math.random(), { selectable: true, name: config.name });
    render(); emit();
  });
  mkButton("Save slot 1", () => { saveSlot("1", config); });
  mkButton("Load slot 1", () => { const c = loadSlot("1"); if (c) { config = c; render(); emit(); } });
  el.appendChild(row);

  function render() { // rebuild so preset/domain changes refresh every control
    const fresh = createCharacterCustomizer(container, { config, onChange });
    el.replaceWith(fresh.element);
    api.element = fresh.element;
    api.getConfig = fresh.getConfig;
    api.setConfig = fresh.setConfig;
    api.destroy = fresh.destroy;
  }
  function emit() {
    config = normalizeConfig(config);
    const v = validateConfig(config);
    if (v.ok) onChange(JSON.parse(JSON.stringify(config)));
    else console.warn("[sleeves-customizer] invalid config", v.errors);
  }
  const api = {
    element: el,
    getConfig: () => JSON.parse(JSON.stringify(config)),
    setConfig: (cfg) => { config = normalizeConfig(cfg); render(); emit(); },
    destroy: () => el.remove(),
  };
  return api;
}
