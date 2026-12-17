import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.error('FAIL', m); } };
const manifest = JSON.parse(readFileSync('public/characters/realistic/manifest.json', 'utf8'));
ok(manifest.characters.length === 20, '20 characters (8 cast + 4 operatives + 8 civilians)');
const cast = manifest.characters.filter((c) => !c.id.startsWith('npc-')).map((c) => c.id);
ok(JSON.stringify(cast) === JSON.stringify(['ajaye','korb','ella','oscar','reegan','sensei','lex','kael']), 'full cast present');
const ts = readFileSync('src/game/realisticCharacters.ts', 'utf8');
for (const c of manifest.characters) {
  const p = `public/characters/realistic/${c.id}.glb.b64`;
  ok(existsSync(p), `${c.id} b64 exists`);
  if (!existsSync(p)) continue;
  const data = Buffer.from(readFileSync(p, 'utf8').trim(), 'base64');
  ok(data.subarray(0, 4).toString() === 'glTF', `${c.id} GLB magic`);
  ok(createHash('sha256').update(data).digest('hex') === c.sha256, `${c.id} sha256 matches manifest`);
  ok(data.length < 900_000, `${c.id} under 900KB (${data.length})`);
  ok(ts.includes(`id: '${c.id}'`), `${c.id} in registry`);
  ok(c.licence.includes('CC0'), `${c.id} CC0`);
}
ok(ts.includes('lowerarm_l'), 'left forearm Sleeve documented');
ok(ts.includes('RealisticAnimator'), 'procedural animator present');
console.log(`check-realistic-cast: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
