import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { PlayerStats } from '../types/game';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';
import { loadStorySave, writeStorySave } from '../game/unifiedStore';
import {
  advanceCampaign, browserStorage, campaignView,
  claimWaitingQuestSpiritBonuses, loadCipherLoadout,
  loadCompanionStore, saveCipherLoadout, saveCompanionStore,
  type CompanionStore,
} from '../game/portedWiring';
import { NEXT_ERA_OPENING_PAGES } from '../game/campaignQuests';
import {
  CIPHER_ACQUISITION_PAGES, canUseCipherScan, cipherPresenceState,
  drawCipherPresence, setActiveCipherModules,
} from '../game/cipherPresence';
import { createAjayeScannerGrant } from '../game/morality';
import {
  PARTY_ORDERS, PARTY_ORDER_META, STORY_COMPANION_IDS,
  clearPartyCommand, companionOrderModel, companionXpToNextLevel,
  issuePartyCommand, partyOrderSummary, restoreCompanionVitalState,
  reviveCompanion, companionVitalSnapshot, type PartyOrder,
} from '../game/companionRuntime';
import {
  WEAPON_COMBO_WINDOW, comboStrikeStats, cycleWeapon, listWeapons,
  weaponAttackPose, weaponComboMove, type WeaponComboStep,
} from '../game/weaponCombos';
import {
  allDisasterTelegraphs, climatePresentation, directorWorldEventFor,
  travelConditionsAt, worldClimateAt,
} from '../game/worldHazards';
import {
  createSlotExportBundle, deleteManualSaveSlot, importSlotExportBundle,
  listManualSaveSlots, parseSlotExportBundle, readManualSaveSlot,
  slotExportFilename, writeManualSaveSlot,
} from '../game/saveSlots';
import { ARCADE_TITLES, isArcadeTitleLaunchable } from '../game/arcadeCatalog';
import { clanSocialView } from '../game/clanSocial';
import { loadGuildSocial } from '../game/guildSocial';
import { devCodeStatus, loadDevCodeState } from '../game/devcodes';
import { loadAchievements } from '../game/achievementsTracker';
import { STORY_CHARACTER_PROFILES } from '../game/characterProfiles';
import { companionPresenceLabel } from '../game/companionActors';

type FieldTab = 'campaign' | 'party' | 'combat' | 'saves' | 'clan';

interface Props {
  stats: PlayerStats;
  reducedMotion: boolean;
  onClose: () => void;
  /** Story only: checkpoint the live game before copying it into a slot. */
  onCheckpoint?: () => void;
  /** Apply a loaded slot's story state (engine reload / enter story). */
  onLoadSlotState: (state: Record<string, unknown>) => void;
  onOpenMinigames?: () => void;
  onOpenStudio?: () => void;
  /** Dev-code redemption routed by App (exactly-once, cheat-assisted). */
  onRedeemDevCode?: (raw: string) => string;
  /** Cipher scan of nearest enemy, story only; returns readout text. */
  onScanNearest?: () => string;
}

const COMPANION_NAMES: Record<string, string> = {
  korb: 'Korb', lex: 'Lex', oscar: 'Oscar', reegan: 'Reegan',
};

/**
 * Field Systems — the ported 3D modules wired into one tidy universal-UI
 * panel (same shell/chips/rows as Settings/Codex): Next Era campaign,
 * story-party orders + Cipher presence/loadout, weapon-combo trainer +
 * world hazards/climate, manual save slots + arcade catalogue.
 * Everything here reads/writes the real persisted stores; nothing is a
 * label-only feature, and nothing grants paid currency or power.
 */
export const FieldSystemsPanel: React.FC<Props> = ({
  stats, reducedMotion, onClose, onCheckpoint, onLoadSlotState,
  onOpenMinigames, onOpenStudio, onRedeemDevCode, onScanNearest,
}) => {
  const [devCodeInput, setDevCodeInput] = useState('');
  const [devStatus, setDevStatus] = useState(() => devCodeStatus(loadDevCodeState()));
  const [scanText, setScanText] = useState('');
  const clan = useMemo(() => {
    const entries = campaignView(browserStorage()).entries;
    return clanSocialView(loadGuildSocial(), {
      achievements: loadAchievements(browserStorage()).list()
        .filter((row) => row.unlocked).map((row) => row.id),
      questsCompleted: entries
        .filter((entry) => entry.status === 'completed').map((entry) => entry.id),
    }, { knownQuestIds: entries.map((entry) => entry.id) });
  }, [stats.defeatedCount, stats.level]);
  const [tab, setTab] = useState<FieldTab>('campaign');
  const [notice, setNotice] = useState('');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose, initialFocusRef: closeRef });
  const storage = useMemo(() => browserStorage(), []);

  // --- Campaign -------------------------------------------------------------
  const [campaign, setCampaign] = useState(() => campaignView(storage));
  const [page, setPage] = useState(0);
  const fieldEvidence = stats.defeatedCount > 0 || stats.towerStabilized
    || stats.pylonsActivated.length > 0;
  // A light deed since the last visit restores spirit consent: claim any
  // quest spirit bonus that waited on it (exactly once, in-game credits
  // only). While consent is withheld this pays nothing and says nothing.
  useEffect(() => {
    const claim = claimWaitingQuestSpiritBonuses(storage);
    if (claim.creditsPaid > 0) {
      setCampaign(claim.view);
      setNotice(`◆ Spirit bonus claimed: +${claim.creditsPaid} local credits — your spirit consents again (in-game only, never a paid balance).`);
    }
    // Mount-only: storage is the stable browser store for this panel.
  }, []);
  const advance = (event: string) => {
    const result = advanceCampaign(storage, event);
    setCampaign(result.view);
    const bonus = result.spiritBonusCredits > 0
      ? ` ◆ Spirit bonus +${result.spiritBonusCredits} local credits.`
      : result.spiritBonusWaiting
        ? ' ◆ Spirit bonus waits — your spirit withholds consent; the core reward still claimed, and a light deed restores the bonus.'
        : '';
    const restored = result.restoredBonusCredits > 0
      ? ` ◆ Earlier spirit bonus restored: +${result.restoredBonusCredits} local credits.`
      : '';
    setNotice(result.completedTitle
      ? `Quest complete: ${result.completedTitle} — local operative XP/credits banked${result.persisted ? '' : ' (storage unavailable, kept for this session only)'}.${bonus}${restored}`
      : `Not yet: ${result.reason}.${restored}`);
  };

  // --- Party & Cipher ---------------------------------------------------------
  const [companions, setCompanions] = useState<CompanionStore>(
    () => loadCompanionStore(storage));
  const [cipherLoadout, setCipherLoadout] = useState(
    () => loadCipherLoadout(storage));
  const [cipherPage, setCipherPage] = useState(0);
  const cipherCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cipherAcquired = stats.towerStabilized;
  useEffect(() => {
    if (tab !== 'party') return;
    const canvas = cipherCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let raf = 0;
    const started = performance.now();
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawCipherPresence(ctx as never, cipherPresenceState({
        context: cipherAcquired ? 'bond' : 'menu',
        acquired: cipherAcquired,
        firstTowerLinked: cipherAcquired,
        elapsed: (performance.now() - started) / 1000,
        reducedMotion,
      }), { width: canvas.width, height: canvas.height });
      if (!reducedMotion) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [tab, cipherAcquired, reducedMotion]);

  const applyCompanions = (next: CompanionStore, message: string) => {
    setCompanions(next);
    saveCompanionStore(storage, next);
    setNotice(message);
  };
  const orderAll = (order: PartyOrder) => {
    const tactics = issuePartyCommand(companions.tactics, {
      memberIds: [...STORY_COMPANION_IDS], order,
      targetId: order === 'focus-target' ? 'nearest-hostile' : null,
    });
    applyCompanions({ ...companions, tactics },
      `Party order: ${PARTY_ORDER_META[order].label} — ${PARTY_ORDER_META[order].description}. Saved on this device.`);
  };
  const revive = (id: string) => {
    const vitals = restoreCompanionVitalState([...STORY_COMPANION_IDS], companions.vitals);
    if (reviveCompanion(vitals, id)) {
      applyCompanions(
        { ...companions, vitals: companionVitalSnapshot(vitals) },
        `${COMPANION_NAMES[id]} revived — back on their feet, nonlethal as always.`);
    }
  };

  // --- Combat & world -----------------------------------------------------------
  const [weapon, setWeapon] = useState('staff');
  const [combo, setCombo] = useState<WeaponComboStep | null>(null);
  const comboDeadlineRef = useRef(0);
  const [comboLeft, setComboLeft] = useState(0);
  useEffect(() => {
    if (!combo) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, (comboDeadlineRef.current - Date.now()) / 1000);
      setComboLeft(left);
      if (left <= 0) setCombo(null);
    }, 100);
    return () => window.clearInterval(timer);
  }, [combo]);
  const strike = () => {
    const remaining = Math.max(0, (comboDeadlineRef.current - Date.now()) / 1000);
    const next = weaponComboMove(weapon, combo?.step ?? -1, combo ? remaining : 0);
    if (!next) {
      setNotice('Unarmed uses punch / kick / grab — no three-hit string. Pick a weapon to drill its combo.');
      return;
    }
    comboDeadlineRef.current = Date.now() + WEAPON_COMBO_WINDOW * 1000;
    setCombo(next);
    setComboLeft(WEAPON_COMBO_WINDOW);
  };
  const comboStats = combo ? comboStrikeStats(weapon, combo) : null;
  const pose = combo ? weaponAttackPose(weapon, 0.5, 1, combo.move) : null;

  const [sessionSec, setSessionSec] = useState(0);
  useEffect(() => {
    if (tab !== 'combat') return;
    const started = Date.now();
    const timer = window.setInterval(
      () => setSessionSec(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [tab]);
  const climate = worldClimateAt(sessionSec);
  const presentation = climatePresentation(climate, { reducedMotion });
  const [atRelay, setAtRelay] = useState(false);
  const [filter, setFilter] = useState(false);
  const travel = travelConditionsAt(
    atRelay ? { x: 0, z: -63 } : { x: 0, z: 0 },
    { weather: climate.weather, wind: climate.wind, rain: climate.rain, fog: climate.fog, snow: climate.snow, ash: climate.ash },
    { protectiveFilter: filter });
  const directorEvent = directorWorldEventFor(
    new Date().toISOString().slice(0, 10), stats.zoneId || 'wilds');

  // --- Saves & arcade -------------------------------------------------------------
  const [slots, setSlots] = useState(() => listManualSaveSlots(storage));
  const [confirmSlot, setConfirmSlot] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);
  const refreshSlots = () => setSlots(listManualSaveSlots(storage));
  const saveToSlot = (slotId: string) => {
    onCheckpoint?.();
    const state = loadStorySave(storage);
    if (!state) {
      setNotice('No story checkpoint yet — start Story Mode first, then save into a slot.');
      return;
    }
    const result = writeManualSaveSlot(storage, slotId, {
      ...state, level: stats.level, coins: stats.coins, zoneId: stats.zoneId,
    });
    refreshSlots();
    setNotice(result.persisted
      ? `${result.slot.label} saved (revision ${result.slot.revision}). Local first — no account needed.`
      : 'Storage unavailable — slot kept for this session only.');
  };
  const loadSlot = (slotId: string) => {
    const slot = readManualSaveSlot(storage, slotId);
    if (!slot?.state) { setNotice('That slot is empty.'); return; }
    // Intentional restore: force past the older-checkpoint guard, with a
    // fresh savedAt so the restored checkpoint is the newest write.
    writeStorySave(storage, { ...slot.state, savedAt: Date.now() }, { force: true });
    onLoadSlotState(slot.state);
    setNotice(`${slot.label} loaded.`);
    onClose();
  };
  const exportSlots = () => {
    const bundle = createSlotExportBundle(storage);
    const blob = new Blob([`${JSON.stringify(bundle, null, 2)}\n`], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = slotExportFilename();
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Save-slot bundle exported (checksummed JSON).');
  };
  const importSlots = async (file: File) => {
    try {
      const bundle = parseSlotExportBundle(await file.text());
      const result = importSlotExportBundle(storage, bundle);
      refreshSlots();
      setNotice(`Bundle imported — ${result.imported} slot(s) merged, ${result.skipped} kept local (newer saves win).`);
    } catch (error) {
      setNotice(`Import refused: ${error instanceof Error ? error.message : 'invalid bundle'}`);
    }
  };

  const TABS: { id: FieldTab; label: string }[] = [
    { id: 'campaign', label: 'Campaign' },
    { id: 'party', label: 'Party & Cipher' },
    { id: 'combat', label: 'Combat & World' },
    { id: 'saves', label: 'Saves & Arcade' },
    { id: 'clan', label: 'Clan, Scan & Dev' },
  ];

  return (
    <div
      className="sleeves-panel-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <UnityBackground context="pause" />
      <div ref={panelRef} className="sleeves-panel relative z-10 max-h-[92dvh] overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="field-systems-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="field-systems-title" className="sleeves-heading">Field Systems</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close Field Systems" className="sleeves-chip">
            <X className="h-4 w-4" aria-hidden="true" /> Close
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Field Systems sections">
          {TABS.map((t) => (
            <button
              key={t.id} type="button" role="tab" aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`sleeves-chip ${tab === t.id ? 'sleeves-chip-active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {notice && <p className="sleeves-note mt-3" role="status" aria-live="polite">{notice}</p>}

        {tab === 'campaign' && (
          <div className="mt-4 space-y-3">
            <p className="text-sm sleeves-hud-text">{campaign.trackerLabel}</p>
            {!campaign.profile && onOpenStudio && (
              <button type="button" className="sleeves-chip sleeves-chip-active" onClick={onOpenStudio}>
                Create your operative in Character Studio
              </button>
            )}
            {campaign.profile && (
              <>
                <p className="sleeves-note">
                  {campaign.profile.displayName} · {campaign.profile.sleeveDomain} Sleeve identity
                  {' '}· Level {campaign.profile.progression.level}
                  {' '}· {campaign.profile.progression.credits} local credits (never a paid balance)
                  {' '}· Sleeve {campaign.profile.sleeveAwarded ? 'issued' : 'not issued yet'}
                  {campaign.abilityName
                    ? ` · Ability: ${campaign.abilityName} (${campaign.abilityAvailable ? 'available' : 'locked until your Sleeve is issued'})`
                    : ''}
                </p>
                <ul className="space-y-2">
                  {campaign.entries.map((entry) => (
                    <li key={entry.id} className={`sleeves-row ${entry.status === 'completed' ? 'sleeves-row-done' : ''}`}>
                      <span aria-hidden="true">{entry.status === 'completed' ? '✓' : entry.status === 'active' ? '➤' : '—'}</span>
                      <span>
                        <strong>{entry.title}</strong>
                        <span className="block text-xs opacity-80">{entry.objective} · +{entry.rewardXp} XP{entry.rewardCredits ? ` · +${entry.rewardCredits} credits` : ''} · {entry.status}</span>
                        {entry.spiritBonusCredits > 0 && (
                          <span className="block text-xs opacity-80">
                            ◆ Spirit bonus +{entry.spiritBonusCredits} local credits —{' '}
                            {entry.spiritBonus === 'paid'
                              ? 'claimed with spirit consent'
                              : entry.spiritBonus === 'waiting'
                                ? 'waits: spirit consent withheld, a light deed restores it (core reward already claimed)'
                                : entry.status === 'completed'
                                  ? 'no bonus receipt on this save'
                                  : 'claims with the core reward if your spirit consents; otherwise it waits'}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                {campaign.entries.some((e) => e.id === 'first-sleeve' && e.status === 'active') && (
                  <button type="button" className="sleeves-chip sleeves-chip-active" onClick={() => advance('first-sleeve-issued')}>
                    Receive your first Sleeve
                  </button>
                )}
                {campaign.entries.some((e) => e.id === 'field-test' && e.status === 'active') && (
                  <button
                    type="button" className="sleeves-chip sleeves-chip-active"
                    disabled={!fieldEvidence}
                    title={fieldEvidence ? undefined : 'Complete a tracked objective in Story Mode first'}
                    onClick={() => advance('field-test-complete')}
                  >
                    Complete the field test{fieldEvidence ? '' : ' (needs a tracked objective first)'}
                  </button>
                )}
              </>
            )}
            <article className="sleeves-note" aria-live="polite">
              <h3 className="sleeves-heading">{NEXT_ERA_OPENING_PAGES[page].title}</h3>
              {NEXT_ERA_OPENING_PAGES[page].body.map((para) => (
                <p key={para.slice(0, 24)} className="mt-2 text-sm">{para}</p>
              ))}
              <div className="mt-3 flex gap-2">
                <button type="button" className="sleeves-chip" disabled={page === 0} onClick={() => setPage(page - 1)}>Back</button>
                <button type="button" className="sleeves-chip" disabled={page === NEXT_ERA_OPENING_PAGES.length - 1} onClick={() => setPage(page + 1)}>
                  Next page ({page + 1} / {NEXT_ERA_OPENING_PAGES.length})
                </button>
              </div>
            </article>
          </div>
        )}

        {tab === 'party' && (
          <div className="mt-4 space-y-3">
            <p className="text-sm sleeves-hud-text">
              Story party orders — {partyOrderSummary(companions.tactics)}. Orders save on this
              device and apply to Korb, Lex, Oscar and Reegan; damage is nonlethal.
              Korb is in-world after Tower 01, Oscar from the Earth Settlement (VIII),
              Reegan from the Fire Settlement (IX); Lex is panel/voice only for now.
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Order the whole party">
              {PARTY_ORDERS.map((order) => (
                <button key={order} type="button" className="sleeves-chip" onClick={() => orderAll(order)}>
                  {PARTY_ORDER_META[order].label} ({PARTY_ORDER_META[order].keyLabel})
                </button>
              ))}
              <button
                type="button" className="sleeves-chip"
                onClick={() => applyCompanions(
                  { ...companions, tactics: clearPartyCommand(companions.tactics, [...STORY_COMPANION_IDS]) },
                  'Orders cleared — companions are autonomous and guard the leader.')}
              >
                Clear orders
              </button>
            </div>
            <ul className="space-y-2">
              {STORY_COMPANION_IDS.map((id) => {
                const vital = companions.vitals[id];
                const prog = companions.progression[id];
                const model = companionOrderModel(
                  companions.tactics.commands[id], { downed: vital?.downed === true });
                return (
                  <li key={id} className="sleeves-row">
                    <span>
                      <strong>{COMPANION_NAMES[id]}</strong>
                      <span className="block text-xs opacity-80">
                        {model.label} · {model.statusLabel}
                        {' '}· HP {vital ? `${Math.round(vital.hp)} / ${vital.maxHp}` : '72 / 72'}
                        {' '}· Level {prog?.level ?? 1}
                        <span className="block text-xs opacity-70">{companionPresenceLabel(id)}</span>
                        {prog && companionXpToNextLevel(prog.level) > 0
                          ? ` (${prog.xp} / ${companionXpToNextLevel(prog.level)} XP)` : ''}
                      </span>
                    </span>
                    {vital?.downed && (
                      <button type="button" className="sleeves-chip sleeves-chip-active" onClick={() => revive(id)}>
                        Revive {COMPANION_NAMES[id]}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="sleeves-note">
              <canvas
                ref={cipherCanvasRef} width={180} height={180}
                aria-label={cipherAcquired
                  ? 'Cipher holographic presence — signal incomplete'
                  : 'A faint, unlabelled signal fragment'}
                role="img" className="mx-auto block"
              />
              <p className="mt-2 text-sm">
                {cipherAcquired
                  ? 'CIPHER — SIGNAL // INCOMPLETE. Spirit turned AI, bonded to Ajaye alone — never a domain, playable character or player bond. Tactical scan is Ajaye-granted only and '
                    + (canUseCipherScan({ scannerGrant: createAjayeScannerGrant({ grantedToId: 'ajaye' }), holderId: 'ajaye', aiming: true, target: 'target' }) ? 'is available to Ajaye when aiming at a target.' : 'needs a target.')
                  : 'A faint signal fragment. Whatever this is, it has not introduced itself — it appears after the first tower.'}
              </p>
              {cipherAcquired && (
                <>
                  <article aria-live="polite" className="mt-2">
                    <strong>{CIPHER_ACQUISITION_PAGES[cipherPage].title}</strong>
                    {CIPHER_ACQUISITION_PAGES[cipherPage].body.map((para) => (
                      <p key={para.slice(0, 24)} className="mt-1 text-xs">{para}</p>
                    ))}
                  </article>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="sleeves-chip" disabled={cipherPage === 0} onClick={() => setCipherPage(cipherPage - 1)}>Back</button>
                    <button type="button" className="sleeves-chip" disabled={cipherPage === CIPHER_ACQUISITION_PAGES.length - 1} onClick={() => setCipherPage(cipherPage + 1)}>
                      Next page ({cipherPage + 1} / {CIPHER_ACQUISITION_PAGES.length})
                    </button>
                  </div>
                  <p className="mt-3 text-xs">
                    Cipher modules owned: {cipherLoadout.ownedModules.length
                      ? cipherLoadout.ownedModules.map((m) => `${m.id} (${m.kind})`).join(', ')
                      : 'none collected yet — modules are found in the story, never bought.'}
                    {' '}Active (max 2): {cipherLoadout.activeModules.join(', ') || 'none'}.
                  </p>
                  {cipherLoadout.ownedModules.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Active Cipher modules">
                      {cipherLoadout.ownedModules.map((mod) => {
                        const active = cipherLoadout.activeModules.includes(mod.id);
                        return (
                          <button
                            key={mod.id} type="button" aria-pressed={active}
                            className={`sleeves-chip ${active ? 'sleeves-chip-active' : ''}`}
                            onClick={() => {
                              const nextIds = active
                                ? cipherLoadout.activeModules.filter((id) => id !== mod.id)
                                : [...cipherLoadout.activeModules, mod.id].slice(-2);
                              const next = setActiveCipherModules(cipherLoadout, nextIds);
                              setCipherLoadout(next);
                              saveCipherLoadout(storage, next);
                              setNotice(`Active Cipher modules: ${next.activeModules.join(', ') || 'none'}.`);
                            }}
                          >
                            {active ? '✓ ' : ''}{mod.id} ({mod.kind})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'combat' && (
          <div className="mt-4 space-y-3">
            <h3 className="sleeves-heading">Weapon combo drill</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Drill weapon">
              {listWeapons().map((w) => (
                <button
                  key={w.id} type="button" aria-pressed={weapon === w.id}
                  className={`sleeves-chip ${weapon === w.id ? 'sleeves-chip-active' : ''}`}
                  onClick={() => { setWeapon(w.id); setCombo(null); }}
                >
                  {w.name} · {w.damage} dmg
                </button>
              ))}
              <button type="button" className="sleeves-chip" onClick={() => { setWeapon(cycleWeapon(weapon)); setCombo(null); }}>
                Cycle weapon
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="sleeves-chip sleeves-chip-active" onClick={strike}>
                Strike{combo ? ` — next hit within ${comboLeft.toFixed(1)}s` : ''}
              </button>
              <p className="text-sm sleeves-hud-text" aria-live="polite">
                {combo && comboStats
                  ? `${combo.move} · hit ${combo.step + 1} / ${combo.length} · ${comboStats.damage} damage · ${comboStats.range.toFixed(2)} range · ${comboStats.cooldown.toFixed(2)}s cooldown · knockback ${comboStats.knockback.toFixed(2)}`
                    + (pose ? ` · pose shoulder ${pose.rightShoulder.toFixed(2)} rad, torso twist ${pose.torsoTwist.toFixed(2)}` : '')
                  : 'Strike three times inside the window to run the full string; a pause restarts it. Story melee uses the same chain.'}
              </p>
            </div>
            <h3 className="sleeves-heading">World climate &amp; travel</h3>
            <p className="sleeves-note">
              {presentation.hourLabel} · {presentation.weather} · daylight {Math.round(presentation.daylight * 100)}%
              {' '}· particles {Math.round(presentation.particleScale * 100)}%
              {' '}· travel speed ×{travel.travelSpeedMultiplier.toFixed(2)}
              {' '}· stamina cost ×{travel.staminaCostMultiplier.toFixed(2)}
              {' '}· visibility ×{travel.visibilityMultiplier.toFixed(2)}
              {travel.hazardLabel
                ? ` · ${travel.hazardLabel}: radiation ${travel.radiation.toFixed(2)}${travel.protected ? ' (filter fitted)' : ''}`
                : ' · no hazard zone here'}
              {' '}· Today&apos;s world event ({stats.zoneId || 'wilds'}): {directorEvent.title} — {directorEvent.objective}
              {' '}(warning first, never an instant ambush).
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={atRelay} className={`sleeves-chip ${atRelay ? 'sleeves-chip-active' : ''}`} onClick={() => setAtRelay(!atRelay)}>
                {atRelay ? '✓ ' : ''}Preview contaminated relay approach
              </button>
              <button type="button" aria-pressed={filter} className={`sleeves-chip ${filter ? 'sleeves-chip-active' : ''}`} onClick={() => setFilter(!filter)}>
                {filter ? '✓ ' : ''}Protective filter
              </button>
            </div>
            <ul className="space-y-2">
              {allDisasterTelegraphs().map((d) => (
                <li key={d.kind} className="sleeves-row">
                  <span>
                    <strong>{d.label}</strong>
                    <span className="block text-xs opacity-80">
                      {d.telegraphSeconds}s watch + warning before harm · shelter negates damage
                      {' '}· worst exposed {d.maxExposedDamage.toFixed(0)} HP over the whole event
                      {' '}({d.survivableFromFullHealth ? 'survivable from full health' : 'seek shelter'}) · {d.advice}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === 'saves' && (
          <div className="mt-4 space-y-3">
            <p className="text-sm sleeves-hud-text">
              Three manual slots, local first — offline story needs no account.
              Saving copies your current story checkpoint; loading replaces it.
            </p>
            <ul className="space-y-2">
              {slots.map((slot) => (
                <li key={slot.id} className={`sleeves-row ${slot.occupied ? 'sleeves-row-done' : ''}`}>
                  <span>
                    <strong>{slot.label}</strong>
                    <span className="block text-xs opacity-80">
                      {slot.occupied
                        ? `Level ${slot.summary?.level ?? '—'} · ${slot.summary?.region ?? 'unknown region'} · revision ${slot.revision} · ${slot.updatedAt ? new Date(slot.updatedAt).toLocaleString() : ''}`
                        : 'Empty'}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    <button type="button" className="sleeves-chip" onClick={() => saveToSlot(slot.id)}>
                      Save here
                    </button>
                    <button
                      type="button" className="sleeves-chip" disabled={!slot.occupied}
                      title={slot.occupied ? undefined : 'Empty slot — save here first'}
                      onClick={() => (confirmSlot === `load:${slot.id}` ? loadSlot(slot.id) : setConfirmSlot(`load:${slot.id}`))}
                    >
                      {confirmSlot === `load:${slot.id}` ? 'Confirm load' : 'Load'}
                    </button>
                    <button
                      type="button" className="sleeves-chip" disabled={!slot.occupied}
                      title={slot.occupied ? undefined : 'Empty slot — nothing to delete'}
                      onClick={() => {
                        if (confirmSlot === `delete:${slot.id}`) {
                          deleteManualSaveSlot(storage, slot.id);
                          setConfirmSlot(null);
                          refreshSlots();
                          setNotice(`${slot.label} deleted.`);
                        } else setConfirmSlot(`delete:${slot.id}`);
                      }}
                    >
                      {confirmSlot === `delete:${slot.id}` ? 'Confirm delete' : 'Delete'}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="sleeves-chip" onClick={exportSlots}>Export slot bundle</button>
              <button type="button" className="sleeves-chip" onClick={() => importRef.current?.click()}>Import slot bundle</button>
              <input
                ref={importRef} type="file" accept="application/json,.json" className="hidden"
                aria-label="Import save-slot bundle"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void importSlots(file);
                }}
              />
            </div>
            <h3 className="sleeves-heading">Arcade catalogue</h3>
            <ul className="space-y-2">
              {ARCADE_TITLES.map((title) => {
                const launchable = isArcadeTitleLaunchable(title);
                return (
                  <li key={title.id} className="sleeves-row">
                    <span>
                      <strong>{title.title}</strong>
                      <span className="block text-xs opacity-80">
                        {launchable
                          ? `Version ${title.version} · verified release`
                          : 'Awaiting a verified release (URL, version, hash and rights are checked before anything launches — nothing is invented).'}
                      </span>
                    </span>
                    <button
                      type="button" className="sleeves-chip" disabled={!launchable}
                      title={launchable ? undefined : 'Not launchable until its release gates verify'}
                      onClick={() => window.open(title.url, '_blank', 'noopener,noreferrer')}
                    >
                      {launchable ? 'Launch' : 'Not released yet'}
                    </button>
                  </li>
                );
              })}
            </ul>
            {onOpenMinigames && (
              <button type="button" className="sleeves-chip sleeves-chip-active" onClick={onOpenMinigames}>
                Play the in-game Minigames hub instead
              </button>
            )}
          </div>
        )}

        {tab === 'clan' && (
          <div className="mt-4 space-y-3">
            <h3 className="sleeves-heading">Clan (local shell)</h3>
            {clan.guild ? (
              <p className="sleeves-note">
                {clan.guild.displayName} · {clan.guild.role} · Clan level {clan.guild.level}
                {clan.guild.banner ? ` · Banner: ${clan.guild.banner.name}` : ''}
                {' '}· Contribution {clan.contribution.points} pts
                {clan.contribution.nextLevelAt
                  ? ` (${clan.contribution.pointsToNextLevel} to level ${clan.contribution.level + 1})`
                  : ' (max level)'}
              </p>
            ) : (
              <p className="sleeves-note">
                No local guild yet — create or join one in Guild &amp; Social.
                Contribution so far: {clan.contribution.points} pts (level {clan.contribution.level}).
              </p>
            )}
            <p className="sleeves-note">{clan.rosterNote} {clan.friendsNote}</p>
            {clan.friends.length > 0 && (
              <ul className="space-y-2">
                {clan.friends.map((f) => (
                  <li key={f.name} className="sleeves-row">
                    <span><strong>{f.name}</strong>
                      <span className="block text-xs opacity-80">{f.status}</span></span>
                  </li>
                ))}
              </ul>
            )}

            <h3 className="sleeves-heading">Cipher scan</h3>
            <p className="sleeves-note">
              Partial tactical readout of the nearest hostile — only after the
              first tower, with the Sleeve, within 30m, 4s recharge. It reveals
              capability, never intent or memory, and grants nothing.
            </p>
            <button
              type="button" className="sleeves-chip sleeves-chip-active"
              style={{ minHeight: 44 }}
              disabled={!onScanNearest}
              title={onScanNearest ? undefined : 'Enter Story Mode to scan'}
              onClick={() => { if (onScanNearest) setScanText(onScanNearest()); }}
            >
              Scan nearest hostile
            </button>
            {scanText && <p className="sleeves-note" role="status" aria-live="polite">{scanText}</p>}

            <h3 className="sleeves-heading">Developer codes</h3>
            <p className="sleeves-note">
              Each code redeems once, is audit-logged, and latches
              cheat-assisted (achievements/leaderboards pause). Credits are
              in-game scrap only — never a paid balance. Redeemed:{' '}
              {devStatus.redeemedCodes.length ? devStatus.redeemedCodes.join(', ') : 'none'}.
              {devStatus.cheatAssisted ? ' Cheat-assisted is latched.' : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="sleeves-devcode" className="sr-only">Developer code</label>
              <input
                id="sleeves-devcode" type="text" value={devCodeInput}
                onChange={(e) => setDevCodeInput(e.target.value)}
                placeholder="Enter code" autoComplete="off"
                style={{ minHeight: 44 }}
                className="sleeves-select"
              />
              <button
                type="button" className="sleeves-chip" style={{ minHeight: 44 }}
                disabled={!onRedeemDevCode || !devCodeInput.trim()}
                onClick={() => {
                  if (!onRedeemDevCode) return;
                  setNotice(onRedeemDevCode(devCodeInput));
                  setDevCodeInput('');
                  setDevStatus(devCodeStatus(loadDevCodeState()));
                }}
              >
                Redeem code
              </button>
            </div>
            {(stats.devGrantedItems.length > 0 || stats.devPermissions.length > 0) && (
              <p className="sleeves-note">
                Dev grants on this save: {[...stats.devGrantedItems, ...stats.devPermissions].join(', ')}
                {' '}(developer test assets, not canon progression).
              </p>
            )}

            <h3 className="sleeves-heading">Story cast</h3>
            <ul className="space-y-2">
              {STORY_CHARACTER_PROFILES.map((c) => (
                <li key={c.id} className="sleeves-row">
                  <span>
                    <strong>{c.name}</strong> — {c.role}
                    <span className="block text-xs opacity-80">
                      {c.debut}{c.age ? ` · age ${c.age}` : ''} · {c.biography}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
