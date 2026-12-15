#!/usr/bin/env node
// Route planner checks: spoke legs/ETA/canon/pin + map/minimap/HUD wiring.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-route-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${root}/src/game/routePlanner.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

check(m.ROUTE_DESTINATIONS.length === 12, '12 destinations (centre, yard, 5 settlements, 5 towers)');
check(m.ROUTE_DESTINATIONS.every((d) => d.region !== 'dark' || d.domain === null), 'Dark destinations domain null');
check(!m.ROUTE_DESTINATIONS.some((d) => /cipher/i.test(d.id)), 'Cipher has no waypoint/destination');
const same = m.planSpokeRoute({ x: 0, z: -1000 }, 'tower-wind');
check(same.legs.length === 1 && same.totalDistance === 2700, 'same-spoke direct leg 2700m to Wind Tower r3700');
check(same.legs[0].cardinal === 'N' && same.legs[0].bearingDeg === 0, 'Wind spoke heads north 0deg');
check(same.etaSec.walk > same.etaSec.sprintCycle && same.etaSec.sprintCycle > same.etaSec.mountGallop, 'ETA walk > sprint-cycle > mount');
check(same.notes.some((x) => /Cipher appears only after the first tower/.test(x)), 'tower plan carries Cipher gate note');
const cross = m.planSpokeRoute({ x: 0, z: -2300 }, 'settlement-dark');
check(cross.viaCentre && cross.legs.length === 2 && cross.totalDistance === 4601, 'cross-spoke via Centre, 2300+2301m (rounded atlas coords)');
check(cross.notes.some((x) => /Dark is the Darkness-spirit identity, not a domain/.test(x)), 'Dark plan canon note');
check(m.planSpokeRoute({ x: 0, z: 0 }, 'training-yard').arrived, 'at destination = arrived');
check(m.planSpokeRoute({ x: 0, z: 0 }, 'cipher') === null, 'unknown/Cipher destination refused');
check(m.planSpokeRoute({ x: NaN, z: 0 }, 'tower-wind') === null, 'non-finite position refused');
check(m.formatEta(45) === '45s' && m.formatEta(125) === '2m 5s' && m.formatEta(0) === 'here', 'ETA formatting');
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
check(m.saveRoutePin('settlement-dark', storage)?.domain === null && m.loadRoutePin(storage)?.id === 'settlement-dark', 'pin persists (Dark, domain null)');
check(m.saveRoutePin('bogus', storage) === null && m.loadRoutePin(storage) === null, 'bogus pin clears, never stored');
check(src('src/components/WorldMapModal.tsx').includes('planSpokeRoute') && src('src/components/WorldMapModal.tsx').includes('Spoke route planner'), 'WorldMapModal wires planner UI');
check(src('src/components/Minimap.tsx').includes('loadRoutePin') && src('src/components/Minimap.tsx').includes('ROUTE_PIN_EVENT'), 'Minimap shows pinned waypoint guidance');
check(src('src/components/LoadingScreen.tsx').includes('runBootPreflight(collectBootSnapshot())'), 'LoadingScreen surfaces boot preflight');
for (const f of ['src/components/StoryHUD.tsx', 'src/components/FightingHUD.tsx']) {
  const t = src(f);
  check(!t.includes('bg-zinc-950'), `${f}: no zinc panels (universal glass)`);
  check(!/min-h-(7|8|10)\b/.test(t), `${f}: no sub-44px min-height buttons`);
  check(t.includes('sleeves-hud-panel'), `${f}: uses sleeves-hud-panel`);
}
console.log(`PASS check-route-planner (${n} checks)`);
