import { useEffect, useRef, useState } from 'react';
import {
  SLOT_ELEMENTS, SLOT_ELEMENT_COLOURS,
  type SlotElement, type SlotIndex, type SplitLayoutPreference,
} from '../game/splitscreen';
import type { LocalCoopView } from '../game/FiveSleevesEngine';
import {
  controllerUrl, createBroadcastTransport, createHostOffer, createPadHost,
  makeRoomCode, neutralPadInput,
  type HostOffer, type PadHostStatus,
} from '../game/phonePad';
import { qrSvg } from '../game/qrCode';

/**
 * Local co-op lobby (standalone fallback). When the game runs inside
 * The Guild, the Guild hub owns slots/pairing and this panel is a
 * read-only slot view; standalone, it pairs phones per guest slot
 * (P2-P4), offers keyboard-P2, and edits slot profile/colour/element.
 * Disconnect holds the slot (awaiting rejoin) until rejoin or Drop.
 */

interface PhoneSession {
  room: string;
  offerCode: string | null;
  status: PadHostStatus;
  host: ReturnType<typeof createPadHost>;
  offer: HostOffer | null;
  wasConnected: boolean;
}

export interface LocalCoopPanelProps {
  view: LocalCoopView | null;
  guildManaged: boolean;
  onClose: () => void;
  onStandaloneGuest: (
    slot: SlotIndex, connected: boolean,
    source: 'phone' | 'keyboard-p2' | 'none',
    profile?: { name?: string; colour?: string; element?: SlotElement },
    awaitingRejoin?: boolean,
  ) => void;
  onSlotInput: (slot: SlotIndex, input: ReturnType<typeof neutralPadInput>) => void;
  onLayout: (layout: SplitLayoutPreference) => void;
}

const COLOUR_CHOICES = [
  '#e8b13c', '#2563eb', '#22c55e', '#dc2626',
  '#a855f7', '#ec4899', '#06b6d4', '#f97316',
];

export function LocalCoopPanel({
  view, guildManaged, onClose, onStandaloneGuest, onSlotInput, onLayout,
}: LocalCoopPanelProps) {
  const [sessions, setSessions] = useState<Partial<Record<SlotIndex, PhoneSession>>>({});
  const [answers, setAnswers] = useState<Partial<Record<SlotIndex, string>>>({});
  const [notice, setNotice] = useState('');
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const viewRef = useRef(view);
  viewRef.current = view;

  // Tear pairing hosts down only when the panel unmounts for good is
  // wrong (closing the panel must keep phones playing) — hosts live
  // in refs keyed by slot and survive panel close via this component
  // staying mounted in App (hidden). See App: panel renders always,
  // visibility toggled.
  useEffect(() => () => {
    for (const session of Object.values(sessionsRef.current)) {
      session?.host.dispose();
      session?.offer?.close();
    }
  }, []);

  const startPhone = async (slot: SlotIndex) => {
    sessionsRef.current[slot]?.host.dispose();
    sessionsRef.current[slot]?.offer?.close();
    const room = makeRoomCode();
    const session: PhoneSession = {
      room, offerCode: null, status: 'waiting', offer: null,
      wasConnected: false,
      host: createPadHost({
        room,
        onInput: (input) => onSlotInput(slot, input),
        onStatus: (status) => {
          session.status = status;
          setSessions((prev) => ({ ...prev, [slot]: { ...session } }));
          const slotState = viewRef.current?.state.slots[slot - 1];
          const profile = slotState
            ? { name: slotState.name, colour: slotState.colour, element: slotState.element }
            : undefined;
          if (status === 'connected') {
            session.wasConnected = true;
            onStandaloneGuest(slot, true, 'phone', profile, false);
            setNotice(`P${slot} phone connected — splitscreen on.`);
          } else if ((status === 'timeout' || status === 'disconnected')
            && session.wasConnected) {
            onSlotInput(slot, neutralPadInput());
            onStandaloneGuest(slot, false, 'phone', profile, true);
            setNotice(`P${slot} disconnected — paused, waiting to rejoin (room ${room}).`);
          }
        },
      }),
    };
    setSessions((prev) => ({ ...prev, [slot]: session }));
    const broadcast = createBroadcastTransport(room);
    if (broadcast) session.host.attach(broadcast);
    const offer = await createHostOffer(room).catch(() => null);
    session.offer = offer;
    session.offerCode = offer?.code ?? null;
    setSessions((prev) => ({ ...prev, [slot]: { ...session } }));
    if (offer) {
      void offer.transportReady.then((transport) => {
        if (sessionsRef.current[slot]?.room === room) session.host.attach(transport);
      });
    }
  };

  const acceptAnswer = async (slot: SlotIndex) => {
    const session = sessionsRef.current[slot];
    const answer = answers[slot]?.trim();
    if (!session?.offer || !answer) return;
    const ok = await session.offer.acceptAnswer(answer).catch(() => false);
    setNotice(ok
      ? `P${slot} answer accepted — connecting…`
      : `P${slot} answer code rejected (wrong room/game or expired). Start pairing again.`);
  };

  const dropGuest = (slot: SlotIndex) => {
    sessionsRef.current[slot]?.host.dispose();
    sessionsRef.current[slot]?.offer?.close();
    setSessions((prev) => ({ ...prev, [slot]: undefined }));
    onSlotInput(slot, neutralPadInput());
    onStandaloneGuest(slot, false, 'none', undefined, false);
    setNotice(`P${slot} slot dropped.`);
  };

  const slots = view?.state.slots ?? [];
  return (
    <div
      role="dialog" aria-modal="true" aria-label="Local co-op players"
      style={{
        position: 'fixed', inset: 0, zIndex: 90, overflowY: 'auto',
        background: 'rgba(5,8,20,.88)', color: '#f6ecd4',
        padding: 'max(16px, env(safe-area-inset-top)) 16px 24px',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div style={{ maxWidth: 860, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 style={{ margin: 0 }}>Local co-op — P1–P4 splitscreen</h2>
          <button type="button" onClick={onClose} style={btn}>Close</button>
        </div>
        <p style={{ opacity: 0.85 }}>
          {guildManaged
            ? 'The Guild is managing controllers and slots for this session. '
              + 'Pair phones and edit profiles in the Guild library / Quick Settings — '
              + 'this view shows the live slots the game received.'
            : 'Standalone mode: pair a phone per guest slot, or use keyboard P2 '
              + '(IJKL move, U/O camera, numpad actions). 2P splits side-by-side '
              + '(top/bottom in portrait); 3–4P use quadrants. A dropped guest '
              + 'pauses the game until they rejoin or you drop the slot.'}
        </p>
        {notice && <p role="status" style={{ color: '#7dd3fc' }}>{notice}</p>}
        {!guildManaged && (
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0' }}>
            2P layout
            <select
              value={view?.state.layout ?? 'auto'}
              onChange={(e) => onLayout(e.target.value as SplitLayoutPreference)}
              style={input}
            >
              <option value="auto">Auto (responsive)</option>
              <option value="side-by-side">Side by side</option>
              <option value="top-bottom">Top / bottom</option>
            </select>
          </label>
        )}
        <div style={{
          display: 'grid', gap: 12,
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        }}>
          {slots.map((slot) => {
            const session = sessions[slot.slot];
            const joinUrl = session
              ? controllerUrl(window.location.href, session.room) : null;
            return (
              <section
                key={slot.slot}
                aria-label={`Player ${slot.slot} slot`}
                style={{
                  border: `2px solid ${slot.colour}`, borderRadius: 14,
                  padding: 12, background: 'rgba(10,14,52,.75)',
                }}
              >
                <h3 style={{ margin: '0 0 6px', color: slot.colour }}>
                  P{slot.slot} · {slot.name}
                </h3>
                <p style={{ margin: '0 0 8px', fontSize: 14 }}>
                  {slot.slot === 1
                    ? 'Host — keyboard/mouse/touch/gamepad'
                    : slot.connected
                      ? `Connected (${slot.source})`
                      : slot.awaitingRejoin
                        ? 'Disconnected — paused, waiting to rejoin'
                        : 'Empty slot'}
                  {' · '}{slot.element} Sleeve
                </p>
                {!guildManaged && slot.slot > 1 && (
                  <>
                    <label style={label}>
                      Name
                      <input
                        style={input} value={slot.name} maxLength={24}
                        onChange={(e) => onStandaloneGuest(
                          slot.slot, slot.connected,
                          slot.source === 'phone' || slot.source === 'keyboard-p2'
                            ? slot.source : 'none',
                          { name: e.target.value, colour: slot.colour, element: slot.element },
                          slot.awaitingRejoin)}
                      />
                    </label>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}
                      role="group" aria-label={`P${slot.slot} colour`}>
                      {COLOUR_CHOICES.map((colour) => (
                        <button
                          key={colour} type="button" aria-label={`Colour ${colour}`}
                          aria-pressed={slot.colour === colour}
                          onClick={() => onStandaloneGuest(
                            slot.slot, slot.connected,
                            slot.source === 'phone' || slot.source === 'keyboard-p2'
                              ? slot.source : 'none',
                            { name: slot.name, colour, element: slot.element },
                            slot.awaitingRejoin)}
                          style={{
                            width: 28, height: 28, borderRadius: '50%', background: colour,
                            border: slot.colour === colour ? '3px solid #f6ecd4' : '1px solid #555',
                            cursor: 'pointer',
                          }}
                        />
                      ))}
                    </div>
                    <label style={label}>
                      Element
                      <select
                        style={input} value={slot.element}
                        onChange={(e) => onStandaloneGuest(
                          slot.slot, slot.connected,
                          slot.source === 'phone' || slot.source === 'keyboard-p2'
                            ? slot.source : 'none',
                          {
                            name: slot.name, colour: slot.colour,
                            element: e.target.value as SlotElement,
                          },
                          slot.awaitingRejoin)}
                      >
                        {SLOT_ELEMENTS.map((element) => (
                          <option key={element} value={element}>
                            {element} ({SLOT_ELEMENT_COLOURS[element]})
                          </option>
                        ))}
                      </select>
                    </label>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                      <button type="button" style={btn}
                        onClick={() => void startPhone(slot.slot)}>
                        {session ? 'New phone pairing' : 'Pair phone'}
                      </button>
                      <button
                        type="button" style={btn}
                        aria-pressed={slot.source === 'keyboard-p2' && slot.connected}
                        onClick={() => onStandaloneGuest(
                          slot.slot, true, 'keyboard-p2',
                          { name: slot.name, colour: slot.colour, element: slot.element })}
                      >
                        Keyboard P2
                      </button>
                      {(slot.connected || slot.awaitingRejoin) && (
                        <button type="button" style={btn}
                          onClick={() => dropGuest(slot.slot)}>
                          Drop slot
                        </button>
                      )}
                    </div>
                    {session && (
                      <div style={{ marginTop: 10, fontSize: 14 }}>
                        <p style={{ margin: '4px 0' }}>
                          Room <strong style={{ letterSpacing: 2 }}>{session.room}</strong>
                          {' · '}{session.status}
                        </p>
                        {joinUrl && (
                          <>
                            <div
                              style={{ width: 168, maxWidth: '70vw' }}
                              // Own QR encoder output (qrCode.ts), no user HTML.
                              dangerouslySetInnerHTML={{
                                __html: qrSvg(joinUrl, {
                                  label: `Scan to join as P${slot.slot}`,
                                  className: 'coop-qr',
                                }),
                              }}
                            />
                            <p style={{ wordBreak: 'break-all', opacity: 0.85 }}>{joinUrl}</p>
                          </>
                        )}
                        {session.offerCode && (
                          <>
                            <p style={{ margin: '6px 0 2px' }}>
                              Different device: scan/paste this offer code on the phone,
                              then paste its answer back.
                            </p>
                            <textarea readOnly value={session.offerCode} style={textarea}
                              aria-label={`P${slot.slot} offer code`} />
                            <textarea
                              value={answers[slot.slot] ?? ''}
                              onChange={(e) => setAnswers(
                                (prev) => ({ ...prev, [slot.slot]: e.target.value }))}
                              placeholder="SL1.… answer code from the phone"
                              style={textarea} aria-label={`P${slot.slot} answer code`}
                            />
                            <button type="button" style={btn}
                              onClick={() => void acceptAnswer(slot.slot)}>
                              Accept answer
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const btn: React.CSSProperties = {
  background: '#1e2a5a', color: '#f6ecd4', border: '1px solid #4b5aa8',
  borderRadius: 10, padding: '9px 13px', fontWeight: 700, cursor: 'pointer',
  minHeight: 44,
};
const input: React.CSSProperties = {
  background: '#0a0e34', color: '#f6ecd4', border: '1px solid #4b5aa8',
  borderRadius: 8, padding: '8px 10px', marginLeft: 8,
};
const label: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 4, margin: '6px 0', fontSize: 14,
};
const textarea: React.CSSProperties = {
  width: '100%', minHeight: 52, background: '#0a0e34', color: '#f6ecd4',
  border: '1px solid #4b5aa8', borderRadius: 8, padding: 8,
  fontSize: 12, wordBreak: 'break-all', margin: '4px 0',
};
