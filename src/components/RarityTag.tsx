import React from 'react';
import { rarityOf, type RarityId } from '../game/rarity';

/**
 * Rarity badge: tier word in the tier colour with a matching border, so
 * rarity is label + colour, never colour alone. Used on weapon/tool
 * cards, shop stock, inventory rows and crafting outputs.
 */
export const RarityTag: React.FC<{
  rarity: RarityId | { rarity?: unknown } | null | undefined;
  className?: string;
}> = ({ rarity, className = '' }) => {
  const tier = rarityOf(rarity as RarityId);
  return (
    <span
      data-rarity={tier.id}
      className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${className}`}
      style={{
        color: tier.color,
        borderColor: `${tier.color}66`,
        backgroundColor: `${tier.color}14`,
      }}
    >
      {tier.label}
    </span>
  );
};

/** Left frame colour for a rarity card/row (border-left in tier colour). */
export function rarityFrameStyle(
  rarity: RarityId | { rarity?: unknown } | null | undefined,
): React.CSSProperties {
  const tier = rarityOf(rarity as RarityId);
  return {
    borderLeft: `3px solid ${tier.color}`,
    boxShadow:
      tier.order >= 4 ? `inset 0 0 0 1px ${tier.color}55, 0 0 12px ${tier.color}33` : undefined,
  };
}
