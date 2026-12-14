import React, { useRef, useState } from 'react';
import { Home, LogOut, Plus, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import {
  GUILD_BANNERS, GUILD_NAME_MAX, GUILD_TAG_MAX, MAX_FRIENDS,
  addFriend, createGuild, guildBanner, joinGuild, leaveGuild,
  removeFriend, setGuildBanner,
  type GuildContribution, type GuildSocialResult, type GuildSocialState,
} from '../game/guildSocial';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

type SocialTab = 'guild' | 'friends';

const TABS: { id: SocialTab; label: string }[] = [
  { id: 'guild', label: 'Guild' },
  { id: 'friends', label: 'Friends' },
];

interface GuildSocialProps {
  state: GuildSocialState;
  /** Local player's display name for the roster (this device only). */
  playerName: string;
  /** e.g. "Wind Sleeve"; Cipher is labelled as ally, never a domain. */
  playerIdentityLabel: string;
  contribution: GuildContribution;
  /** Persist + apply a change; returns false if storage refused the write. */
  onChange: (next: GuildSocialState) => boolean;
  onClose: () => void;
}

function formatJoined(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) || d.getTime() === 0
    ? 'date unknown'
    : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

/**
 * Guild/clan + friends shell in the Unity presentation style, following
 * the Records panel's dialog/tab semantics. Display-only and local:
 * no server, no presence, no invented online members, and guild level
 * (derived from existing records) grants no rewards, currency or stats.
 * All motion is static text/layout, so reduced-motion needs no extra path.
 */
export const GuildSocial: React.FC<GuildSocialProps> = ({
  state, playerName, playerIdentityLabel, contribution, onChange, onClose,
}) => {
  const [tab, setTab] = useState<SocialTab>('guild');
  const [notice, setNotice] = useState('');
  const [createName, setCreateName] = useState('');
  const [createTag, setCreateTag] = useState('');
  const [createBanner, setCreateBanner] = useState(GUILD_BANNERS[0].id);
  const [joinName, setJoinName] = useState('');
  const [joinTag, setJoinTag] = useState('');
  const [joinBanner, setJoinBanner] = useState(GUILD_BANNERS[0].id);
  const [friendName, setFriendName] = useState('');
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose });

  const guild = state.guild;
  const banner = guild ? guildBanner(guild.bannerId) : null;

  const apply = (result: GuildSocialResult, success: string): boolean => {
    if (result.error) {
      setNotice(result.error);
      return false;
    }
    const persisted = onChange(result.state);
    setNotice(persisted
      ? success
      : `${success} (Storage unavailable, so this may not persist on this device.)`);
    return true;
  };

  const bannerSelect = (
    id: string,
    label: string,
    value: string,
    onSelect: (bannerId: string) => void,
  ) => (
    <span className="sleeves-guild-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onSelect(e.target.value)}
        className="sleeves-select"
      >
        {GUILD_BANNERS.map((b) => (
          <option key={b.id} value={b.id}>{b.glyph} {b.label}</option>
        ))}
      </select>
    </span>
  );

  return (
    <div className="sleeves-panel-backdrop sleeves-arena-backdrop">
      <UnityBackground context="arena" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guild-social-title"
        aria-describedby="guild-social-shell-note"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Guild &amp; Friends • Local Shell — This Device Only</div>
            <h2 id="guild-social-title" className="sleeves-heading mt-1">Guild &amp; Friends</h2>
            <p id="guild-social-shell-note" className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-300">
              A display-only shell: there is no server, account or online roster yet.
              Creating or joining a guild and adding friends only records names on this
              device — nobody is contacted, invited or shown as online, and guild level
              grants no rewards, currency or stats.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-autofocus
            className="sleeves-chip inline-flex items-center gap-1.5"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> Menu
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Guild and friends sections">
          {TABS.map((tabDef, index) => (
            <button
              key={tabDef.id}
              type="button"
              role="tab"
              id={`guild-social-tab-${tabDef.id}`}
              aria-selected={tab === tabDef.id}
              aria-controls={`guild-social-panel-${tabDef.id}`}
              tabIndex={tab === tabDef.id ? 0 : -1}
              onKeyDown={(event) => {
                let next: number | null = null;
                if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
                else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
                else if (event.key === 'Home') next = 0;
                else if (event.key === 'End') next = TABS.length - 1;
                if (next === null) return;
                event.preventDefault();
                setTab(TABS[next].id);
                panelRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
              }}
              onClick={() => setTab(tabDef.id)}
              className={`sleeves-chip ${tab === tabDef.id ? 'sleeves-chip-active' : ''}`}
            >
              {tabDef.label}
              {tabDef.id === 'friends' && state.friends.length > 0 ? ` (${state.friends.length})` : ''}
            </button>
          ))}
        </div>

        {notice && (
          <p className="mt-3 text-xs text-cyan-200" role="status" aria-live="polite">
            {notice}
          </p>
        )}

        {tab === 'guild' && (
          <section
            role="tabpanel"
            id="guild-social-panel-guild"
            aria-labelledby="guild-social-tab-guild"
            className="mt-4"
          >
            {guild && banner ? (
              <>
                <div className="sleeves-guild-banner" style={{ background: banner.background }}>
                  <span className="sleeves-guild-banner-glyph" aria-hidden="true">{banner.glyph}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold text-white">
                      [{guild.tag}] {guild.name}
                    </span>
                    <span className="block text-xs text-zinc-200">
                      {banner.label} banner · {guild.role === 'founder' ? 'Founder (created here)' : 'Member (joined here)'}
                      {' '}· since {formatJoined(guild.joinedAt)} · local shell, not registered online
                    </span>
                  </span>
                  <span className="sleeves-arena-points">Guild level {contribution.level}</span>
                </div>

                <div className="mt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-zinc-300">
                    <span>
                      Contribution {contribution.points} pts — derived from your records on
                      this device, display only.
                    </span>
                    <span>
                      {contribution.nextLevelAt === null
                        ? 'Highest display level reached.'
                        : `${contribution.nextLevelAt - contribution.points} pts to level ${contribution.level + 1}.`}
                    </span>
                  </div>
                  <div
                    className="sleeves-guild-progress"
                    role="progressbar"
                    aria-label={`Guild level ${contribution.level} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(contribution.progress * 100)}
                    aria-valuetext={contribution.nextLevelAt === null
                      ? `Level ${contribution.level}, highest display level`
                      : `${contribution.points} of ${contribution.nextLevelAt} contribution points to level ${contribution.level + 1}`}
                  >
                    <span style={{ width: `${Math.round(contribution.progress * 100)}%` }} />
                  </div>
                  <ul className="sleeves-records-list">
                    {contribution.breakdown.map((row) => (
                      <li key={row.id} className={`sleeves-row ${row.points > 0 ? 'sleeves-row-done' : 'sleeves-records-empty-row'}`}>
                        <Shield className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                        <span className="min-w-0 flex-1 text-sm text-white">{row.label}</span>
                        <span className="sleeves-arena-points">{row.points} pts</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <h3 className="sleeves-kicker mt-5">Roster — this device</h3>
                <ul className="sleeves-records-list">
                  <li className="sleeves-row sleeves-row-done">
                    <Users className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-white">
                        [{guild.tag}] {playerName} (you)
                      </span>
                      <span className="block text-xs text-zinc-300">
                        {playerIdentityLabel} · {guild.role} · local player on this device
                      </span>
                    </span>
                    <span className="sleeves-arena-points">{contribution.points} pts</span>
                  </li>
                </ul>
                <p className="sleeves-records-empty" role="status">
                  No other members on this device. The online roster is not connected yet —
                  this empty state is the honest demo state, so no fake online players are shown.
                </p>

                <div className="mt-4 flex flex-wrap items-end gap-2">
                  {bannerSelect('guild-banner-change', 'Change banner', guild.bannerId, (bannerId) => {
                    apply(setGuildBanner(state, bannerId), `Banner changed to ${guildBanner(bannerId).label}.`);
                  })}
                  <button
                    type="button"
                    className="sleeves-chip inline-flex items-center gap-1.5"
                    onClick={() => {
                      if (window.confirm(`Leave [${guild.tag}] ${guild.name}? This only removes the local membership label on this device.`)) {
                        apply(leaveGuild(state), `Left [${guild.tag}] ${guild.name} on this device.`);
                      }
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Leave guild
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="sleeves-records-empty" role="status">
                  You are not in a guild on this device. Create one, or join by name and tag —
                  both are recorded locally only and are not checked against any server.
                  Guild level will be derived from your Arena, Boss Rush, achievement,
                  prestige, story-level and daily records (currently level {contribution.level},{' '}
                  {contribution.points} contribution pts) and grants nothing.
                </p>

                <form
                  className="sleeves-guild-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (apply(
                      createGuild(state, { name: createName, tag: createTag, bannerId: createBanner }),
                      'Guild created on this device. You are its founder in this local shell.',
                    )) {
                      setCreateName('');
                      setCreateTag('');
                    }
                  }}
                >
                  <h3 className="sleeves-kicker">Create a local guild</h3>
                  <div className="sleeves-guild-fields">
                    <span className="sleeves-guild-field">
                      <label htmlFor="guild-create-name">Guild name</label>
                      <input
                        id="guild-create-name"
                        type="text"
                        value={createName}
                        maxLength={GUILD_NAME_MAX}
                        autoComplete="off"
                        placeholder="e.g. Sleevebound Circuit"
                        onChange={(e) => setCreateName(e.target.value)}
                        className="sleeves-text-input"
                      />
                    </span>
                    <span className="sleeves-guild-field sleeves-guild-field-tag">
                      <label htmlFor="guild-create-tag">Tag (2–{GUILD_TAG_MAX})</label>
                      <input
                        id="guild-create-tag"
                        type="text"
                        value={createTag}
                        maxLength={GUILD_TAG_MAX}
                        autoComplete="off"
                        placeholder="SBC"
                        onChange={(e) => setCreateTag(e.target.value.toUpperCase())}
                        className="sleeves-text-input"
                      />
                    </span>
                    {bannerSelect('guild-create-banner', 'Banner', createBanner, setCreateBanner)}
                    <button type="submit" className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5">
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Create guild
                    </button>
                  </div>
                </form>

                <form
                  className="sleeves-guild-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (apply(
                      joinGuild(state, { name: joinName, tag: joinTag, bannerId: joinBanner }),
                      'Joined locally on this device. No server verified this guild.',
                    )) {
                      setJoinName('');
                      setJoinTag('');
                    }
                  }}
                >
                  <h3 className="sleeves-kicker">Join by name &amp; tag (local only)</h3>
                  <div className="sleeves-guild-fields">
                    <span className="sleeves-guild-field">
                      <label htmlFor="guild-join-name">Guild name</label>
                      <input
                        id="guild-join-name"
                        type="text"
                        value={joinName}
                        maxLength={GUILD_NAME_MAX}
                        autoComplete="off"
                        placeholder="Guild to join"
                        onChange={(e) => setJoinName(e.target.value)}
                        className="sleeves-text-input"
                      />
                    </span>
                    <span className="sleeves-guild-field sleeves-guild-field-tag">
                      <label htmlFor="guild-join-tag">Tag (2–{GUILD_TAG_MAX})</label>
                      <input
                        id="guild-join-tag"
                        type="text"
                        value={joinTag}
                        maxLength={GUILD_TAG_MAX}
                        autoComplete="off"
                        placeholder="TAG"
                        onChange={(e) => setJoinTag(e.target.value.toUpperCase())}
                        className="sleeves-text-input"
                      />
                    </span>
                    {bannerSelect('guild-join-banner', 'Banner', joinBanner, setJoinBanner)}
                    <button type="submit" className="sleeves-chip inline-flex items-center gap-1.5">
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" /> Join locally
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        )}

        {tab === 'friends' && (
          <section
            role="tabpanel"
            id="guild-social-panel-friends"
            aria-labelledby="guild-social-tab-friends"
            className="mt-4"
          >
            <form
              className="sleeves-guild-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (apply(addFriend(state, friendName), 'Friend added to your local list. Nobody was contacted or invited.')) {
                  setFriendName('');
                }
              }}
            >
              <h3 className="sleeves-kicker">Add a friend (local list only)</h3>
              <div className="sleeves-guild-fields">
                <span className="sleeves-guild-field">
                  <label htmlFor="friend-add-name">Friend name</label>
                  <input
                    id="friend-add-name"
                    type="text"
                    value={friendName}
                    maxLength={28}
                    autoComplete="off"
                    placeholder="Name to remember"
                    onChange={(e) => setFriendName(e.target.value)}
                    className="sleeves-text-input"
                  />
                </span>
                <button type="submit" className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" /> Add friend
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
                Adding a name does not look up an account or send an invite. Up to {MAX_FRIENDS}{' '}
                names are kept on this device and travel with Export save.
              </p>
            </form>

            {state.friends.length === 0 ? (
              <p className="sleeves-records-empty" role="status">
                No friends on this device yet. Add a name above — their status will stay
                “unknown” until a real online service exists.
              </p>
            ) : (
              <ul className="sleeves-records-list">
                {state.friends.map((friend) => (
                  <li key={friend.id} className="sleeves-row">
                    <Users className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-white">{friend.name}</span>
                      <span className="block text-xs text-zinc-300">
                        Status unknown — offline shell, not connected · added {formatJoined(friend.addedAt)}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="sleeves-chip inline-flex items-center gap-1.5"
                      aria-label={`Remove friend ${friend.name} from this device`}
                      onClick={() => apply(removeFriend(state, friend.id), `${friend.name} removed from your local friends list.`)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <p className="mt-4 text-[11px] leading-relaxed text-zinc-400">
          Guild and friends travel with Export save from the main menu. The four Sleeve
          domains stay Wind, Water, Earth and Fire — Cipher is a distinct ally, not a
          domain — and nothing here changes gameplay.
        </p>
      </div>
    </div>
  );
};
