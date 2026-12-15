import React from 'react';
import {
  CHEATS, accountPrepDescriptor, isCheatUnlocked, ownerPanelDescriptor,
} from '../game/ranksCheats';
import { saveTierStatus } from '../game/cloudSaveBridge';

interface Props {
  unlockedAchievementIds: readonly string[];
  activeCheatIds: readonly string[];
  cheatAssisted: boolean;
  onToggleCheat: (cheatId: string) => void;
}

/**
 * Account/ranks + achievement-unlocked cheats + owner panel.
 * No account is connected: rank fails closed to guest (offline story
 * needs no account) and the owner panel stays hidden for everyone else.
 * Mirrors the 3D game's System panel section.
 */
export const RanksCheatsPanel: React.FC<Props> = ({
  unlockedAchievementIds, activeCheatIds, cheatAssisted, onToggleCheat,
}) => {
  const account = accountPrepDescriptor();
  const ownerPanel = ownerPanelDescriptor(account.rank);
  return (
    <div className="mt-5">
      <h3 className="sleeves-heading">Account &amp; Ranks</h3>
      <p className="sleeves-note mt-2" role="status">{account.label}</p>
      <p className="sleeves-note mt-2" role="status">
        {saveTierStatus({ mode: 'offline' }).label}{' '}
        {saveTierStatus({ mode: 'online' }).label}
      </p>
      <p className="sleeves-note mt-2">
        Ranks (owner &gt; admin &gt; moderator &gt; VIP &gt; player &gt; guest) will come from
        SmartHub permissions via the Sanctuary shared account, validated by the server —
        this device never grants itself a rank. VIP is cosmetic/quality-of-life only,
        with early access to flagged cosmetic/QoL cheats and features. Moderators/admins
        can help players and gift in-game scrap credits only — capped, cooled down and
        audit-logged; scrap credits never convert to paid/unified balance.
      </p>
      <h3 className="sleeves-heading mt-5">Cheats (achievement-unlocked)</h3>
      <p className="sleeves-note mt-2">
        Fun cheats unlocked by achievements, always labelled CHEAT. Vehicles and guns exist
        only as cheats here — never canon rewards — and are free-roam only (off in
        ranked/PvP/story-critical play). Using any cheat flags the session cheat-assisted
        and pauses achievements/leaderboards. Cheats marked VIP EARLY ACCESS are
        cosmetic/QoL only and open early for server-validated VIP-or-above; everyone
        else earns them by achievement.
      </p>
      {cheatAssisted && (
        <p className="sleeves-note mt-2" role="status">
          CHEAT-ASSISTED SESSION — achievements/leaderboards paused
        </p>
      )}
      <ul className="mt-3 space-y-2">
        {CHEATS.map((cheat) => {
          const unlocked = isCheatUnlocked(cheat.id, [...unlockedAchievementIds]);
          const active = activeCheatIds.includes(cheat.id);
          return (
            <li key={cheat.id} className="sleeves-row">
              <span>
                <strong>{cheat.label}</strong>
                <span className="block text-xs opacity-80">
                  {cheat.vipEarlyAccess ? 'VIP EARLY ACCESS (cosmetic/QoL) · ' : ''}
                  {unlocked ? cheat.desc
                    : `Locked — unlock: achievement ${cheat.unlockAnyOf.join(' / ')}`
                      + (cheat.vipEarlyAccess ? ', or server-validated VIP early access' : '')}
                </span>
              </span>
              <button
                type="button"
                className="sleeves-chip"
                disabled={!unlocked}
                aria-pressed={active}
                onClick={() => onToggleCheat(cheat.id)}
              >
                {active ? 'ON' : 'OFF'}
              </button>
            </li>
          );
        })}
      </ul>
      {ownerPanel.visible && (
        <section aria-labelledby="owner-panel-title" className="mt-5">
          <h3 id="owner-panel-title" className="sleeves-heading">OWNER PANEL</h3>
          <p className="sleeves-note mt-2">
            Owner only. Rank grants and moderation are audit-logged; the
            server/auth-service is the authority that persists them.
          </p>
          <p className="sleeves-note mt-2">{ownerPanel.actions.join(' · ')}</p>
        </section>
      )}
    </div>
  );
};
