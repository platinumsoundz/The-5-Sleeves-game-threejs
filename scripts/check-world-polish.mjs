#!/usr/bin/env node
// Shared world polish layer checks (mirrors 3d test/world-polish):
// shore/beach, capped hills, lit windows/torches, safe-zone rings,
// shop hours, priority markers, distance culling. Bundles with
// esbuild and runs in Node (no WebGL).
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = `
export * from './src/game/blueprintWorld.ts';
export * from './src/game/terrainWaterLava.ts';
`;
const dir = mkdtempSync(join(tmpdir(), 'sleeves-polish-'));
writeFileSync(join(dir, 'entry.ts'), entry.replaceAll('./src/', `${process.cwd()}/src/`));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const mod = await import(pathToFileURL(outfile).href);

let passed = 0;
const check = (cond, msg) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  passed++;
  console.log(`ok ${passed} - ${msg}`);
};

const world = mod.buildBlueprintWorld({ groundHeightAt: mod.terrainHeightAt });
check(mod.validateBlueprintWorld(world).length === 0, 'blueprint world valid incl. polish invariants');
const names = [];
world.group.traverse((o) => names.push(o.name));
check(names.includes('shore-beach') && names.includes('shore-foam'), 'beach + shore foam at ocean rim');
check(names.some((n) => n.endsWith('-snowcap')), 'capped distant hills');
check(names.filter((n) => n.startsWith('safe-zone-ring')).length === 6, 'safe-zone rings centre + 5 settlements');
check(world.counts.litWindows > 50, `lit windows ${world.counts.litWindows}`);
check(world.counts.entranceTorches === 10, 'twin torches x 5 dungeon entrances');
check(world.counts.cullables > 50, `cullables ${world.counts.cullables}`);
for (const shop of world.shops) {
  check(mod.shopOpenAt(12, shop) && !mod.shopOpenAt(3, shop), `${shop.id} hours 7-21`);
}
check(!mod.shopOpenAt(Number.NaN), 'forged hour sanitises shut');
const markers = mod.blueprintWorldMarkers(world, { player: { x: 0, z: 0 } });
check(markers.length === 81, `markers ${markers.length} (5+5+5 stalls+50 enterable+6+5+5)`);
check(markers.filter((m) => m.kind === 'inn').length === 5
  && markers.some((m) => m.id === 'dark-inn' && m.domain === null),
  'inn markers for all 5 settlement inns, Dark domain null');
for (const kind of ['settlement', 'tower', 'shop', 'inn', 'forge', 'safe-zone', 'enemy-camp', 'dungeon']) {
  check(markers.some((m) => m.kind === kind), `marker kind ${kind}`);
  check(markers.find((m) => m.kind === kind).glyph
    === mod.BLUEPRINT_MARKER_LEGEND[kind].glyph, `legend glyph ${kind}`);
}
check(markers.every((m) => m.domain !== 'dark' && m.domain !== 'cipher'), 'Dark never a domain on markers');
check(markers[0].distance <= markers[markers.length - 1].distance, 'markers nearest first');
const capped = mod.blueprintWorldMarkers(world, { player: { x: 0, z: 0 }, maxMarkers: 4 });
check(capped.some((m) => m.kind === 'tower'), 'priority-1 landmarks survive cap');
const shopsOnly = mod.blueprintWorldMarkers(world, { kinds: ['shop'] });
check(shopsOnly.length === 10, 'kind filter (5 keeper stalls + enterable Shops in all five rings)');
// Culling: far detail hides at performance quality, landmarks stay.
const visibleCount = () => {
  let n = 0;
  world.group.traverse((o) => { if (o.visible === false) n++; });
  return n;
};
world.update(1, { player: { x: 0, z: 0 }, quality: 'performance', darkness: 1, weather: 'storm', disasterKind: 'hurricane' });
const hiddenNear = visibleCount();
check(hiddenNear > 10, `far detail culled (${hiddenNear} hidden)`);
world.update(2, { player: { x: 0, z: -121 }, quality: 'high', darkness: 0, reducedMotion: true });
check(visibleCount() !== hiddenNear, 'culling follows player');
world.update(3, { player: { x: Number.NaN, z: 0 }, darkness: 'x' });
check(true, 'forged env never throws');
check(mod.WORLD_POLISH.cullDistance.scatter < mod.WORLD_POLISH.cullDistance.detail, 'cull tiers ordered');
console.log(`\n${passed}/${passed} world-polish checks passed`);
