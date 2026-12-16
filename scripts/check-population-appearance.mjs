// Static check (no TS execution): population/appearance canon pins.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/game/populationAppearance.ts', import.meta.url), 'utf8');
const profiles = readFileSync(new URL('../src/game/characterProfiles.ts', import.meta.url), 'utf8');
let fail = 0;
const check = (label, ok) => { console.log(`${ok ? 'ok' : 'FAIL'} ${label}`); if (!ok) fail += 1; };
check('named women ella/alexis/mother/christina + cipher', ['"ella"', '"alexis"', '"mother"', '"christina"', '"cipher"'].every((k) => src.includes(k)));
check('ella/alexis/christina appearance null (pending)', (src.match(/"appearance": null/g) || []).length >= 3);
check('ajaye blue sleeve until cipher + freckles', src.includes('"colourBeforeCipher": "blue"') && src.includes('freckles'));
check('cipher white/purple blue holo green hacker', src.includes('#f5f2ff') && src.includes('#35b6ff') && src.includes('#39ff6a'));
check('feminine custom options', src.includes('"feminine-athletic"') && src.includes('"she/her"') && src.includes('"feminine-1"'));
check('roster 5 feminine entries', (src.match(/"presentation": "feminine"/g) || []).length >= 10);
check('profiles: no green beta sleeve, ella pending', !profiles.includes('green beta') && profiles.includes('DESIGN OPTIONS PENDING'));
console.log(`population-appearance fail=${fail}`);
process.exit(fail ? 1 : 0);
