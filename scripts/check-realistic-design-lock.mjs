// Realistic MakeHuman design lock (platinum, 2026-12-17).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kit = readFileSync(join(root, 'src/game/characterKit/character-kit.ts'), 'utf8');
const lock = JSON.parse(readFileSync(join(root, 'src/game/characterKit/realistic-design-lock.json'), 'utf8'));
const presets = JSON.parse(readFileSync(join(root, 'src/game/characterKit/presets.json'), 'utf8')).presets;
let n = 0; const check = (ok, label) => { n++; if (!ok) { console.error('FAIL ' + label); process.exit(1); } console.log('ok ' + label); };
check(lock.status === 'locked' && lock.base.assetsLicence === 'CC0-1.0', 'lock status + CC0');
check(kit.includes('REALISTIC_DESIGN_LOCK'), 'kit exports lock');
check(presets.korb.domain === 'wind' && presets.korb.sleeve.moduleElement === 'wind', 'Korb Wind');
check(presets.ella.domain === 'water' && presets.ella.sleeve.moduleElement === 'water', 'Ella Water');
check(presets.ajaye.hairStyle === 'curly' && presets.ajaye.sleeve.side === 'left', 'Ajaye curly, left Sleeve');
check(lock.cast.ajaye.heightM === 1.61 && lock.cast.korb.heightM === 1.79 && lock.cast.ella.heightM === 1.59, 'cast heights');
console.log(`realistic-design-lock ${n}/${n}`);
