import React from 'react';
import {
  HANDOVER_MEDIA_SLOTS,
  REGION_LOADING_REGIONS,
  handoverMediaUri,
  regionLoadingSlot,
} from '../game/presentation';

/**
 * Handover decoded media surfaces (2026-12-14). AI region art is
 * loading/concept only — never a navigation/map background. Dark is a
 * region, not a domain. Every image removes itself on error so the
 * existing drawn/icon/gradient fallback remains; never blank.
 */
const srcFor = (slot: string): string | null => {
  const uri = handoverMediaUri(slot);
  return uri ? `${import.meta.env.BASE_URL}${uri}` : null;
};

/** Region concept loading-art strip for loading screens. */
export const RegionLoadingArtStrip: React.FC = () => {
  const [failed, setFailed] = React.useState<ReadonlySet<string>>(new Set());
  const slots = [
    ...REGION_LOADING_REGIONS.map((region) => regionLoadingSlot(region)),
    'background.loading-wind-artwork',
    'background.training-yard-concept',
    'background.five-regions-concept',
  ];
  const visible = slots.filter((slot) => !failed.has(slot) && srcFor(slot));
  if (!visible.length) return null;
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-1.5"
      aria-label="Region concept loading art (Dark is a region, not a domain)"
      data-handover-media="loading-region-art"
    >
      {visible.map((slot) => (
        <img
          key={slot}
          src={srcFor(slot) ?? undefined}
          alt=""
          width={72}
          height={44}
          loading="lazy"
          decoding="async"
          data-media-slot={slot}
          className="h-11 w-[72px] rounded-md border sleeves-hud-border object-cover"
          onError={() => setFailed((prev) => new Set(prev).add(slot))}
        />
      ))}
    </div>
  );
};

/** Single region concept loading image (e.g. region dressing cards). */
export const RegionLoadingArt: React.FC<{ region: string; label: string }> = ({ region, label }) => {
  const slot = regionLoadingSlot(region);
  const [failed, setFailed] = React.useState(false);
  const src = srcFor(slot);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt={`${label} concept loading art`}
      loading="lazy"
      decoding="async"
      data-media-slot={slot}
      className="mt-2 h-24 w-full rounded-lg border sleeves-hud-border object-cover"
      onError={() => setFailed(true)}
    />
  );
};

/** Items/icons concept sheet for inventory; existing icons are fallback. */
export const ItemsConceptSheet: React.FC = () => {
  const slot = 'concept.items-icons-sheet';
  const [failed, setFailed] = React.useState(false);
  const src = srcFor(slot);
  if (!src || failed) return null;
  return (
    <figure className="mt-4" data-handover-media="items-concept-sheet">
      <img
        src={src}
        alt="Items and icons concept sheet (concept only, not final sprites)"
        loading="lazy"
        decoding="async"
        data-media-slot={slot}
        className="h-auto max-w-full rounded-lg border sleeves-hud-border"
        onError={() => setFailed(true)}
      />
      <figcaption className="mt-1.5 text-[11px] tracking-wide sleeves-hud-muted">
        CONCEPT — items/icons reference sheet, not final sprites. Existing item icons remain in use.
      </figcaption>
    </figure>
  );
};

/** Count guard for catalogue/tests: handover slots wired in presentation. */
export const HANDOVER_MEDIA_COUNT = HANDOVER_MEDIA_SLOTS.length;
