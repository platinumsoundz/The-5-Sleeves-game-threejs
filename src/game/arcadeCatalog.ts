// Port slice 6 (3D -> Three.js): arcade release descriptors.
// Donor: The-5-Sleeves-3D src/arcade-catalog.js.
//
// Already present and NOT duplicated: minigames.ts (in-game fishing /
// minigame slots). This is the separate cross-game arcade catalogue:
// descriptors for embedding sibling titles, launchable only when every
// release gate (https URL, semver, content hash, protocol, pause/resume,
// redistribution rights, exact parent origins) is verified. Nothing here
// invents a URL or claims a release exists.

export interface ArcadeTitle {
  id: string;
  title: string;
  releaseStatus: string;
  version: string;
  url: string;
  contentHash: string;
  allowedParentOrigins: readonly string[];
  protocolVersion: number;
  inputProfile: string;
  viewport: string;
  pauseResumeExit: boolean;
  redistributionRights: string;
}

export const ARCADE_TITLES: readonly ArcadeTitle[] = Object.freeze([
  Object.freeze({
    id: 'five-sleeves-2d',
    title: 'The 5 Sleeves 2D',
    releaseStatus: 'awaiting-verified-release',
    version: '',
    url: '',
    contentHash: '',
    allowedParentOrigins: Object.freeze([]),
    protocolVersion: 1,
    inputProfile: 'keyboard-controller',
    viewport: 'landscape',
    pauseResumeExit: false,
    redistributionRights: 'owner-project-not-yet-reviewed',
  }),
]);

export function arcadeTitleById(id: string): ArcadeTitle | null {
  return ARCADE_TITLES.find((title) => title.id === id) ?? null;
}

export function isArcadeTitleLaunchable(title: ArcadeTitle | null | undefined): boolean {
  if (!title || title.releaseStatus !== 'ready') return false;
  if (!/^https:\/\//i.test(title.url || '')) return false;
  if (!/^\d+\.\d+\.\d+$/.test(title.version || '')) return false;
  if (!/^sha256-[a-f0-9]{64}$/i.test(title.contentHash || '')) return false;
  if (!Number.isInteger(title.protocolVersion) || title.protocolVersion < 1) return false;
  if (title.pauseResumeExit !== true || title.redistributionRights !== 'approved') return false;
  if (!Array.isArray(title.allowedParentOrigins) || !title.allowedParentOrigins.length) return false;
  try {
    const url = new URL(title.url);
    if (url.protocol !== 'https:') return false;
    return title.allowedParentOrigins.every((origin) => {
      if (typeof origin !== 'string' || origin === '*') return false;
      const parsed = new URL(origin);
      return parsed.origin === origin && ['https:', 'http:'].includes(parsed.protocol);
    });
  } catch {
    return false;
  }
}
