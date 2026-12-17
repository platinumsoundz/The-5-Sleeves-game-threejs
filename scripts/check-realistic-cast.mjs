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

// Head-height / shared-rig regression guard (2026-12-17): phenotype
// morphs must be baked (body top aligns with eyes/hair, not the
// default 1.67m head) and the shared rig must be fitted inside the
// mesh (head bone near crown, foot bone near ground, Sleeve bands
// on the forearm, not at the feet).
function glbJson(data) {
  const len = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + len).toString('utf8'));
}
function nodeWorldY(g) {
  const parent = new Map();
  g.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)));
  const world = new Map();
  const mat = (n) => {
    if (n.matrix) { const m = n.matrix; return [m[0],m[4],m[8],m[12], m[1],m[5],m[9],m[13], m[2],m[6],m[10],m[14]]; }
    const [x,y,z,w] = n.rotation ?? [0,0,0,1]; const s = n.scale ?? [1,1,1]; const t = n.translation ?? [0,0,0];
    const R = [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w), 2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w), 2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
    return [R[0]*s[0],R[1]*s[1],R[2]*s[2],t[0], R[3]*s[0],R[4]*s[1],R[5]*s[2],t[1], R[6]*s[0],R[7]*s[1],R[8]*s[2],t[2]];
  };
  const mul = (a,b) => { const o=new Array(12).fill(0);
    for(let r=0;r<3;r++){ for(let c=0;c<3;c++) o[r*4+c]=a[r*4]*b[c]+a[r*4+1]*b[4+c]+a[r*4+2]*b[8+c]; o[r*4+3]=a[r*4]*b[3]+a[r*4+1]*b[7]+a[r*4+2]*b[11]+a[r*4+3]; } return o; };
  const W = (i) => { if(!world.has(i)) world.set(i, parent.has(i) ? mul(W(parent.get(i)), mat(g.nodes[i])) : mat(g.nodes[i])); return world.get(i); };
  const out = {};
  g.nodes.forEach((n,i)=>{ if(n.name) out[n.name]=W(i)[7]; });
  return out;
}
for (const c of manifest.characters) {
  const data = Buffer.from(readFileSync(`public/characters/realistic/${c.id}.glb.b64`, 'utf8').trim(), 'base64');
  const g = glbJson(data);
  const meshY = {};
  for (const n of g.nodes) if (n.mesh !== undefined) {
    let mn=1e9,mx=-1e9;
    for (const pr of g.meshes[n.mesh].primitives) { const a=g.accessors[pr.attributes.POSITION]; mn=Math.min(mn,a.min[1]); mx=Math.max(mx,a.max[1]); }
    meshY[n.name]=[mn,mx];
  }
  const body = Object.entries(meshY).find(([n])=>n.endsWith('.body'))?.[1];
  const eyes = Object.entries(meshY).find(([n])=>n.endsWith('.low-poly'))?.[1];
  ok(body && Math.abs(body[1]-c.heightM) < 0.06, `${c.id} body crown ${body?.[1].toFixed(2)} ~= heightM ${c.heightM} (morphs baked)`);
  ok(eyes && eyes[1] < body[1] && eyes[1] > body[1]-0.25, `${c.id} eyes sit in head`);
  const wy = nodeWorldY(g);
  ok(wy.head > c.heightM-0.35 && wy.head < c.heightM, `${c.id} head bone fitted (${wy.head?.toFixed(2)})`);
  ok(wy.foot_l > -0.05 && wy.foot_l < 0.2, `${c.id} foot bone at ground (${wy.foot_l?.toFixed(2)})`);
  ok(wy.lowerarm_l > c.heightM*0.5 && wy.lowerarm_l < c.heightM*0.75, `${c.id} forearm bone fitted (${wy.lowerarm_l?.toFixed(2)})`);
  const band = Object.entries(meshY).find(([n])=>/Sleeve band/.test(n))?.[1];
  if (c.sleeve) ok(band && band[0] > c.heightM*0.45, `${c.id} Sleeve band on forearm, not feet (${band?.[0].toFixed(2)})`);
  for (const b of ['upperarm_l','lowerarm_l','thigh_l','calf_l','foot_l','spine_02','head','pelvis'])
    ok(b in wy, `${c.id} shared rig bone ${b}`);
}
ok(ts.includes('Shared rig + shared animation'), 'shared rig/animation documented');
ok(ts.includes('slerp'), 'animator blends poses (fluid, no snaps)');

console.log(`check-realistic-cast: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
