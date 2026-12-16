import {
  PARTY_COMMANDS,
  partyCommandLabel,
  partyRoleLabel,
  summariseParty,
  type PartyCommand,
  type PartyState,
} from '../game/party';
import { difficultyProfile, type DifficultyId } from '../game/difficulty';

/**
 * Co-op party bar (Unity-style glass/circuit shell): who is with Ajaye,
 * what order each companion is on, the current difficulty badge
 * (display-only — rewards never change), and the command buttons.
 * Buttons apply to the whole party; Shift-click (or selecting a member
 * first, then Shift-click) orders just that companion. Alt+1..5/0 do the
 * same from the keyboard, Alt+Tab cycles the selected companion.
 */
export function PartyBar({ party, difficulty, inline = false, variantLabel, onCommand, onCycle, onSelectMember }: {
  party: PartyState;
  difficulty: DifficultyId;
  inline?: boolean;
  variantLabel?: string;
  onCommand: (c: PartyCommand, scope: 'selected' | 'all') => void;
  onCycle: () => void;
  onSelectMember: (id: string) => void;
}) {
  if (!party.members.length) return null;
  const profile = difficultyProfile(difficulty);
  const selected = party.members.find((m) => m.id === party.selectedId);
  return (
    <div className={inline ? 'sleeves-party-inline' : 'sleeves-party'} role="region" aria-label={variantLabel ? 'Raid squad tactical commands' : 'Party commands'}>
      <div className="sleeves-party-head">
        <span>{variantLabel ?? 'PARTY'}</span>
        <span aria-live="polite">{summariseParty(party)}</span>
        <button
          type="button"
          onClick={onCycle}
          aria-label={`Select next party member${selected ? ` (currently ${selected.name})` : ''}`}
          title="Select next party member (Alt+Tab)"
        >
          ⇥
        </button>
      </div>
      <p className="sleeves-party-difficulty" title={profile.badge}>
        Difficulty: <strong>{profile.label}</strong>
        <span className="sleeves-party-difficulty-note">{variantLabel ? ' · Raid-only' : ' · rewards unchanged'}</span>
      </p>
      <ul aria-label="Party members">
        {party.members.map((m) => {
          const isSelected = m.id === party.selectedId;
          return (
            <li key={m.id} className={isSelected ? 'selected' : ''}>
              <button
                type="button"
                className="sleeves-party-member"
                aria-pressed={isSelected}
                aria-label={`Select ${m.name}, ${partyRoleLabel(m.role)}, currently ${partyCommandLabel(m.command)}${isSelected ? ' (selected)' : ''}`}
                title={`${m.name} — ${partyRoleLabel(m.role)} · ${partyCommandLabel(m.command)}`}
                onClick={() => onSelectMember(m.id)}
              >
                <span className="sleeves-party-name">{m.name}</span>
                <span className="sleeves-party-role">{partyRoleLabel(m.role)}</span>
                <em>{partyCommandLabel(m.command)}</em>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sleeves-party-btns" role="group" aria-label="Party orders">
        {PARTY_COMMANDS.map((c) => {
          const allOnOrder = party.members.every((m) => m.command === c.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={allOnOrder}
              aria-label={`${c.label} — ${c.blurb}. Applies to whole party; Shift for selected companion only.`}
              title={`${c.blurb} (${c.keyHint} = whole party, Shift+click = selected only)`}
              onClick={(e) => onCommand(c.id, e.shiftKey ? 'selected' : 'all')}
            >
              {c.label}<small>{c.keyHint}</small>
            </button>
          );
        })}
      </div>
      <p className="sleeves-party-hint">
        Orders apply to the whole party — Shift+click for {selected ? selected.name : 'the selected companion'} only.
      </p>
    </div>
  );
}
