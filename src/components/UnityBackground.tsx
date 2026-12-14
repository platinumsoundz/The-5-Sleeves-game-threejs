import React from 'react';
import { backgroundFor, type BackgroundSlot } from '../game/presentation';

/**
 * Unity background rendition layer. Renders the hash-pinned JPEG for the
 * surface; if it fails to load the layer removes itself and the existing
 * gradient/glass shell remains as fallback. Decorative only.
 */
export const UnityBackground: React.FC<{ context: BackgroundSlot['context'] }> = ({ context }) => {
  const slot = backgroundFor(context);
  const [failed, setFailed] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  if (!slot.runtimeEligible || !slot.uri || failed) return null;
  return (
    <div className="sleeves-unity-bg" aria-hidden="true" data-background-slot={slot.assetId}>
      <img
        src={`${import.meta.env.BASE_URL}${slot.uri}`}
        alt=""
        decoding="async"
        // The menu backdrop is the main visual; pause/loading/arena/
        // splash renditions are decorative layers over an existing
        // gradient, so they must not compete with JS/media downloads.
        fetchPriority={context === 'menu' ? 'high' : 'low'}
        loading={context === 'menu' ? 'eager' : 'lazy'}
        className={loaded ? 'sleeves-unity-bg-img sleeves-unity-bg-loaded' : 'sleeves-unity-bg-img'}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
      <div className="sleeves-unity-bg-shade" />
    </div>
  );
};
