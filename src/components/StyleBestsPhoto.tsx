import { useEffect, useRef, useState } from 'react';
import type { FightingState } from '../types/game';
import { useFocusTrap } from './accessibility';
import {
  cyclePhoto, photoPrompt, sanitizeCaption, styleRank, styleScore,
  type PersonalBests, type PhotoFilter, type PhotoFrame, type PhotoState,
} from '../game/style-bests-photo';
import {
  canShareShareCard, downloadShareCard, shareCardFilename, shareShareCard,
} from '../game/shareCard';

const RANK_COLOR: Record<string, string> = { D: 'var(--sleeves-text-muted)', C: '#4ade80', B: '#67e8f9', A: '#c084fc', S: '#e8c66f' };

export function StyleRankPlaque({ fight }: { fight: FightingState }) {
  const rank = fight.p1Combo >= 2 ? styleRank(styleScore(fight.p1Combo)) : null;
  if (!rank) return null;
  return (
    <div className="sleeves-style-plaque sleeves-glass sleeves-circuit" role="status" aria-label={`Style rank ${rank.letter} ${rank.label}`}>
      <div className="sleeves-style-letter" style={{ color: RANK_COLOR[rank.letter] }}>{rank.letter}</div>
      <div>
        <div className="sleeves-kicker">{rank.label}</div>
        <div className="text-xs text-cyan-100">×{fight.p1Combo} chain · {rank.score}{rank.nextAt ? ` / ${rank.nextAt}` : ' · MAX'}</div>
        <div className="sleeves-style-bar" role="progressbar" aria-label={`Style rank progress to next rank`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(rank.progress * 100)}><span style={{ width: `${Math.round(rank.progress * 100)}%` }} /></div>
      </div>
    </div>
  );
}

export function PersonalBestsPanel({ bests }: { bests: PersonalBests }) {
  const rows: [string, string][] = [
    ['Best combo', `×${bests.bestCombo}`],
    ['Best style', bests.bestStyleRank ? `${bests.bestStyleRank} · ${bests.bestStyleScore}` : '—'],
    ['Highest level', String(bests.highestLevel || '—')],
    ['Hostiles defeated', String(bests.mostDefeated)],
    ['Longest wall-run', `${bests.longestWallRun}m`],
    ['Arena rounds won', String(bests.arenaWins)],
  ];
  const hasRecord = bests.bestCombo > 0 || bests.highestLevel > 0 || bests.mostDefeated > 0;
  return (
    <section className="sleeves-bests sleeves-glass sleeves-circuit" aria-label="Your personal bests, this device only">
      <div className="sleeves-kicker">Your bests · this device only</div>
      <p className="text-[11px] text-cyan-100/70">Personal records stored on this device. No global rankings yet — see Records &amp; Replays for the full boards.</p>
      {hasRecord ? (
        <ul className="grid gap-1.5" aria-label="Personal best values">
          {rows.map(([label, value]) => (
            <li key={label} className="flex justify-between text-xs text-cyan-50"><span>{label}</span><strong>{value}</strong></li>
          ))}
        </ul>
      ) : (
        <p className="text-xs leading-relaxed text-cyan-50" role="status">
          No records yet — finish a fight or a story run and your bests will appear here.
        </p>
      )}
    </section>
  );
}

const FRAMES: PhotoFrame[] = ['circuit', 'letterbox', 'none'];
const FILTERS: PhotoFilter[] = ['none', 'golden-mist', 'cyan-circuit', 'mono'];

export function PhotoModeOverlay({
  photo,
  onChange,
  onCreateShareCard,
}: {
  photo: PhotoState;
  onChange: (p: PhotoState) => void;
  /** Capture the live 3D frame and composite the Unity-style PNG card.
   *  Runs only on the player's explicit capture tap; nothing uploads. */
  onCreateShareCard: () => Promise<Blob>;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useFocusTrap(rootRef, {
    active: photo.open,
    onEscape: () => onChange({ ...photo, open: false }),
  });
  // Revoke the preview object URL whenever it is replaced or unmounted.
  useEffect(() => () => {
    if (cardUrl) URL.revokeObjectURL(cardUrl);
  }, [cardUrl]);
  if (!photo.open) return null;

  const capture = async () => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const blob = await onCreateShareCard();
      setCardBlob(blob);
      setCardUrl(URL.createObjectURL(blob));
      setNotice('Share card captured. Download the PNG or share it — nothing was uploaded.');
    } catch {
      setNotice('Capture failed in this browser. The 3D view may not be ready yet — try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!cardBlob || busy) return;
    setBusy(true);
    try {
      const result = await shareShareCard(cardBlob, {
        title: 'The 5 Sleeves — Photo Mode',
        text: photo.caption || 'A moment from The 5 Sleeves.',
        filename: shareCardFilename(),
      });
      setNotice(result === 'shared'
        ? 'Share sheet opened — pick where your card goes.'
        : result === 'cancelled'
          ? 'Share cancelled; your card is still here to download.'
          : 'Web Share is not available here — download the PNG instead.');
    } catch {
      setNotice('Sharing failed in this browser — download the PNG instead.');
    } finally {
      setBusy(false);
    }
  };

  const discard = () => {
    setCardBlob(null);
    setCardUrl(null);
    setNotice('');
  };
  return (
    <div ref={rootRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Photo mode" className={`sleeves-photo sleeves-photo-frame-${photo.frame}`}>
      {photo.grid && <div className="sleeves-photo-grid" aria-hidden="true" />}
      <div className="sleeves-photo-head sleeves-glass sleeves-circuit">
        <span className="sleeves-kicker">Photo · {photoPrompt()}</span>
        <input
          value={photo.caption}
          maxLength={80}
          placeholder="Caption for your share card (stays on this device until you share it)"
          aria-label="Photo caption"
          onChange={(e) => onChange({ ...photo, caption: sanitizeCaption(e.target.value) })}
          className="sleeves-photo-caption"
        />
      </div>
      <div className="sleeves-photo-controls">
        <button type="button" aria-pressed={photo.grid} className="sleeves-chip" onClick={() => onChange({ ...photo, grid: !photo.grid })}>GRID {photo.grid ? '✓ ON' : 'OFF'}</button>
        <button type="button" className="sleeves-chip" onClick={() => onChange({ ...photo, frame: cyclePhoto(FRAMES, photo.frame) })}>FRAME {photo.frame.toUpperCase()}</button>
        <button type="button" className="sleeves-chip" onClick={() => onChange({ ...photo, filter: cyclePhoto(FILTERS, photo.filter) })}>FILTER {photo.filter.toUpperCase()}</button>
        <button type="button" aria-pressed={photo.hideUi} className="sleeves-chip" onClick={() => onChange({ ...photo, hideUi: !photo.hideUi })}>HIDE UI {photo.hideUi ? '✓ ON' : 'OFF'}</button>
        <button type="button" disabled={busy} className="sleeves-chip sleeves-chip-active" onClick={() => void capture()}>
          {busy ? 'CAPTURING…' : cardBlob ? 'RETAKE CARD' : 'CAPTURE SHARE CARD'}
        </button>
        <button type="button" className="sleeves-chip" onClick={() => onChange({ ...photo, open: false })}>EXIT (ESC)</button>
      </div>
      {(cardUrl || notice) && (
        <div className="sleeves-photo-card sleeves-glass sleeves-circuit">
          {cardUrl && (
            <img
              src={cardUrl}
              alt="Your captured 5 Sleeves share card preview"
              className="sleeves-photo-card-img"
            />
          )}
          {notice && <p className="sleeves-photo-card-note" role="status" aria-live="polite">{notice}</p>}
          {cardBlob && (
            <div className="sleeves-photo-card-actions">
              <button
                type="button"
                className="sleeves-chip sleeves-chip-active"
                onClick={() => setNotice(`Downloaded ${downloadShareCard(cardBlob)}.`)}
              >
                DOWNLOAD PNG
              </button>
              <button
                type="button"
                disabled={busy || !canShareShareCard(cardBlob)}
                title={canShareShareCard(cardBlob) ? 'Share the PNG with your device share sheet' : 'Web Share is not available in this browser — download the PNG instead'}
                className="sleeves-chip"
                onClick={() => void share()}
              >
                SHARE…
              </button>
              <button type="button" className="sleeves-chip" onClick={discard}>DISCARD</button>
            </div>
          )}
        </div>
      )}
      {!cardUrl && photo.caption && <div className="sleeves-photo-caption-view sleeves-serif">{photo.caption}</div>}
    </div>
  );
}
