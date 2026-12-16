// Slice C check: Nintendo controller glyph family + 44px touch floor
// completion (checkbox/radio label hit area, button min-width).
// Static source checks, matching the other scripts/check-*.mjs.
import { readFileSync } from 'node:fs';

const glyphs = readFileSync(new URL('../src/game/controllerGlyphs.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
let n = 0;
const ok = (label, cond) => { n += 1; if (!cond) { console.error(`FAIL ${label}`); process.exitCode = 1; } else console.log(`ok ${n} - ${label}`); };

ok('nintendo in ControllerFamily union', glyphs.includes("'xbox' | 'playstation' | 'nintendo' | 'generic'"));
ok('nintendo family label', glyphs.includes("nintendo: 'Nintendo controller'"));
ok('detection requires explicit nintendo/switch/joy-con/057e',
  glyphs.includes('/nintendo|switch|joy-?con|vendor:\\s*057e/'));
const nin = glyphs.slice(glyphs.indexOf('NINTENDO_BUTTONS'));
ok('positional glyphs: button0=B, button1=A',
  nin.indexOf("{ glyph: 'B', name: 'B button' }") < nin.indexOf("{ glyph: 'A', name: 'A button' }"));
ok('nintendo table wired into FAMILY_BUTTONS', glyphs.includes('nintendo: NINTENDO_BUTTONS'));
ok('18 nintendo buttons (0-17)', (glyphs.match(/name: '(?:B|A|Y|X|L|R|ZL|ZR|Minus|Plus|Left stick click|Right stick click|D-pad \w+|HOME|Capture)[^']*'/g) || []).length >= 18);
ok('checkbox/radio label is 44px hit area',
  css.includes('label:has(>input[type="checkbox"]),label:has(>input[type="radio"]){min-height:44px'));
ok('button min-width 44px floor', css.includes('button,[role="button"]{min-width:44px}'));
ok('button min-height 44px floor kept',
  css.includes('button,select,input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),[role="button"]{min-height:44px}'));

console.log(process.exitCode ? 'FAIL check-nintendo-glyphs-touch' : `PASS check-nintendo-glyphs-touch (${n} checks)`);
