import React, { useEffect, useRef, useState } from 'react';
import { Home, LogOut, Plus, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import {
  GUILD_BANNERS, GUILD_NAME_MAX, GUILD_TAG_MAX, MAX_FRIENDS,
  addFriend, createGuild, guildBanner, joinGuild, leaveGuild,
  removeFriend, setGuildBanner,
  type GuildContribution, type GuildSocialCommitStatus, type GuildSocialResult, type GuildSocialState,
} from '../game/guildSocial';
import {
  GIFT_CATALOGUE, MAX_MESSAGE_CHARS, claimDailyQuest, deleteMessageDraft,
  inviteParty, markNoticeRead, queueGiftIntent, removeGiftIntent, saveMessageDraft,
  sendGift, sendMessage, socialDailyView, togglePartyPlan,
  type SocialDailyCommitStatus, type SocialDailyResult, type SocialDailyState,
} from '../game/socialDaily';
import {
  PeerPartyHost, acceptPeerInvite, claimPeerGift, commitPeerGiftInboxChange,
  loadPeerGiftInbox, receivePeerGift,
  type PeerGiftInbox, type PeerPartyGuest, type PeerPartyView,
} from '../game/peerCoop';
import { peerGiftDeedScope, recordWorldDeedToStorage } from '../game/moralityWorldEvents';
import type { RemotePartyUpdate } from '../game/remoteOperatives';
import type { PeerElement } from '../game/peerCoop';
import {
  filterChatForViewer, isBlocked, isMuted, loadSocialSafety, queueReport,
  saveSocialSafety, socialSafetyView, toggleBlock, toggleMute,
  type AgeBand, type SocialSafetyState,
} from '../game/socialSafety';
import type { DailyLoginState } from '../game/dailyLogin';
import { DailyLoginPanel } from './DailyLogin';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

type SocialTab = 'guild' | 'friends' | 'party' | 'messages' | 'notices' | 'gifts' | 'daily';

const TABS: { id: SocialTab; label: string }[] = [
  { id: 'guild', label: 'Guild' },
  { id: 'friends', label: 'Friends' },
  { id: 'party', label: 'Party' },
  { id: 'messages', label: 'Messages' },
  { id: 'notices', label: 'Notices' },
  { id: 'gifts', label: 'Gifts' },
  { id: 'daily', label: 'Daily' },
];

interface GuildSocialProps {
  state: GuildSocialState;
  /** Local player's display name for the roster (this device only). */
  playerName: string;
  /** e.g. "Wind Sleeve"; Cipher is labelled as ally, never a domain. */
  playerIdentityLabel: string;
  contribution: GuildContribution;
  /** Transactional commit; 'stale'/'write-failed' apply nothing. */
  onChange: (next: GuildSocialState) => GuildSocialCommitStatus;
  /** Party plan / drafts / notices / gift queue / daily quests (local shell). */
  socialDaily: SocialDailyState;
  /** Transactional commit; 'stale'/'write-failed' apply nothing. */
  onSocialDailyChange: (next: SocialDailyState) => SocialDailyCommitStatus;
  dailyLogin: DailyLoginState;
  onClaimDailyLogin: () => void;
  dailyLoginNotice: string;
  onClose: () => void;
  /** Invited peer-party view/safety for remote-operative markers. */
  onPeerPartyChange?: (update: RemotePartyUpdate) => void;
  /** Local story-mode presence to send to the invited party (or null). */
  getLocalPresence?: () => {
    x: number; y: number; z: number; heading: number;
    element: PeerElement | null;
  } | null;
}

function formatJoined(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) || d.getTime() === 0
    ? 'date unknown'
    : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

/**
 * Peer-party session, held at module scope so closing the Guild panel
 * (menu-only UI) does not drop the connection: the party stays joined
 * while Story mode renders invited members' presence markers, and the
 * 5/s presence pump (under the host's 10/s cap) keeps running. Leave
 * is explicit (button below) and closes the WebRTC channel. Presence
 * is rendering-only — not authoritative world sim (see docs/ONLINE.md).
 */
interface PeerSession {
  host: PeerPartyHost | null;
  guest: PeerPartyGuest | null;
  view: PeerPartyView | null;
  inviteCode: string;
  answerCode: string;
  safety: SocialSafetyState;
  bridge: {
    onPeerPartyChange?: (update: RemotePartyUpdate) => void;
    getLocalPresence?: GuildSocialProps['getLocalPresence'];
  };
  pump: number | null;
}
const peerSession: PeerSession = {
  host: null, guest: null, view: null, inviteCode: '', answerCode: '',
  safety: loadSocialSafety(), bridge: {}, pump: null,
};
function reportPeerParty(): void {
  peerSession.bridge.onPeerPartyChange?.({
    view: peerSession.view,
    selfId: peerSession.host ? 'host' : peerSession.guest?.you ?? null,
    safety: peerSession.safety,
    invitedParty: Boolean(peerSession.host || peerSession.guest),
  });
}
function ensurePresencePump(): void {
  if (peerSession.pump !== null || typeof window === 'undefined') return;
  peerSession.pump = window.setInterval(() => {
    const { host, guest } = peerSession;
    if (!host && !guest) return;
    // Nobody to tell yet: hosting alone / not yet welcomed by the host.
    if (host && host.view().members.length < 2) return;
    if (guest && !guest.party) return;
    const presence = peerSession.bridge.getLocalPresence?.() ?? null;
    if (presence) {
      if (host) host.localIntent({ version: 1, type: 'presence', ...presence });
      else guest?.presence(presence);
    }
    if (host) peerSession.view = host.view();
    else if (guest) peerSession.view = guest.party;
    reportPeerParty();
  }, 200);
}
function stopPresencePump(): void {
  if (peerSession.pump !== null && typeof window !== 'undefined') {
    window.clearInterval(peerSession.pump);
  }
  peerSession.pump = null;
}

/**
 * Peer-hosted party: real WebRTC connection to a host player via
 * manual invite/answer codes (no server, no account). Host is
 * authoritative for roster/chat/gifts; ranked and account social stay
 * closed until Sanctuary/SmartHub verification exists.
 */
const PeerPartyPanel: React.FC<{
  playerName: string;
  onPeerPartyChange?: GuildSocialProps['onPeerPartyChange'];
  getLocalPresence?: GuildSocialProps['getLocalPresence'];
}> = ({ playerName, onPeerPartyChange, getLocalPresence }) => {
  const [host, setHostState] = useState<PeerPartyHost | null>(peerSession.host);
  const [guest, setGuestState] = useState<PeerPartyGuest | null>(peerSession.guest);
  const [view, setViewState] = useState<PeerPartyView | null>(peerSession.view);
  const [inviteCode, setInviteCodeState] = useState(peerSession.inviteCode);
  const [answerCode, setAnswerCodeState] = useState(peerSession.answerCode);
  const [paste, setPaste] = useState('');
  const [chatText, setChatText] = useState('');
  const [giftId, setGiftId] = useState(GIFT_CATALOGUE[0].id);
  const [notice, setNotice] = useState('');
  const [inbox, setInbox] = useState<PeerGiftInbox>(() => loadPeerGiftInbox());
  const [safety, setSafety] = useState<SocialSafetyState>(peerSession.safety);
  const setHost = (next: PeerPartyHost | null) => {
    peerSession.host = next; setHostState(next);
  };
  const setGuest = (next: PeerPartyGuest | null) => {
    peerSession.guest = next; setGuestState(next);
  };
  const setView = (next: PeerPartyView | null) => {
    peerSession.view = next; setViewState(next); reportPeerParty();
  };
  const setInviteCode = (next: string) => {
    peerSession.inviteCode = next; setInviteCodeState(next);
  };
  const setAnswerCode = (next: string) => {
    peerSession.answerCode = next; setAnswerCodeState(next);
  };
  useEffect(() => {
    peerSession.bridge = { onPeerPartyChange, getLocalPresence };
    reportPeerParty();
  }, [onPeerPartyChange, getLocalPresence]);
  const applySafety = (next: SocialSafetyState, message: string) => {
    peerSession.safety = next;
    setSafety(next);
    reportPeerParty(); // blocking removes their marker immediately
    setNotice(saveSocialSafety(next) ? message
      : `${message} (Could not save on this device — applies this session only.)`);
  };
  const leaveParty = () => {
    peerSession.host?.close();
    peerSession.guest?.close();
    stopPresencePump();
    setHost(null); setGuest(null); setInviteCode(''); setAnswerCode('');
    setView(null);
    setNotice('You left the peer party on this device. Remote markers are cleared.');
  };
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);

  // Morality deed from a host-confirmed peer gift only (entry id is
  // the exactly-once scope; malformed ids fail closed). Queued gift
  // intents in the local shell below are unsent and record nothing.
  const recordGiftDeed = (eventId: 'peer-gift-given' | 'peer-gift-received', entryId: string) => {
    const scope = peerGiftDeedScope(entryId);
    if (!scope) return;
    recordWorldDeedToStorage(
      typeof localStorage !== 'undefined' ? localStorage : null, eventId, scope);
  };
  const wireHost = (next: PeerPartyHost) => {
    next.onChange = (party) => { setView(party); };
    next.onGift = (entry) => {
      const stored = loadPeerGiftInbox();
      const result = receivePeerGift(stored, entry);
      if (result.ok && !result.duplicate) {
        const commit = commitPeerGiftInboxChange({ base: stored, next: result.inbox });
        setInbox(commit.state);
        if (commit.status === 'saved') {
          recordGiftDeed('peer-gift-received', entry.id);
          setNotice(`${entry.fromName} sent you ${entry.giftName} (display only, kept on this device).`);
        } else {
          setNotice(`${entry.fromName} sent you ${entry.giftName}, but it could not be kept on this device (storage unavailable).`);
        }
        return;
      }
      setNotice(`${entry.fromName} sent you ${entry.giftName} (display only, kept on this device).`);
    };
    setHost(next); setView(next.view()); ensurePresencePump();
  };
  const startHost = async () => {
    try {
      const next = new PeerPartyHost({ hostName: playerName, safety });
      wireHost(next);
      setInviteCode(await next.createInvite());
      setNotice('You are hosting. Send the invite code to a friend, then paste their answer code.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Hosting failed.'); }
  };
  const acceptAnswer = async () => {
    if (!host) return;
    const result = await host.acceptAnswer(paste);
    setNotice(result.ok ? 'Connecting your friend…' : 'That answer code was not valid.');
    if (result.ok) { setPaste(''); host.checkpointToGuests(); }
  };
  const join = async () => {
    try {
      const result = await acceptPeerInvite(paste, { name: playerName, safety });
      if (!result.ok) { setNotice('That invite code was not valid.'); return; }
      result.guest.onChange = () => { setView(result.guest.party); setInbox(result.guest.inbox); bump(); };
      result.guest.onGiftSent = (entryId) => recordGiftDeed('peer-gift-given', entryId);
      result.guest.onGiftReceived = (entry) => recordGiftDeed('peer-gift-received', entry.id);
      setGuest(result.guest); setAnswerCode(result.answerCode); setPaste('');
      ensurePresencePump(); reportPeerParty();
      setNotice('Send the answer code back to the host. You join once they connect you.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Joining failed.'); }
  };
  const promote = async () => {
    if (!guest?.checkpoint) return;
    const result = PeerPartyHost.fromMigration(guest.checkpoint, { hostName: playerName, safety });
    if (!result.ok) { setNotice('No checkpoint to take over from.'); return; }
    setGuest(null); wireHost(result.host);
    setInviteCode(await result.host.createInvite());
    setNotice(`You took over hosting (epoch ${result.epoch}). ${result.note}`);
  };
  const sendChat = () => {
    if (!chatText.trim()) return;
    if (host) host.localIntent({ version: 1, type: 'chat', text: chatText });
    else guest?.chat(chatText);
    setChatText('');
    if (host) host.checkpointToGuests();
  };
  const sendGift = (toId: string) => {
    if (host) {
      const result = host.localIntent({ version: 1, type: 'gift', toId, giftId });
      if (result.ok && result.entryId) recordGiftDeed('peer-gift-given', result.entryId);
      setNotice(result.ok ? 'Display gift sent (no credits, Shards or paid balance move).'
        : `Gift refused: ${result.reason}`);
    } else if (guest) guest.gift(toId, giftId);
  };
  const myId = host ? 'host' : guest?.you;
  return (
    <div className="mt-4">
      <h4 className="sleeves-kicker">Peer party — direct connection, no server</h4>
      <p className="mt-2 text-[11px] sleeves-hud-muted">
        Host on this device and share an invite code, or join with one. The host
        is authoritative for the roster, chat and gifts. Ranked and account
        social stay closed until Sanctuary/SmartHub verification exists.
      </p>
      <p className="mt-2 text-[11px] sleeves-hud-muted">{socialSafetyView(safety).note}
        {' '}Voice/video calls are off (TURN not configured); reports queue on this
        device only and are not sent.</p>
      <p className="mt-2 text-[11px] sleeves-hud-muted">
        In Story mode, invited party members appear as element-coloured
        presence markers (smoothed, nearby only; blocked players never
        appear). Presence only — not shared combat, loot or saves. The
        party stays connected when you close this panel; use Leave to
        disconnect.
      </p>
      <label className="mt-2 block text-xs sleeves-hud-soft">
        Age band (unknown = minor-safe)
        <select aria-label="Age band" className="sleeves-select ml-2" value={safety.ageBand}
          onChange={(e) => applySafety(
            { ...safety, ageBand: e.target.value as AgeBand },
            'Age band saved on this device. It is not verified by an account service.')}>
          <option value="unknown">Unknown / prefer not to say</option>
          <option value="minor">Under 18</option>
          <option value="adult">18 or over</option>
        </select>
      </label>
      {notice && <p className="sleeves-records-empty" role="status">{notice}</p>}
      {guest?.notice && <p className="sleeves-records-empty" role="status">{guest.notice}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="sleeves-chip" onClick={() => void startHost()}>
          Host peer party
        </button>
        {guest?.checkpoint && !host && (
          <button type="button" className="sleeves-chip" onClick={() => void promote()}>
            Host dropped — take over party
          </button>
        )}
        {(host || guest) && (
          <button type="button" className="sleeves-chip" onClick={leaveParty}>
            Leave peer party
          </button>
        )}
      </div>
      {inviteCode && (
        <label className="mt-3 block text-xs sleeves-hud-soft">
          Invite code — send to your friend
          <textarea className="sleeves-text-input mt-1 w-full" readOnly rows={3} value={inviteCode} />
        </label>
      )}
      {answerCode && (
        <label className="mt-3 block text-xs sleeves-hud-soft">
          Answer code — send back to the host
          <textarea className="sleeves-text-input mt-1 w-full" readOnly rows={3} value={answerCode} />
        </label>
      )}
      <label className="mt-3 block text-xs sleeves-hud-soft">
        {host ? 'Paste their answer code' : 'Paste an invite code'}
        <textarea className="sleeves-text-input mt-1 w-full" rows={3} value={paste}
          onChange={(e) => setPaste(e.target.value)} autoComplete="off" />
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        {host
          ? <button type="button" className="sleeves-chip" onClick={() => void acceptAnswer()}>Connect friend</button>
          : <button type="button" className="sleeves-chip" onClick={() => void join()}>Create answer code</button>}
      </div>
      {view && (
        <>
          <p className="mt-3 text-xs sleeves-hud-soft">
            Party {view.code} · epoch {view.epoch} · {view.members.length}/{view.maxMembers} connected
          </p>
          <ul className="sleeves-records-list">
            {view.members.map((member) => (
              <li key={member.id} className="sleeves-row">
                <Users className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold sleeves-hud-text">
                    {member.name}{member.host ? ' · HOST' : ''}{member.id === myId ? ' · YOU' : ''}
                  </span>
                  <span className="block text-xs sleeves-hud-soft">
                    {member.connected ? 'Connected' : 'Disconnected'} · {member.ready ? 'Ready ✓' : 'Not ready'}
                    {member.presence ? ` · ${member.presence.element ?? 'no element'} presence` : ''}
                  </span>
                </span>
                {member.id !== myId && (
                  <>
                    <button type="button" className="sleeves-chip" onClick={() => sendGift(member.id)}>
                      Send gift
                    </button>
                    <button type="button" className="sleeves-chip" aria-pressed={isMuted(safety, member.name)}
                      onClick={() => { const r = toggleMute(safety, member.name); applySafety(r.state, r.message); }}>
                      {isMuted(safety, member.name) ? 'Unmute' : 'Mute'}
                    </button>
                    <button type="button" className="sleeves-chip" aria-pressed={isBlocked(safety, member.name)}
                      onClick={() => { const r = toggleBlock(safety, member.name); applySafety(r.state, r.message); }}>
                      {isBlocked(safety, member.name) ? 'Unblock' : 'Block'}
                    </button>
                    <button type="button" className="sleeves-chip"
                      onClick={() => { const r = queueReport(safety, { subjectName: member.name, reason: 'harassment' }); applySafety(r.state, r.message); }}>
                      Report
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="sleeves-chip"
              onClick={() => { if (host) host.localIntent({ version: 1, type: 'ready', ready: true }); else guest?.setReady(true); }}>
              Ready
            </button>
            <select aria-label="Display gift" className="sleeves-select" value={giftId}
              onChange={(e) => setGiftId(e.target.value)}>
              {GIFT_CATALOGUE.map((gift) => (
                <option key={gift.id} value={gift.id}>{gift.glyph} {gift.name}</option>
              ))}
            </select>
          </div>
          <ul className="sleeves-records-list mt-3" aria-label="Party chat">
            {filterChatForViewer(view.chat, safety).slice(-8).map((line) => (
              <li key={line.id} className="sleeves-row">
                <span className="text-sm sleeves-hud-text"><strong>{line.fromName}:</strong> {line.text}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            <input aria-label="Party chat message" className="sleeves-text-input" value={chatText}
              maxLength={280} autoComplete="off" placeholder="Message your party"
              onChange={(e) => setChatText(e.target.value)} />
            <button type="button" className="sleeves-chip" onClick={sendChat}>Send to party</button>
          </div>
        </>
      )}
      {inbox.entries.length > 0 && (
        <>
          <p className="mt-3 text-xs sleeves-hud-soft">Peer gifts kept on this device</p>
          <ul className="sleeves-records-list">
            {inbox.entries.map((entry) => (
              <li key={entry.id} className="sleeves-row">
                <span className="min-w-0 flex-1 text-sm sleeves-hud-text">
                  <strong>{entry.fromName}</strong> · {entry.giftName}
                </span>
                {entry.claimed
                  ? <span className="text-xs sleeves-hud-soft">Kept ✓</span>
                  : (
                    <button type="button" className="sleeves-chip" onClick={() => {
                      const result = claimPeerGift(inbox, entry.id);
                      if (!result.ok) return;
                      let commit = commitPeerGiftInboxChange({ base: inbox, next: result.inbox });
                      if (commit.status === 'stale') {
                        const replayed = claimPeerGift(commit.state, entry.id);
                        commit = replayed.ok
                          ? commitPeerGiftInboxChange({ base: commit.state, next: replayed.inbox })
                          : { status: 'saved', state: commit.state };
                      }
                      setInbox(commit.state);
                      if (commit.status !== 'saved') {
                        setNotice('That gift could not be kept on this device (storage unavailable) — try again.');
                      }
                    }}>Keep gift</button>
                  )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

/**
 * Guild/clan + friends shell in the Unity presentation style, following
 * the Records panel's dialog/tab semantics. Display-only and local:
 * no server, no presence, no invented online members, and guild level
 * (derived from existing records) grants no rewards, currency or stats.
 * All motion is static text/layout, so reduced-motion needs no extra path.
 */
export const GuildSocial: React.FC<GuildSocialProps> = ({
  state, playerName, playerIdentityLabel, contribution, onChange,
  socialDaily, onSocialDailyChange, dailyLogin, onClaimDailyLogin,
  dailyLoginNotice, onClose, onPeerPartyChange, getLocalPresence,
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
  const [draftTo, setDraftTo] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [giftTo, setGiftTo] = useState('');
  const [giftId, setGiftId] = useState(GIFT_CATALOGUE[0].id);
  const friendNames = state.friends.map((f) => f.name);
  const socialView = socialDailyView(socialDaily, { friendNames, playerName });
  const applySocial = (result: SocialDailyResult): boolean => {
    if (!result.ok) { setNotice(result.message); return false; }
    const status = onSocialDailyChange(result.state);
    if (status === 'saved') { setNotice(result.message); return true; }
    setNotice(status === 'stale'
      ? 'Another tab or window changed your party plan, drafts, notices, gift queue or daily quests, so this was not applied and nothing was overwritten. The list has been refreshed — please try again.'
      : 'Storage unavailable, so that change was not saved or applied. Free up space or leave private mode, then try again.');
    return false;
  };
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose });

  const guild = state.guild;
  const banner = guild ? guildBanner(guild.bannerId) : null;

  const apply = (result: GuildSocialResult, success: string): boolean => {
    if (result.error) {
      setNotice(result.error);
      return false;
    }
    const status = onChange(result.state);
    if (status === 'saved') { setNotice(success); return true; }
    setNotice(status === 'stale'
      ? 'Another tab or window changed your guild/friends list, so this was not applied and nothing was overwritten. The list has been refreshed — please try again.'
      : 'Storage unavailable, so that change was not saved or applied. Free up space or leave private mode, then try again.');
    return false;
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
            <div className="sleeves-kicker">Guild, Friends, Party, Messages, Notices, Gifts &amp; Daily • Local Shell — This Device Only</div>
            <h2 id="guild-social-title" className="sleeves-heading mt-1">Guild &amp; Friends</h2>
            <p id="guild-social-shell-note" className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              A display-only shell: there is no server, account or online roster yet
              (endpoint: none). Guild, friends, party plans, message drafts and gift
              queues only record names on this device — nobody is contacted, invited,
              messaged or shown as online, no fake players are invented, and rewards
              are display plaques only. Credits never convert.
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
              {tabDef.id === 'notices' && socialView.unreadNoticeCount > 0 ? ` (${socialView.unreadNoticeCount} unread)` : ''}
              {tabDef.id === 'daily' ? ` (${socialView.dailyQuests.completedCount}/3)` : ''}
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
                    <span className="block truncate text-base font-bold sleeves-hud-text">
                      [{guild.tag}] {guild.name}
                    </span>
                    <span className="block text-xs sleeves-hud-text">
                      {banner.label} banner · {guild.role === 'founder' ? 'Founder (created here)' : 'Member (joined here)'}
                      {' '}· since {formatJoined(guild.joinedAt)} · local shell, not registered online
                    </span>
                  </span>
                  <span className="sleeves-arena-points">Guild level {contribution.level}</span>
                </div>

                <div className="mt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs sleeves-hud-soft">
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
                        <span className="min-w-0 flex-1 text-sm sleeves-hud-text">{row.label}</span>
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
                      <span className="block truncate text-sm font-bold sleeves-hud-text">
                        [{guild.tag}] {playerName} (you)
                      </span>
                      <span className="block text-xs sleeves-hud-soft">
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
              <p className="mt-2 text-[11px] leading-relaxed sleeves-hud-muted">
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
                      <span className="block truncate text-sm font-bold sleeves-hud-text">{friend.name}</span>
                      <span className="block text-xs sleeves-hud-soft">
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


        {tab === 'party' && (
          <section role="tabpanel" id="guild-social-panel-party" aria-labelledby="guild-social-tab-party" className="mt-4">
            <h3 className="sleeves-kicker">Friend party — local plan, invites disabled</h3>
            <p className="sleeves-records-empty" role="status">{socialView.party.note}</p>
            <ul className="sleeves-records-list">
              {socialView.party.slots.map((slot, i) => (
                <li key={i} className="sleeves-row">
                  <Users className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold sleeves-hud-text">{slot.name ?? 'Empty slot'}</span>
                    <span className="block text-xs sleeves-hud-soft">{slot.role} · {slot.status}</span>
                  </span>
                </li>
              ))}
            </ul>
            {friendNames.length === 0 ? (
              <p className="sleeves-records-empty" role="status">Add a friend label first — party plans only list your local friends.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {friendNames.map((name) => (
                  <button key={name} type="button" className="sleeves-chip"
                    aria-pressed={socialDaily.partyPlan.includes(name)}
                    onClick={() => applySocial(togglePartyPlan(socialDaily, friendNames, name))}>
                    {socialDaily.partyPlan.includes(name) ? `Remove ${name} from plan` : `Plan with ${name}`}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="sleeves-chip mt-3" disabled aria-describedby="party-invite-note">
              Invite party (account required — disabled)
            </button>
            <p id="party-invite-note" className="mt-2 text-[11px] sleeves-hud-muted">
              Inviting needs an account service that does not exist yet; endpoint: none. {inviteParty(socialDaily).message}
            </p>
            <PeerPartyPanel playerName={playerName}
              onPeerPartyChange={onPeerPartyChange}
              getLocalPresence={getLocalPresence} />
          </section>
        )}

        {tab === 'messages' && (
          <section role="tabpanel" id="guild-social-panel-messages" aria-labelledby="guild-social-tab-messages" className="mt-4">
            <h3 className="sleeves-kicker">Messages — drafts only, sending disabled</h3>
            <p className="sleeves-records-empty" role="status">{socialView.messages.inboxNote}</p>
            <form className="sleeves-guild-form" onSubmit={(e) => {
              e.preventDefault();
              if (applySocial(saveMessageDraft(socialDaily, friendNames, { to: draftTo, body: draftBody }))) setDraftBody('');
            }}>
              <div className="sleeves-guild-fields">
                <span className="sleeves-guild-field">
                  <label htmlFor="draft-to">Draft to (friend label)</label>
                  <select id="draft-to" value={draftTo} onChange={(e) => setDraftTo(e.target.value)} className="sleeves-select">
                    <option value="">Choose a friend</option>
                    {friendNames.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                </span>
                <span className="sleeves-guild-field">
                  <label htmlFor="draft-body">Message draft (unsent, max {MAX_MESSAGE_CHARS})</label>
                  <input id="draft-body" type="text" value={draftBody} maxLength={MAX_MESSAGE_CHARS}
                    autoComplete="off" placeholder="Write a draft — it stays on this device"
                    onChange={(e) => setDraftBody(e.target.value)} className="sleeves-text-input" />
                </span>
                <button type="submit" className="sleeves-chip sleeves-chip-active">Save draft locally</button>
                <button type="button" className="sleeves-chip" disabled>Send (account required — disabled)</button>
              </div>
              <p className="mt-2 text-[11px] sleeves-hud-muted">{socialView.messages.note} {sendMessage(socialDaily).message}</p>
            </form>
            {socialView.messages.drafts.length === 0 ? (
              <p className="sleeves-records-empty" role="status">No drafts on this device.</p>
            ) : (
              <ul className="sleeves-records-list">
                {socialView.messages.drafts.map((draft) => (
                  <li key={draft.to} className="sleeves-row">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold sleeves-hud-text">Draft to {draft.to} — unsent</span>
                      <span className="block text-xs sleeves-hud-soft">{draft.body}</span>
                    </span>
                    <button type="button" className="sleeves-chip"
                      onClick={() => applySocial(deleteMessageDraft(socialDaily, draft.to))}>Delete draft</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'notices' && (
          <section role="tabpanel" id="guild-social-panel-notices" aria-labelledby="guild-social-tab-notices" className="mt-4">
            <h3 className="sleeves-kicker">Developer notice board — bundled, not live</h3>
            <p className="sleeves-records-empty" role="status">{socialView.noticeNote} No notice can arrive until a notice service exists.</p>
            <ul className="sleeves-records-list">
              {socialView.notices.map((notice) => (
                <li key={notice.id} className="sleeves-row">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold sleeves-hud-text">{notice.title} · {notice.date} · {notice.read ? 'read' : 'unread'}</span>
                    <span className="block text-xs leading-relaxed sleeves-hud-soft">{notice.body}</span>
                    <span className="block text-[11px] sleeves-hud-muted">Source: bundled with this build — not a live post.</span>
                  </span>
                  {!notice.read && (
                    <button type="button" className="sleeves-chip"
                      onClick={() => applySocial(markNoticeRead(socialDaily, notice.id))}>Mark read</button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === 'gifts' && (
          <section role="tabpanel" id="guild-social-panel-gifts" aria-labelledby="guild-social-tab-gifts" className="mt-4">
            <h3 className="sleeves-kicker">Send gifts — queue locally, sending disabled</h3>
            <p className="sleeves-records-empty" role="status">{socialView.gifts.note}</p>
            <form className="sleeves-guild-form" onSubmit={(e) => {
              e.preventDefault();
              applySocial(queueGiftIntent(socialDaily, friendNames, { to: giftTo, giftId }));
            }}>
              <div className="sleeves-guild-fields">
                <span className="sleeves-guild-field">
                  <label htmlFor="gift-to">Gift for (friend label)</label>
                  <select id="gift-to" value={giftTo} onChange={(e) => setGiftTo(e.target.value)} className="sleeves-select">
                    <option value="">Choose a friend</option>
                    {friendNames.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                </span>
                <span className="sleeves-guild-field">
                  <label htmlFor="gift-kind">Gift plaque (display only, no credit cost)</label>
                  <select id="gift-kind" value={giftId} onChange={(e) => setGiftId(e.target.value)} className="sleeves-select">
                    {GIFT_CATALOGUE.map((gift) => (
                      <option key={gift.id} value={gift.id}>{gift.glyph} {gift.name} — {gift.desc}</option>
                    ))}
                  </select>
                </span>
                <button type="submit" className="sleeves-chip sleeves-chip-active">Queue gift locally</button>
                <button type="button" className="sleeves-chip" disabled>Send gift (account required — disabled)</button>
              </div>
              <p className="mt-2 text-[11px] sleeves-hud-muted">{sendGift(socialDaily).message}</p>
            </form>
            {socialView.gifts.queue.length > 0 && (
              <ul className="sleeves-records-list">
                {socialView.gifts.queue.map((intent, i) => (
                  <li key={`${intent.to}-${intent.giftId}-${i}`} className="sleeves-row">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold sleeves-hud-text">{intent.giftName} for {intent.to} — unsent</span>
                      <span className="block text-xs sleeves-hud-soft">Queued on this device; nothing deducted, credits never convert.</span>
                    </span>
                    <button type="button" className="sleeves-chip"
                      onClick={() => applySocial(removeGiftIntent(socialDaily, i))}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'daily' && (
          <section role="tabpanel" id="guild-social-panel-daily" aria-labelledby="guild-social-tab-daily" className="mt-4">
            <h3 className="sleeves-kicker">Daily quests — {socialView.dailyQuests.dateKey} (UTC)</h3>
            <p className="sleeves-records-empty" role="status">{socialView.dailyQuests.note}</p>
            <ul className="sleeves-records-list">
              {socialView.dailyQuests.quests.map((quest) => (
                <li key={quest.id} className={`sleeves-row ${quest.complete ? 'sleeves-row-done' : ''}`}>
                  <span aria-hidden="true">{quest.glyph}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold sleeves-hud-text">{quest.title} · {quest.progress}/{quest.target}</span>
                    <span className="block text-xs sleeves-hud-soft">{quest.desc} Reward: {quest.reward} (display only).</span>
                  </span>
                  <button type="button" className="sleeves-chip"
                    disabled={!quest.complete || quest.claimed}
                    onClick={() => applySocial(claimDailyQuest(socialDaily, quest.id))}>
                    {quest.claimed ? 'Claimed ✓' : quest.complete ? 'Claim plaque' : 'In progress'}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] sleeves-hud-muted">
              Completed {socialView.dailyQuests.completedCount}/3 today · {socialView.dailyQuests.totalCompleted} total · {socialView.dailyQuests.totalClaimed} plaques claimed.
            </p>
            <DailyLoginPanel state={dailyLogin} onClaim={onClaimDailyLogin} notice={dailyLoginNotice} />
          </section>
        )}

        <p className="mt-4 text-[11px] leading-relaxed sleeves-hud-muted">
          Guild, friends, party plans, drafts, gift queues and daily quests travel with Export save from the main menu. The four Sleeve
          domains stay Wind, Water, Earth and Fire — Cipher is a distinct ally, not a
          domain — and nothing here changes gameplay.
        </p>
      </div>
    </div>
  );
};
