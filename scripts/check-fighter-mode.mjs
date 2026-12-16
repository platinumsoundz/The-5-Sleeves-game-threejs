#!/usr/bin/env node
// 3D fighter mode slice checks: shared fighter rules (fighterMode.ts) —
// Dark Kael-only / Cipher Ajaye-only, Ajaye never kills (yield floor),
// rounds/timer outcome, morality spare deed, input glyph modality — plus
// wiring: menu entry, one-screen duel select, engine application.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-fighter-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/fighterMode.ts';`,
  `export * as canon from '${root}/src/game/canon.ts';`,
  `export * as morality from '${root}/src/game/morality.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// Canon roles: Dark Kael-only, Cipher Ajaye-only
check(m.FIGHTER_CANON_ROLES.kael.darkHolder === true && m.FIGHTER_CANON_ROLES.kael.selectable === false
  && m.FIGHTER_CANON_ROLES.kael.role === 'npc-boss', 'Kael holds Dark, NPC/boss only');
check(m.FIGHTER_CANON_ROLES.ajaye.cipherHolder === true && m.FIGHTER_CANON_ROLES.cipher.selectable === false,
  'Cipher reserved for Ajaye, never selectable');
check(m.PLAYER_SELECTABLE_FIGHTER_IDS.join() === 'ajaye,sensei,korb', 'player-selectable fighters exact');
check(m.resolvePlayerFighterId('kael') === 'ajaye' && m.resolvePlayerFighterId('dark') === 'ajaye'
  && m.resolvePlayerFighterId('cipher') === 'ajaye' && m.resolvePlayerFighterId('korb') === 'korb',
  'Kael/Dark/Cipher player picks migrate to Ajaye');
check(m.resolveDuelOpponentId('kael', 'ai') === 'kael' && m.resolveDuelOpponentId('dark', 'ai') === 'kael',
  'Kael/Dark fielded as CPU opponent');
check(m.resolveDuelOpponentId('kael', 'local-2p') === 'sensei'
  && m.resolveDuelOpponentId('cipher', 'local-2p') === 'sensei'
  && m.resolveDuelOpponentId('nonsense', 'ai') === 'sensei',
  'Kael/Cipher never human Player 2; unknown opponent falls back');
check(m.sanitizePlayerSleeveDomain('dark') === 'wind' && m.sanitizePlayerSleeveDomain('cipher') === 'wind'
  && m.sanitizePlayerSleeveDomain('fire') === 'fire', 'player sleeve: four elements only');

// Roster: Kael CPU boss present, selectable domains still four
const kael = m.canon.FIGHTER_ROSTER.find((f) => f.id === 'kael');
check(Boolean(kael) && kael.cpuOnly === true && kael.spiritAi === 'dark' && kael.domain === 'dark',
  'roster carries Kael as CPU-only Dark boss');
check(m.canon.DOMAIN_LIST.map((d) => d.id).join() === 'wind,water,earth,fire',
  'DOMAIN_LIST still Wind/Water/Earth/Fire only');
check(m.canon.FIGHTER_ROSTER.find((f) => f.id === 'cipher')?.cpuOnly === true, 'Cipher roster entry CPU-only');

// Duel rules: rounds, yield floor (Ajaye never kills), timer outcome
const rules = m.duelRulesFor('kael', 'ai');
check(rules.winsNeeded === 2 && rules.maxRounds === 3 && rules.hpFloor === 1 && rules.nonlethal === true
  && rules.timerSeconds === 60, 'duel rules first-to-2, yield floor 1, 60s clock');
const senseiRules = m.duelRulesFor('sensei', 'ai');
check(senseiRules.winsNeeded === 3 && senseiRules.maxRounds === 5 && senseiRules.hpFloor === 1,
  'Sensei first-to-3 clean touches, nonlethal');
check(m.duelRoundWinner(1, 40) === 'p2' && m.duelRoundWinner(55, 1) === 'p1'
  && m.duelRoundWinner(30, 30) === 'draw', 'round winner by health at yield/timer, tie draws');
check(m.duelMatchOutcome({ p1Wins: 2, p2Wins: 0, round: 2, rules }).winner === 'p1', 'match ends at winsNeeded');
check(m.duelMatchOutcome({ p1Wins: 1, p2Wins: 0, round: 2, rules }).over === false, 'match continues mid-duel');
check(m.duelMatchOutcome({ p1Wins: 1, p2Wins: 1, round: 3, rules }).winner === 'draw',
  'drawn rounds cannot loop past the round cap');
check(m.duelMatchOutcome({ p1Wins: 1, p2Wins: 0, round: 3, rules }).winner === 'p1',
  'round cap decides by round wins');

// Morality: spare deed once per opponent, duel modes only
const outcome = m.duelMoralityOutcome({ winner: 'p1', vsMode: 'ai', opponentId: 'kael' });
check(outcome?.actionId === 'spare-defeated' && outcome.delta === 8
  && outcome.instanceId === 'fighter-duel-spare:kael', 'CPU duel win records spare-defeated +8 once per opponent');
check(m.morality.MORALITY_ACTIONS.find((a) => a.id === 'spare-defeated')?.delta === outcome.delta,
  'delta mirrors morality.ts catalogue');
check(m.duelMoralityOutcome({ winner: 'p2', vsMode: 'ai', opponentId: 'kael' }) === null
  && m.duelMoralityOutcome({ winner: 'p1', vsMode: 'training', opponentId: 'kael' }) === null
  && m.duelMoralityOutcome({ winner: 'p1', vsMode: 'local-2p', opponentId: 'orc' }) === null
  && m.duelMoralityOutcome({ winner: 'p1', vsMode: 'raid', opponentId: 'orc' }) === null
  && m.duelMoralityOutcome({ winner: 'p1', vsMode: 'ai', opponentId: 'sensei' }) === null,
  'no spare deed for losses, training, 2P, raid, or Sensei (own deed)');
let state = m.morality.emptyMoralityState();
let deed = m.morality.applyMoralityAction(state, outcome.actionId, { instanceId: outcome.instanceId });
check(deed.ok && deed.state.score === 8, 'spare deed applies +8 through morality.ts');
deed = m.morality.applyMoralityAction(deed.state, outcome.actionId, { instanceId: outcome.instanceId });
check(!deed.ok && deed.state.score === 8, 'rematch cannot farm the spare deed');
check(m.duelResultNote({ winner: 'p1', opponentName: 'Kael', moralityRecorded: true, moralityEligible: true })
  .includes('Morality +8'), 'result note names the morality outcome');
check(m.duelResultNote({ winner: 'draw', opponentName: 'Kael', moralityRecorded: false, moralityEligible: false })
  .includes('nobody dies'), 'draw note keeps the nonlethal yield framing');

// Input glyph modality
const kb = m.fighterInputPrompts('keyboard');
check(kb.find((p) => p.action === 'lp')?.glyph === 'J' && kb.find((p) => p.action === 'super')?.glyph === 'H',
  'keyboard prompts carry real keys');
const xbox = m.fighterInputPrompts('gamepad', 'xbox');
const ps = m.fighterInputPrompts('gamepad', 'playstation');
const nin = m.fighterInputPrompts('gamepad', 'nintendo');
check(xbox.find((p) => p.action === 'lp')?.glyph === 'X' && ps.find((p) => p.action === 'lp')?.glyph === '□'
  && nin.find((p) => p.action === 'lp')?.glyph === 'Y', 'pad glyphs follow Xbox/PlayStation/Nintendo family');
check(ps.find((p) => p.action === 'lk')?.display.includes('Cross button'), 'prompts are never glyph-only');
check(m.fighterGlyph('lp', 'mouse') === '' && m.fighterGlyph('lp', 'touch') === ''
  && m.fighterGlyph('lp', 'keyboard') === '[J]' && m.fighterGlyph('super', 'gamepad', 'playstation') === '[R3]',
  'deck glyphs follow modality; mouse/touch buttons are the control');
check(m.fighterInputPrompts('touch').every((p) => p.display.includes(p.label))
  && m.fighterInputPrompts('mouse').every((p) => p.display.includes(p.label)),
  'touch/mouse prompts labelled');

// Wiring: menu entry, one-screen select defaults, engine application
check(src('src/i18n/locales.ts').includes("'menu.fighting': 'Arena Duel vs CPU'"), 'menu entry names the Arena Duel vs CPU');
check(src('src/components/MainMenu.tsx').includes("onSelectMode('fighting')"), 'main menu entry opens fighting mode');
const hud = src('src/components/FightingHUD.tsx');
check(hud.includes("useState('kael')") && hud.includes("useState<FightVsMode>('ai')"),
  'one-screen select defaults to Ajaye vs Kael, Arena Duel vs CPU');
check(hud.includes('fighterInputPrompts(modality, padFamily)') && hud.includes('fightState.resultNote'),
  'HUD renders modality prompts and the morality result note');
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes('resolveDuelOpponentId(opponentId, vsMode)')
  && engine.includes('duelRulesFor(this.fightState.p2Id, this.fightState.vsMode, this.fightState.p1Id).hpFloor'),
  'engine applies opponent guard and yield floor');
check(engine.includes('duelMoralityOutcome({') && engine.includes('duelMatchOutcome({'),
  'engine applies match outcome and morality deed');
check(!engine.includes("'DOUBLE K.O.!'"), 'no K.O. framing left in arena results');

// P1 fielding: Korb/Sensei selectable with stats/moves, Kael/Cipher never
check(m.P1_FIGHTER_CHOICES.join() === 'ajaye,korb,sensei,custom', 'P1 choices exact');
check(m.resolveP1FighterChoice('korb') === 'korb' && m.resolveP1FighterChoice('sensei') === 'sensei'
  && m.resolveP1FighterChoice('kael') === 'ajaye' && m.resolveP1FighterChoice('cipher') === 'ajaye'
  && m.resolveP1FighterChoice('dark') === 'ajaye' && m.resolveP1FighterChoice('nonsense') === 'ajaye'
  && m.resolveP1FighterChoice(null) === 'ajaye', 'stored P1 pick sanitised: Kael/Cipher/Dark migrate to Ajaye');
const korbProfile = m.P1_FIGHTER_PROFILES.korb;
const senseiProfile = m.P1_FIGHTER_PROFILES.sensei;
check(korbProfile.maxHp === 92 && korbProfile.damageScale < 1 && korbProfile.speedScale > 1
  && /emerald Wind/.test(korbProfile.label) && korbProfile.specialName.includes('Gale'),
  'Korb P1: emerald Wind, lighter/faster, Gale moves');
check(senseiProfile.maxHp === 112 && senseiProfile.damageScale > 1 && senseiProfile.speedScale < 1
  && /nonlethal clean touches vs Ajaye/.test(senseiProfile.label),
  'Sensei P1: trainer profile, nonlethal vs Ajaye');
check(m.fighterProfileFor('korb-companion').id === 'korb'
  && m.fighterProfileFor('kael').id === 'custom' && m.p1FighterIdFor('ajaye-canon') === 'ajaye'
  && m.p1FighterIdFor('custom-player') === 'custom', 'profile/id normalisation');
check(m.canon.KORB_CANON_CONFIG.sleeveDomain === 'wind' && m.canon.KORB_CANON_CONFIG.weaponModel === 'none'
  && m.canon.SENSEI_CANON_CONFIG.weaponModel === 'none' && !m.canon.SENSEI_CANON_CONFIG.isAjaye,
  'canon P1 configs: Korb Wind unarmed, Sensei unarmed trainer');
const korbRoster = m.canon.FIGHTER_ROSTER.find((f) => f.id === 'korb');
check(Boolean(korbRoster) && korbRoster.domain === 'wind' && korbRoster.accentColor === '#22c55e'
  && !korbRoster.cpuOnly, 'Korb roster entry: emerald Wind, fieldable both sides');
check(m.resolveDuelOpponentId('korb', 'ai') === 'korb'
  && m.resolveDuelOpponentId('korb', 'local-2p') === 'korb'
  && m.resolveDuelOpponentId('sensei', 'local-2p') === 'sensei',
  'Korb/Sensei legal CPU and local-2P opponents');
check(m.duelRulesFor('ajaye', 'ai', 'sensei').winsNeeded === 3
  && m.duelRulesFor('ajaye', 'ai', 'sensei').maxRounds === 5
  && m.duelRulesFor('kael', 'ai', 'sensei').winsNeeded === 2
  && m.duelRulesFor('sensei', 'ai', 'korb').winsNeeded === 3,
  'first-to-3 only for Sensei training (vs Ajaye either side, or as opponent)');
check(m.duelMoralityOutcome({ winner: 'p1', vsMode: 'ai', opponentId: 'ajaye', p1Id: 'sensei' }) === null
  && m.duelMoralityOutcome({ winner: 'p1', vsMode: 'ai', opponentId: 'kael', p1Id: 'korb' })?.instanceId === 'fighter-duel-spare:kael',
  'Sensei-vs-Ajaye training records no mercy deed; Korb CPU win still does');
check(!m.duelResultNote({ winner: 'p1', opponentName: 'Kael', moralityRecorded: false, moralityEligible: false, p1Id: 'korb' }).includes('Ajaye never kills')
  && m.duelResultNote({ winner: 'p1', opponentName: 'Kael', moralityRecorded: false, moralityEligible: false, p1Id: 'ajaye' }).includes('Ajaye never kills'),
  'result note: never-kills line is Ajaye-only');
const picker = src('src/components/P1FighterPicker.tsx');
check(hud.includes('P1_FIGHTER_CHOICES.map') && hud.includes('loadArenaP1Choice')
  && hud.includes('saveArenaP1Choice')
  && hud.includes('KORB_CANON_CONFIG') && hud.includes('SENSEI_CANON_CONFIG')
  && picker.includes("ARENA_P1_STORAGE_KEY = 'five_sleeves_arena_p1_v1'")
  && picker.includes('resolveP1FighterChoice(localStorage.getItem(ARENA_P1_STORAGE_KEY))')
  && picker.includes('role="radiogroup"') && picker.includes('P1_FIGHTER_CHOICES.map'),
  'HUD fields Ajaye/Korb/Sensei/Custom as P1 and persists the sanitised pick');
check(m.p1FighterDomain('korb', 'fire') === 'wind'
  && m.p1FighterDomain('ajaye', 'fire') === 'wind'
  && m.p1FighterDomain('sensei', 'fire') === 'earth'
  && m.p1FighterDomain('custom', 'fire') === 'fire'
  && m.p1FighterDomain('custom', 'cipher') === 'wind'
  && m.p1FighterDomain('kael', 'fire') === 'wind',
  'P1 attunement: Korb/Ajaye Wind, Sensei earth-toned gear, custom four-only, Kael migrates');
const ladderUi = src('src/components/ArenaLadder.tsx');
const bossUi = src('src/components/BossRush.tsx');
const raidUi = src('src/components/Raid.tsx');
check([ladderUi, bossUi, raidUi].every((ui) => ui.includes('P1FighterPicker')
  && ui.includes('loadArenaP1Choice') && !ui.includes('useCustom')),
  'Ladder/Boss Rush/Raid field Korb/Sensei via the shared persisted picker');
check(raidUi.includes('p1FighterDomain(p1Choice, customDomain)'),
  'raid attunement preview matches the fielded fighter domain');
check(engine.includes('p1Hp: p1Profile.maxHp') && engine.includes('fighterProfileFor(this.fightState.p1Id).speedScale')
  && engine.includes('damageScale'), 'engine applies P1 HP/speed/damage profile');
check(src('src/App.tsx').includes('p1ConfigFor(p1Choice, customConfig)')
  && src('src/App.tsx').includes('bossRushFighterConfig(p1ConfigFor(p1Choice, customConfig))')
  && src('src/App.tsx').includes('raidFighterConfig(p1ConfigFor(choice.p1Choice, customConfig))')
  && src('src/App.tsx').includes('resolveP1FighterChoice(p1ChoiceIn)'),
  'App fields the sanitised P1 config in ladder, boss rush and raid');

// Moves modal pauses the bout
check(hud.includes('onMovesOpenChange') && hud.includes('Bout paused while this is open')
  && hud.includes('aria-haspopup="dialog"') && hud.includes('useFocusTrap(movesRef'),
  'moves modal reports open state, labelled paused, focus-trapped');
const app = src('src/App.tsx');
check(app.includes("holdPause('moves-modal')") && app.includes('const paused = pauseOpen || movesOpen') && app.includes('setPaused(paused)')
  && app.includes('onMovesOpenChange={handleMovesOpenChange}'),
  'App pauses engine while moves modal open (holder-tracked with pause menu)');
check(engine.includes('scheduleFightStep') && engine.includes('if (this.paused) {'),
  'fight phase transitions defer while paused (no advance behind modal)');

console.log(`\nfighter-mode checks passed: ${n}`);
