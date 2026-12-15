// Logo 1 + showcase title media (platinum pick 2026-12-15: Book One cover
// lettering, cyan circled 5; brush logo superseded). The renditions live
// in public/assets/logo|showcase with their own manifests; this module is
// the single hash-pinned catalogue the UI reads, so a missing/swapped file
// is a check failure (scripts/check-title-media.mjs), not a silent broken
// title. Pure decisions only — TitleMedia.tsx owns the DOM.
//
// Canon: presentation only. Nothing here adds a domain (Dark stays a
// Darkness-spirit identity, domain null) or makes Cipher playable.

export type TitleLogoKind = 'animated-webm' | 'animated-apng' | 'static' | 'text';

export interface TitleMediaSlot {
  id: string;
  kind: 'video' | 'image';
  /** Public-dir rendition path (served under BASE_URL). */
  uri: string;
  sha256: string;
  bytes: number;
}

// Animated WebM is VP9 with alpha (1280x720, 6s takeover -> corner -> pop
// loop, ~0.79 MB); the APNG is the same loop for engines without WebM
// alpha but is 3.5x the bytes, so it is only the no-WebM fallback, never
// the default. Static transparent PNG is the reduced-motion / data-saver
// rendition per LOGO-MANIFEST.md. Glow/purple variants are poster art.
export const LOGO_SLOTS: Record<Exclude<TitleLogoKind, 'text'> | 'glow' | 'purple', TitleMediaSlot> = {
  'animated-webm': { id: 'logo.animated-webm', kind: 'video', uri: 'assets/logo/the-5-sleeves-logo-animated.webm', sha256: '342ff473cc61701906ccff62943cf38124c7e6285486f9dd39b16a91f71a5605', bytes: 792914 },
  'animated-apng': { id: 'logo.animated-apng', kind: 'image', uri: 'assets/logo/the-5-sleeves-logo-animated.png', sha256: '869cf1faab373d63df6576be55325598a859fd09ad804f8e7af5da6b9b0a7c79', bytes: 2767737 },
  static: { id: 'logo.static', kind: 'image', uri: 'assets/logo/the-5-sleeves-logo.png', sha256: '4a73b4bf98dd0d6078996a1a42274cf31477de37258976b67fa2541ba2be2f96', bytes: 131132 },
  glow: { id: 'logo.glow', kind: 'image', uri: 'assets/logo/the-5-sleeves-logo-glow.png', sha256: '989d5d20732c5c9d1932d6c10ac877846efa8047682d29a36e32178b6ce71546', bytes: 653408 },
  purple: { id: 'logo.purple', kind: 'image', uri: 'assets/logo/the-5-sleeves-logo-purple.png', sha256: '8f80be22e6ee3baed87244b81846a5b24be80f38d95cb9f3023a14dc52ad4e41', bytes: 301098 },
};

export interface ShowcaseCut extends TitleMediaSlot {
  label: string;
  /** The cut the Watch button opens on (30s with Logo 1 baked in). */
  isDefault: boolean;
}

// 1280x720 24fps H.264 faststart, no audio track (SHOWCASE-MANIFEST.md);
// 1080p masters never ship. User-initiated only: 19,769,986 B across all five
// cuts must never autoplay or preload on the title screen.
export const SHOWCASE_CUTS: ShowcaseCut[] = [
  { id: 'showcase-30s-logo', label: 'Showcase 30s (Logo 1)', kind: 'video', uri: 'assets/showcase/the-5-sleeves-showcase-30s-logo.mp4', sha256: '478bb61eea967fa781259ca4c527d2c8838638aa8f904cc1a7ae3196a099fb30', bytes: 6865479, isDefault: true },
  { id: 'showcase-30s-clean', label: 'Showcase 30s (clean)', kind: 'video', uri: 'assets/showcase/the-5-sleeves-showcase-30s-clean.mp4', sha256: '45fee1665f232ac7cbb3113d79a52a5baa846667ba96d8f4bb3daffe0e487d41', bytes: 6805818, isDefault: false },
  { id: 'showcase-v1', label: 'Showcase V1', kind: 'video', uri: 'assets/showcase/showcase-v1-clean.mp4', sha256: 'f0d38991be0d342a0287bb807698529e0bf96969810a3ff9652952fdbd97dab5', bytes: 1109685, isDefault: false },
  { id: 'showcase-v2', label: 'Showcase V2', kind: 'video', uri: 'assets/showcase/showcase-v2-clean.mp4', sha256: '046942281258dce2de85e47d30a5f640079b87407e0579910835cb6954a91b2e', bytes: 3217093, isDefault: false },
  { id: 'showcase-v3', label: 'Showcase V3', kind: 'video', uri: 'assets/showcase/showcase-v3-clean.mp4', sha256: '24ea8c7086797ea5411d504c128a694a13c2f50bb7697b925f0fc0e26935b76e', bytes: 1771911, isDefault: false },
];

const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const URI_PATTERN = /^assets\/(?:logo|showcase)\/[a-z0-9][a-z0-9._/-]*\.(?:png|webm|mp4)$/i;

/** Rendition URI only when hash-pinned and a safe local title-media path. */
export function titleMediaUri(slot: TitleMediaSlot): string | null {
  if (!SHA256_PATTERN.test(slot.sha256)) return null;
  if (!URI_PATTERN.test(slot.uri) || slot.uri.split('/').includes('..')) return null;
  return slot.uri;
}

export interface TitleMediaPrefs {
  reducedMotion?: boolean;
  saveData?: boolean;
  effectiveType?: string;
  lowPower?: boolean;
}

const isMetered = (p: TitleMediaPrefs): boolean =>
  p.saveData === true || /(^|-)2g$/.test(p.effectiveType ?? '');

export interface TitleLogoModel {
  kind: TitleLogoKind;
  uri: string | null;
  reason: 'animated' | 'no-webm-alpha' | 'reduced-motion' | 'data-saver' | 'low-power' | 'fallback';
}

/**
 * Which Logo 1 rendition the title shows. Reduced motion, data-saver/2g
 * and low-power get the static PNG (never a moving APNG either); engines
 * without WebM fall to the APNG; `failed` walks the chain down to the
 * text heading so a missing file can never blank the title.
 */
export function titleLogoModel(
  prefs: TitleMediaPrefs & { webmSupported?: boolean; failed?: readonly TitleLogoKind[] } = {},
): TitleLogoModel {
  const failed = new Set(prefs.failed ?? []);
  const pick = (kind: Exclude<TitleLogoKind, 'text'>, reason: TitleLogoModel['reason']): TitleLogoModel | null => {
    if (failed.has(kind)) return null;
    const uri = titleMediaUri(LOGO_SLOTS[kind]);
    return uri ? { kind, uri, reason } : null;
  };
  const still: TitleLogoModel['reason'] | null = prefs.reducedMotion
    ? 'reduced-motion'
    : isMetered(prefs) ? 'data-saver' : prefs.lowPower ? 'low-power' : null;
  if (still) return pick('static', still) ?? { kind: 'text', uri: null, reason: 'fallback' };
  if (prefs.webmSupported !== false) {
    const webm = pick('animated-webm', 'animated');
    if (webm) return webm;
  }
  const apng = pick('animated-apng', prefs.webmSupported === false ? 'no-webm-alpha' : 'fallback');
  if (apng) return apng;
  return pick('static', 'fallback') ?? { kind: 'text', uri: null, reason: 'fallback' };
}

export function showcaseCut(id: string | null | undefined): ShowcaseCut {
  return SHOWCASE_CUTS.find((c) => c.id === id)
    ?? SHOWCASE_CUTS.find((c) => c.isDefault)
    ?? SHOWCASE_CUTS[0];
}

export interface ShowcaseModel {
  cut: ShowcaseCut;
  uri: string | null;
  posterUri: string | null;
  /** Explicit Watch press may autoplay except under reduced motion. */
  autoplay: boolean;
  /** Data-saver/2g: show the byte cost and wait for a second press. */
  requiresDataConfirm: boolean;
  preload: 'none' | 'metadata';
}

export function showcaseModel(
  prefs: TitleMediaPrefs & { cutId?: string | null; dataConfirmed?: boolean } = {},
): ShowcaseModel {
  const cut = showcaseCut(prefs.cutId);
  const requiresDataConfirm = isMetered(prefs) && prefs.dataConfirmed !== true;
  return {
    cut,
    uri: titleMediaUri(cut),
    posterUri: titleMediaUri(LOGO_SLOTS.purple),
    autoplay: !prefs.reducedMotion && !requiresDataConfirm,
    requiresDataConfirm,
    preload: requiresDataConfirm ? 'none' : 'metadata',
  };
}

export function formatMediaBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const SHOWCASE_TOTAL_BYTES = SHOWCASE_CUTS.reduce((sum, c) => sum + c.bytes, 0);
