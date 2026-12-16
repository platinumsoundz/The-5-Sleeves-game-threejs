import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_PROFILES, BARK_TYPES, createVoiceBarks, normalizeVoiceSettings, VOICE_BARK_STORAGE_KEY } from '../public/voice-barks.js';

test('at least two profiles per masculine/feminine/neutral, distinct pitch/formant/rate', () => {
  for (const g of ['masculine','feminine','neutral']) assert.ok(VOICE_PROFILES.filter(p=>p.group===g).length>=2,g);
  assert.equal(new Set(VOICE_PROFILES.map(p=>p.pitch)).size, VOICE_PROFILES.length);
  for (const p of VOICE_PROFILES) { assert.ok(p.formant>0 && p.rate>0); }
});
test('all required bark types with bracket subtitles', () => {
  for (const t of ['hurt','curious','effort','surprise','greeting','acknowledge','warning','victory','defeat']) {
    assert.ok(BARK_TYPES[t],t); assert.match(BARK_TYPES[t].subtitle,/^\[.+\]$/); assert.ok(BARK_TYPES[t].cooldownMs>=2000);
  }
  assert.equal(BARK_TYPES.hurt.subtitle,'[hurt grunt]');
  assert.equal(BARK_TYPES.curious.subtitle,'[curious hum]');
});
test('cooldowns: per-bark and global, priority bypasses global only', () => {
  let t=0; const heard=[]; const subs=[];
  const vb=createVoiceBarks({now:()=>t,synth:a=>{heard.push(a.type);return true;},onSubtitle:s=>subs.push(s)});
  assert.equal(vb.bark('hurt').played,true);
  t=100; assert.equal(vb.bark('hurt').reason,'per-bark-cooldown');
  assert.equal(vb.bark('curious').reason,'global-cooldown');
  assert.equal(vb.bark('victory').played,true); // priority 3
  t=100+1100; assert.equal(vb.bark('curious').played,true);
  assert.deepEqual(heard,['hurt','victory','curious']);
  assert.ok(subs.includes('[hurt grunt]'));
});
test('combat lengthens per-bark cooldown (no spam)', () => {
  let t=0; const vb=createVoiceBarks({now:()=>t,synth:()=>true});
  vb.bark('hurt',{combat:true}); t=BARK_TYPES.hurt.cooldownMs+1;
  assert.equal(vb.bark('hurt',{combat:true}).reason,'per-bark-cooldown');
});
test('mute/volume/subtitles/profile persist to storage', () => {
  const store=new Map(); const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  const vb=createVoiceBarks({storage,synth:()=>true});
  vb.updateSettings({profileId:'fem-bright',volume:0.4,muted:true,subtitles:false});
  const saved=JSON.parse(store.get(VOICE_BARK_STORAGE_KEY));
  assert.deepEqual(saved,{profileId:'fem-bright',volume:0.4,muted:true,subtitles:false,enabled:true});
  const vb2=createVoiceBarks({storage,synth:()=>true});
  assert.equal(vb2.getSettings().profileId,'fem-bright');
  assert.equal(vb2.bark('greeting').reason,'muted');
});
test('normalize rejects bad profile/volume; preview uses chosen profile', () => {
  assert.equal(normalizeVoiceSettings({profileId:'nope',volume:9}).profileId,'neutral-soft');
  assert.equal(normalizeVoiceSettings({volume:9}).volume,1);
  let seen=null; const vb=createVoiceBarks({synth:a=>{seen=a.profile.id;return true;}});
  vb.preview('masc-deep'); assert.equal(seen,'masc-deep');
  assert.equal(vb.getSettings().profileId,'neutral-soft'); // preview does not persist selection
});
test('unknown bark is rejected, not thrown', () => {
  const vb=createVoiceBarks({synth:()=>true});
  assert.equal(vb.bark('full-dialogue-line').played,false);
});
test('named women roster + Cipher separate, none selectable as player voice', async () => {
  const mod = await import('../public/voice-barks.js');
  const r = mod.NPC_VOICE_ROSTER;
  assert.deepEqual(['ella','alexis','mother','christina'].map(k=>r[k].name), ['Ella','Alexis','Mother','Christina']);
  for (const k of ['ella','alexis','mother','christina']) assert.equal(r[k].kind,'named-woman');
  assert.equal(r.cipher.kind,'spirit-ai');
  assert.match(r.alexis.status,/pending approval/); assert.match(r.christina.status,/pending approval/);
  assert.ok(!mod.VOICE_PROFILES.some(p=>/ella|alexis|mother|christina|cipher/i.test(p.id+p.label)));
  const subs=[]; let seen=null;
  const vb=mod.createVoiceBarks({synth:a=>{seen=a.profile;return true;},onSubtitle:s=>subs.push(s)});
  const res=vb.bark('greeting',{speaker:'ella'});
  assert.equal(res.subtitle,'Ella: [friendly greeting hum]'); assert.equal(seen.pitch,r.ella.pitch);
});
