import React, { useMemo, useRef, useState } from 'react';
import { BookOpen, Clock, MessagesSquare, X } from 'lucide-react';
import type { MissionObjective, MinimapSnapshot } from '../types/game';
import {
  NPC_PROFILES, NPC_SCHEDULES, REGION_CHAPTERS, availableChoices, chapterStatus,
  chapterStatusLabel, commendationLabel, dialogueNode, dialogueStartNode,
  npcProfile, npcStorySummary, recordChapterRead, recordChoice, recordNodeSeen,
  scheduleAt, type DialogueContext, type DialogueSpeakerId, type NpcStoryState,
} from '../game/npcStory';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface NpcStoryPanelProps {
  state: NpcStoryState;
  missions: MissionObjective[];
  towerStabilized: boolean;
  /** Live NPC positions/activities from the engine minimap snapshot. */
  minimap: MinimapSnapshot;
  context: DialogueContext;
  /** NPC to open dialogue with (from in-world interact), if any. */
  initialNpcId?: string | null;
  onChange: (next: NpcStoryState) => void;
  onCommendation?: (label: string) => void;
  onClose: () => void;
}

type Tab = 'dialogue' | 'chapters' | 'schedules';

/**
 * Branching NPC dialogue + region chapters + deterministic schedules,
 * in the Unity glass/circuit shell over the pause artwork. Native
 * buttons throughout, so touch and mouse work directly and the shared
 * menu navigation (arrows/WASD/D-pad, A confirm, B/Escape back) moves
 * focus spatially; every list scrolls inside the panel. Rewards are
 * display-only commendations — choosing a line grants nothing.
 */
export const NpcStoryPanel: React.FC<NpcStoryPanelProps> = ({
  state, missions, towerStabilized, minimap, context, initialNpcId,
  onChange, onCommendation, onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose, initialFocusRef: closeRef });

  const initialProfile = (initialNpcId && npcProfile(initialNpcId)) || NPC_PROFILES[0];
  const [tab, setTab] = useState<Tab>('dialogue');
  const [speaker, setSpeaker] = useState<DialogueSpeakerId>(initialProfile.role);
  const [profileId, setProfileId] = useState<string>(initialProfile.id);
  const [nodeId, setNodeId] = useState<string>(() => dialogueStartNode(initialProfile.role, context).id);
  const [ended, setEnded] = useState(false);
  const [lastCommendation, setLastCommendation] = useState<string | null>(null);
  // Schedule clock fallback (Sensei has no world mesh): seconds since
  // the panel opened, fed through the same deterministic scheduleAt.
  const [openedAt] = useState(() => Date.now());
  const [, setTick] = useState(0);
  React.useEffect(() => {
    if (tab !== 'schedules') return;
    const timer = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, [tab]);
  const panelElapsed = (Date.now() - openedAt) / 1000;

  const currentNode = dialogueNode(nodeId);
  const choices = currentNode ? availableChoices(currentNode, context) : [];
  const speakerProfile = NPC_PROFILES.find((p) => p.id === profileId) ?? NPC_PROFILES[0];
  const completedQuestIds = useMemo(
    () => missions.filter((m) => m.completed).map((m) => m.id),
    [missions],
  );

  const startDialogue = (role: DialogueSpeakerId, id?: string) => {
    const start = dialogueStartNode(role, context);
    setSpeaker(role);
    if (id) setProfileId(id);
    setNodeId(start.id);
    setEnded(false);
    setLastCommendation(null);
    onChange(recordNodeSeen(state, start.id));
  };

  const takeChoice = (choiceId: string) => {
    const taken = choices.find((c) => c.id === choiceId);
    if (!taken) return;
    onChange(recordChoice(state, choiceId));
    if (taken.commendationId) {
      const label = commendationLabel(taken.commendationId);
      setLastCommendation(label);
      if (label) onCommendation?.(label);
    }
    if (taken.next) {
      setNodeId(taken.next);
      setEnded(false);
    } else {
      setEnded(true);
    }
  };

  const liveActivity = (npcId: string): string => {
    const live = (minimap.npcs ?? []).find((n) => n.id === npcId);
    if (live?.activity) return `${live.clockLabel ? `${live.clockLabel} · ` : ''}${live.activity}`;
    const now = scheduleAt(npcId, panelElapsed);
    return `${now.clockLabel} · ${now.activity}`;
  };

  const tabButton = (id: Tab, label: string, Icon: typeof BookOpen) => (
    <button
      key={id}
      type="button"
      aria-pressed={tab === id}
      onClick={() => setTab(id)}
      className={`sleeves-chip inline-flex min-h-11 items-center gap-1.5 ${tab === id ? 'sleeves-chip-active' : ''}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" /> {label}
    </button>
  );

  return (
    <div
      className="sleeves-shell pointer-events-auto fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <UnityBackground context="pause" />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="npc-story-title"
        className="sleeves-glass sleeves-circuit relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 p-4 pb-2 sm:p-5 sm:pb-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
              NPC Dialogue · Region Chapters · Schedules
            </div>
            <h2 id="npc-story-title" className="sleeves-heading mt-1">People of the Disc</h2>
            <p className="mt-1 text-xs leading-relaxed sleeves-hud-soft">
              Branching conversations, one chapter per Blueprint A region, and each
              NPC’s deterministic daily schedule. Rewards are display-only
              commendations. Wind, Water, Earth and Fire are the domains — Cipher
              and Dark are never selectable domains.
            </p>
            <p className="mt-1 text-[11px] font-semibold text-amber-200" aria-live="polite">
              {npcStorySummary(state)}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close NPC dialogue and chapters"
            className="sleeves-chip inline-flex min-h-11 min-w-11 items-center justify-center"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 px-4 pb-3 sm:px-5" role="group" aria-label="NPC story sections">
          {tabButton('dialogue', 'Dialogue', MessagesSquare)}
          {tabButton('chapters', 'Region chapters', BookOpen)}
          {tabButton('schedules', 'Schedules', Clock)}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-5 sm:pb-5">
          {tab === 'dialogue' && (
            <div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Choose who to talk to">
                {NPC_PROFILES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={speaker === p.role && speakerProfile.id === p.id}
                    onClick={() => startDialogue(p.role, p.id)}
                    className={`sleeves-chip min-h-11 ${speakerProfile.id === p.id ? 'sleeves-chip-active' : ''}`}
                    title={`${p.name} — ${p.homeLabel}. Now: ${liveActivity(p.id)}`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-xl border border-cyan-400/25 sleeves-hud-inset-soft p-4" aria-live="polite">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  {speakerProfile.name} · {speakerProfile.homeLabel}
                </div>
                <p className="mt-1 text-[11px] sleeves-hud-muted">Now: {liveActivity(speakerProfile.id)}</p>
                {ended || !currentNode ? (
                  <p className="mt-3 text-sm leading-relaxed sleeves-hud-text">
                    Conversation ended. Rebind stabilises the world; it does not fix it —
                    pick someone above to talk again, or close and get back out there.
                  </p>
                ) : (
                  <p className="mt-3 text-sm leading-relaxed sleeves-hud-text">{currentNode.text}</p>
                )}
                {lastCommendation && (
                  <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-amber-300" role="status">
                    {lastCommendation}
                  </p>
                )}
              </div>

              {!ended && currentNode && (
                <div className="mt-3 flex flex-col gap-2" role="group" aria-label="Dialogue choices">
                  {choices.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => takeChoice(c.id)}
                      className="sleeves-chip min-h-11 text-left"
                      aria-label={`Say: ${c.label}${state.choiceIds.includes(c.id) ? ' (chosen before)' : ''}`}
                    >
                      {c.label}
                      {state.choiceIds.includes(c.id) && (
                        <span className="ml-2 text-[10px] uppercase tracking-wider sleeves-hud-muted">chosen before</span>
                      )}
                    </button>
                  ))}
                  <button type="button" onClick={onClose} className="sleeves-chip min-h-11 text-left">
                    Leave the conversation
                  </button>
                </div>
              )}
              {ended && (
                <button
                  type="button"
                  onClick={() => startDialogue(speaker)}
                  className="sleeves-chip mt-3 min-h-11"
                >
                  Talk again
                </button>
              )}
            </div>
          )}

          {tab === 'chapters' && (
            <ul className="flex flex-col gap-3" aria-label="Story chapters per region">
              {REGION_CHAPTERS.map((chapter) => {
                const status = chapterStatus(chapter, { completedQuestIds, towerStabilized });
                const read = state.readChapterIds.includes(chapter.id);
                const questDone = chapter.questIds.filter((id) => completedQuestIds.includes(id)).length;
                return (
                  <li key={chapter.id} className="rounded-xl border border-purple-400/25 sleeves-hud-inset-soft p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold sleeves-hud-text">{chapter.title}</h3>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        {chapterStatusLabel(status)}
                        {chapter.questIds.length > 0 && ` · ${questDone}/${chapter.questIds.length} quests`}
                        {read && ' · read'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] uppercase tracking-wider sleeves-hud-muted">
                      {chapter.regionId} · {chapter.settlementId}
                      {chapter.towerId ? ` · ${chapter.towerId}` : ''}
                      {' · '}{chapter.domain ? `${chapter.domain} domain` : 'no domain (centre/Dark)'}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed sleeves-hud-text">{chapter.summary}</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed sleeves-hud-soft">
                      {chapter.beats.map((beat) => <li key={beat}>{beat}</li>)}
                    </ul>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                        {chapter.rewardLabel}
                      </span>
                      <button
                        type="button"
                        disabled={read}
                        onClick={() => onChange(recordChapterRead(state, chapter.id))}
                        className="sleeves-chip min-h-11 disabled:opacity-50"
                        aria-label={read ? `${chapter.title} already read` : `Mark ${chapter.title} as read`}
                      >
                        {read ? 'Read' : 'Mark read'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {tab === 'schedules' && (
            <div>
              <p className="text-xs leading-relaxed sleeves-hud-soft">
                Deterministic daily timetables — the same story time always puts each
                person in the same place, on every device. Party orders, hazard
                weather and sentry alerts still override the schedule in-world.
              </p>
              <ul className="mt-3 flex flex-col gap-3" aria-label="NPC daily schedules">
                {NPC_PROFILES.map((p) => (
                  <li key={p.id} className="rounded-xl border border-cyan-400/20 sleeves-hud-inset-soft p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold sleeves-hud-text">{p.name}</h3>
                      <span className="text-[11px] text-cyan-200" aria-live="polite">{liveActivity(p.id)}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] sleeves-hud-muted">{p.homeLabel}</p>
                    <ul className="mt-2 space-y-1 text-xs sleeves-hud-soft">
                      {NPC_SCHEDULES[p.role].map((s) => (
                        <li key={`${s.phase}-${s.fromHour}`} className="flex flex-wrap gap-x-2">
                          <span className="font-semibold tabular-nums sleeves-hud-text">
                            {String(s.fromHour).padStart(2, '0')}:00–{String(s.toHour).padStart(2, '0')}:00
                          </span>
                          <span className="capitalize text-cyan-300">{s.phase}</span>
                          <span>{s.activity}</span>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => { setTab('dialogue'); startDialogue(p.role, p.id); }}
                      className="sleeves-chip mt-3 min-h-11"
                      aria-label={`Talk to ${p.name}`}
                    >
                      Talk to {p.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <p className="px-4 pb-4 text-[11px] sleeves-hud-muted sm:px-5">
          Touch/mouse: tap a choice. Arrows/WASD/D-pad: move focus, A/Enter: choose,
          B/Escape: close. Progress saves on this device and travels with save export/import.
        </p>
      </div>
    </div>
  );
};
