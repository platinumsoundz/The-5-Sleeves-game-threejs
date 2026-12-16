#!/usr/bin/env node
// Element-module store/swap parity (platinum decisions 2026-12-16):
// exact 2D/Playfield tokens + descriptor, fail-closed swap resolver,
// engine wiring pins (setDomain persists quietly, forged save/deploy
// domains never restore), DOMAINS colours, 44px HUD module buttons.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-modules-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/morality.ts';`,
  `export * as canon from '${root}/src/game/canon.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// Exact decision tokens (2D server/morality.js parity)
const T = m.ELEMENT_MODULE_TOKENS;
check(T.wind.colour === '#22c55e' && T.wind.colourName === 'green', 'Wind green token');
check(T.water.colour === '#2563eb' && T.water.colourName === 'blue', 'Water blue token');
check(T.earth.colour === '#b45309' && T.earth.colourName === 'amber/brown', 'Earth amber/brown token');
check(T.fire.colour === '#dc2626' && T.fire.colourName === 'red', 'Fire red token');
check(T.dark.colour === '#0a0a0a' && T.dark.accent === '#dc2626'
  && T.dark.holder === 'kael' && T.dark.selectable === false, 'Dark black/red Kael-only');
check(T.cipher.colour === '#f8f7ff' && T.cipher.accent === '#8b5cf6'
  && T.cipher.holograph === '#38bdf8' && T.cipher.hackerText === '#22ff88'
  && T.cipher.holder === 'ajaye' && T.cipher.selectable === false,
'Cipher white/purple + blue holographs + green hacker text, Ajaye-only');
check(T.ajayeSleevePreCipher.colour === '#2563eb', 'Ajaye Sleeve blue pre-Cipher');

// Descriptor parity
for (const el of ['wind', 'water', 'earth', 'fire']) {
  const d = m.elementModuleDescriptor(el);
  check(d.element === el && d.storedInModule && d.swappable && d.cipherPieceInSleeve
    && d.label.startsWith(`◆ ${el[0].toUpperCase() + el.slice(1)} module (`)
    && d.label.includes('piece of Cipher') && d.darkHolder === 'kael'
    && d.cipherHolder === 'ajaye' && d.creditsMoved === 0 && !d.paidBalance && d.willTrade,
  `${el} descriptor: module + Cipher piece + holders + no credits`);
}
for (const bad of ['dark', 'cipher', 'violet', '', null, 42, {}]) {
  const d = m.elementModuleDescriptor(bad);
  check(d.element === null && d.colour === null
    && d.selectable.join() === 'wind,water,earth,fire',
  `forged descriptor ${JSON.stringify(bad)} -> no element`);
}

// Swap resolver: real swap, idempotent replay, fail-closed forged
let r = m.resolveElementModuleSwap('wind', 'fire');
check(r.ok && r.changed && r.element === 'fire' && r.notice.includes('◆ Element module swapped: Fire (red)')
  && r.notice.includes('piece of Cipher') && r.creditsMoved === 0 && !r.paidBalance
  && r.willTrade && !r.grantsPower, 'wind->fire swap notice, no credits/power, willTrade');
r = m.resolveElementModuleSwap('fire', 'fire');
check(r.ok && !r.changed && r.reason === 'already-held' && r.notice === null,
  're-select held module idempotent no-op');
for (const [req, reason] of [['dark', 'dark-kael-only'], ['cipher', 'cipher-ajaye-only'],
  ['DARK', 'dark-kael-only'], ['violet', 'unknown-element'], [null, 'unknown-element'],
  [{ element: 'fire' }, 'unknown-element']]) {
  r = m.resolveElementModuleSwap('water', req);
  check(!r.ok && !r.changed && r.element === 'water' && r.reason === reason
    && r.creditsMoved === 0 && r.willTrade,
  `forged swap ${JSON.stringify(req)} refused, held module stands`);
}
r = m.resolveElementModuleSwap('cipher', 'earth');
check(r.ok && r.changed && r.element === 'earth', 'legacy cipher-held state swaps to a real module');
r = m.resolveElementModuleSwap(null, 'cipher');
check(!r.ok && r.element === null, 'no held module + cipher request stays empty (caller defaults Wind)');

// DOMAINS colours aligned to decision tokens; DOMAIN_LIST four only
const D = m.canon.DOMAINS;
check(D.wind.color === T.wind.colour && D.water.color === T.water.colour
  && D.earth.color === T.earth.colour && D.fire.color === T.fire.colour,
'DOMAINS colours = decision tokens');
check(m.canon.DOMAIN_LIST.map((d) => d.id).join() === 'wind,water,earth,fire',
  'DOMAIN_LIST four selectable only');

// Engine wiring pins
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes('resolveElementModuleSwap(this.stats.activeDomain, domain)'),
  'setDomain resolves through fail-closed swap');
check(engine.includes("this.saveStoryProgress({ announce: false })"),
  'real swap persists immediately (quiet checkpoint)');
check(engine.includes('resolveElementModuleSwap(null, save.activeDomain)'),
  'forged cipher/dark save domain never restores');
check(!engine.includes('DOMAINS[save.activeDomain])'),
  'old DOMAINS-membership restore (cipher hole) gone');
check(engine.includes('resolveElementModuleSwap(null, config.sleeveDomain)'),
  'deploy/NG+ forged sleeveDomain fail-closed');
check(engine.includes("code === 'Digit1'") && engine.includes("this.setDomain('fire')"),
  'keys 1-4 live swap callers');

// HUD entry: 44px ◆ module buttons with colour name + Cipher piece
const hud = src('src/components/StoryHUD.tsx');
check(hud.includes('Swap element module (Wind green, Water blue, Earth amber/brown or Fire red)'),
  'HUD group label names module swap + colours + holders');
check(hud.includes('◆ Swap to ${d.name} module') && hud.includes('piece of Cipher'),
  'HUD button aria-label ◆ module + Cipher piece');
check(/◆ Swap to[\s\S]{0,600}min-h-11/.test(hud), 'HUD module buttons 44px (min-h-11)');

console.log(`\n${n}/${n} element-module checks passed`);
