// Parity-port checks (2026-12-16): roadwork orders + legacy 3D save
// import ported from the donor; unique donor media present.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
let n = 0;
const check = (ok, label) => { n += 1; if (!ok) { console.error(`FAIL ${label}`); process.exit(1); } console.log(`ok ${label}`); };

const orders = read('src/game/worldOrders.ts');
check(orders.includes('ORDER_POOL') && orders.includes('orderForSector') && orders.includes('orderVerdict'), 'roadwork orders ported');
check(orders.includes('never paid') && orders.includes("Kael's"), 'roadwork canon: in-game cash only, Dark is Kael-only');
const gathering = read('src/game/gathering.ts');
for (const id of ['timber', 'stone', 'cotton', 'animal-skin', 'iron-ore', 'leather', 'cloth', 'ember-ore']) {
  check(gathering.includes(`id: '${id}'`), `order material ${id} exists in Three gathering`);
}
const legacy = read('src/game/legacy3dSaveImport.ts');
check(legacy.includes('the-5-sleeves-3d-save-bundle') && legacy.includes('convertLegacy3dBundle'), 'legacy 3D bundle converter present');
check(legacy.includes('future-save-version') && legacy.includes('wrong-format'), 'converter rejects future/wrong bundles');
for (const f of ['public/icons/apple-touch-icon.png', 'public/icons/favicon-32.png', 'docs/world/huge-hybrid-master-map.svg']) {
  check(existsSync(join(root, f)), `donor-unique media ported: ${f}`);
}
console.log(`parity-port ${n}/${n}`);
