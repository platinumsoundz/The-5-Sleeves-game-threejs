import React from 'react';
import { backgroundFor, handoverMediaUri, type BackgroundSlot } from '../game/presentation';

/**
 * Background rendition layer with error fallback chain. Menu/title uses
 * the handover title-menu background first, then the Unity title art;
 * loading uses five-regions concept art, then the Unity loading gate.
 * If every source fails the layer removes itself and the existing
 * gradient/glass shell remains. Decorative only; never blank.
 */
const CHAINS: Partial<Record<BackgroundSlot['context'], string[]>> = {
  menu: ['background.title-menu-handover'],
  loading: ['background.five-regions-concept'],
};

export const UnityBackground: React.FC<{ context: BackgroundSlot['context'] }> = ({ context }) => {
  const slot = backgroundFor(context);
  const sources = React.useMemo(() => {
    const chain = (CHAINS[context] ?? [])
      .map((handoverSlot) => handoverMediaUri(handoverSlot))
      .filter((uri): uri is string => uri !== null);
    if (slot.runtimeEligible && slot.uri) chain.push(slot.uri);
    return chain;
  }, [context, slot]);
  const [index, setIndex] = React.useState(0);
  const [loaded, setLoaded] = React.useState(false);
  const uri = sources[index];
  if (!uri) return null;
  return (
    <div className="sleeves-unity-bg" aria-hidden="true" data-background-slot={slot.assetId} data-background-uri={uri}>
      <img
        key={uri}
        src={`${import.meta.env.BASE_URL}${uri}`}
        alt=""
        decoding="async"
        fetchPriority={context === 'menu' ? 'high' : 'low'}
        loading={context === 'menu' ? 'eager' : 'lazy'}
        className={loaded ? 'sleeves-unity-bg-img sleeves-unity-bg-loaded' : 'sleeves-unity-bg-img'}
        onLoad={() => setLoaded(true)}
        onError={() => { setLoaded(false); setIndex((i) => i + 1); }}
      />
      <div className="sleeves-unity-bg-shade" />
    </div>
  );
};
