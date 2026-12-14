import React, { useRef } from 'react';
import { Hammer, Package, Shield, ShoppingBag, Sparkles, Store, Swords, Wind, X } from 'lucide-react';
import { PlayerStats } from '../types/game';
import { SHOP_ITEMS } from '../game/canon';
import { CRAFT_RECIPES, MATERIALS, canCraft, missingMaterials } from '../game/crafting';
import { useFocusTrap } from './accessibility';
import { UnityBackground } from './UnityBackground';
import { ItemsConceptSheet } from './HandoverMedia';

interface ShopInventoryModalProps {
  stats: PlayerStats;
  onBuyItem: (itemId: string) => void;
  onCraftItem: (recipeId: string) => void;
  onUseConsumable: (kind: 'med' | 'cell' | 'antidote' | 'trauma' | 'stamina' | 'battery') => void;
  /** Opens the display-only marketplace/inventory shell over this modal. */
  onOpenMarketplace?: () => void;
  onClose: () => void;
}

export const ShopInventoryModal: React.FC<ShopInventoryModalProps> = ({
  stats,
  onBuyItem,
  onCraftItem,
  onUseConsumable,
  onOpenMarketplace,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose });
  return (
    <div className="sleeves-shell pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-4">
      <UnityBackground context="pause" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="shop-title" tabIndex={-1} className="sleeves-glass sleeves-circuit relative z-10 max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-emerald-500/20 p-2 text-emerald-400">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <div>
              <h3 id="shop-title" className="sleeves-heading">
                Rebind Supply Shop &amp; Inventory
              </h3>
              <p className="text-[11px] text-zinc-400">
                Spend gathered Shards on Sleeve upgrades and field consumables [B]
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-1 text-xs font-bold text-emerald-300">
              Balance: {stats.coins.toLocaleString('en-GB')} Shards
            </div>
            {onOpenMarketplace && (
              <button
                type="button"
                onClick={onOpenMarketplace}
                className="flex min-h-11 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-xs font-semibold text-amber-200 hover:border-amber-400"
                title="Full inventory catalogue, watchlist and unpublished barter drafts (display-only, this device only)"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" /> Marketplace
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              aria-label="Close Shop"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="sleeves-currency-note">
          Shards are in-game only, earned in play and spent only in this shop. Every item shows its
          full Shard price. Shards never convert to credits, real money or any paid balance, and cannot be bought.
        </p>
        <ItemsConceptSheet />
        {/* Operative Combat Stats */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase text-zinc-400">
              <Swords className="h-3 w-3 text-rose-400" />
              Attack
            </div>
            <div className="mt-0.5 text-sm font-bold text-white">{stats.attack}</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase text-zinc-400">
              <Shield className="h-3 w-3 text-amber-400" />
              Defence
            </div>
            <div className="mt-0.5 text-sm font-bold text-white">{stats.defense}</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase text-zinc-400">
              <Wind className="h-3 w-3 text-emerald-400" />
              Speed
            </div>
            <div className="mt-0.5 text-sm font-bold text-white">
              +{(stats.speedBonus * 10).toFixed(0)}%
            </div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
            <div className="text-[10px] uppercase text-zinc-400">Max HP / Eng</div>
            <div className="mt-0.5 text-sm font-bold text-sky-300">
              {stats.maxHp} / {stats.maxEnergy}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase text-zinc-400">
              <Sparkles className="h-3 w-3 text-purple-400" />
              Pylons
            </div>
            <div className="mt-0.5 text-sm font-bold text-purple-300">
              {stats.pylonsActivated.length} / 4
            </div>
          </div>
        </div>

        {/* Field Inventory Consumables */}
        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            <Package className="h-3.5 w-3.5 text-sky-400" />
            Field Belt Inventory
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
              <div>
                <div className="text-xs font-bold text-white">Med-Pack [H]</div>
                <div className="text-[10px] text-zinc-400">Owned: {stats.medPacks} • +55 HP</div>
              </div>
              <button
                type="button"
                disabled={stats.medPacks <= 0 || (stats.hp >= stats.maxHp && stats.contamination <= 0)}
                onClick={() => onUseConsumable('med')}
                className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400 disabled:opacity-40"
              >
                Use
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
              <div>
                <div className="text-xs font-bold text-white">Capacitor [G]</div>
                <div className="text-[10px] text-zinc-400">Owned: {stats.energyCells} • +65 Eng</div>
              </div>
              <button
                type="button"
                disabled={stats.energyCells <= 0 || stats.energy >= stats.maxEnergy}
                onClick={() => onUseConsumable('cell')}
                className="rounded-lg border border-sky-500/40 bg-sky-950/50 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400 disabled:opacity-40"
              >
                Use
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
              <div>
                <div className="text-xs font-bold text-white">Antidote [N]</div>
                <div className="text-[10px] text-zinc-400">Owned: {stats.antidotes} • 60s Immune</div>
              </div>
              <button
                type="button"
                disabled={
                  stats.antidotes <= 0 ||
                  (stats.disease === 'none' && stats.contamination <= 0 && stats.immunityTimer > 30)
                }
                onClick={() => onUseConsumable('antidote')}
                className="rounded-lg border border-teal-500/40 bg-teal-950/50 px-2.5 py-1 text-xs font-semibold text-teal-300 hover:border-teal-400 disabled:opacity-40"
              >
                Use
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
              <div>
                <div className="text-xs font-bold text-white">Trauma Kit [6]</div>
                <div className="text-[10px] text-zinc-400">Owned: {stats.traumaKits} • 100% Heal</div>
              </div>
              <button
                type="button"
                disabled={
                  stats.traumaKits <= 0 ||
                  (stats.hp >= stats.maxHp && stats.disease === 'none' && stats.stamina >= stats.maxStamina)
                }
                onClick={() => onUseConsumable('trauma')}
                className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400 disabled:opacity-40"
              >
                Use
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
              <div>
                <div className="text-xs font-bold text-white">Stamina Surge [O]</div>
                <div className="text-[10px] text-zinc-400">Owned: {stats.staminaBoosts} • 18s Sprint</div>
              </div>
              <button
                type="button"
                disabled={stats.staminaBoosts <= 0}
                onClick={() => onUseConsumable('stamina')}
                className="rounded-lg border border-amber-500/40 bg-amber-950/50 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:border-amber-400 disabled:opacity-40"
              >
                Use
              </button>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
              <div>
                <div className="text-xs font-bold text-white">Battery Pack [I]</div>
                <div className="text-[10px] text-zinc-400">
                  Charge: {Math.round(stats.batteryCharge)}% • Recharges
                </div>
              </div>
              <button
                type="button"
                disabled={stats.batteryCharge < 15 || stats.energy >= stats.maxEnergy}
                onClick={() => onUseConsumable('battery')}
                className="rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-2.5 py-1 text-xs font-semibold text-cyan-300 hover:border-cyan-400 disabled:opacity-40"
              >
                Drain
              </button>
            </div>
          </div>
        </div>

        {/* Materials & Crafting */}
        <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-950/20 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Hammer className="h-3.5 w-3.5" />
            Materials &amp; Crafting
          </div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {MATERIALS.map((material) => (
              <span
                key={material.id}
                title={material.description}
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-semibold text-zinc-200"
              >
                {material.glyph} {material.name}: {stats.materials[material.id]}
              </span>
            ))}
          </div>
          <p className="mb-2 text-[10px] text-zinc-400">
            Defeated hostiles drop salvage materials. Crafting stabilises supplies — it does not fix the towers.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CRAFT_RECIPES.map((recipe) => {
              const ready = canCraft(stats.materials, recipe);
              const missing = missingMaterials(stats.materials, recipe);
              const costLabel = Object.entries(recipe.cost)
                .map(([id, amount]) => `${amount} ${MATERIALS.find((m) => m.id === id)?.name ?? id}`)
                .join(' + ');
              return (
                <div
                  key={recipe.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">{recipe.name}</div>
                    <div className="text-[10px] text-zinc-400">
                      {costLabel} → {recipe.outputLabel}
                      {!ready && missing.length > 0
                        ? ` · missing ${missing.map((m) => `${m.name} ${m.have}/${m.need}`).join(', ')}`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => onCraftItem(recipe.id)}
                    className="shrink-0 rounded-lg border border-amber-500/40 bg-amber-950/50 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:border-amber-400 disabled:opacity-40"
                  >
                    Craft
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Supply Catalog */}
        <div className="mt-4 max-h-60 space-y-2 overflow-y-auto pr-1">
          {SHOP_ITEMS.map((item) => {
            const owned = item.kind === 'upgrade' && stats.ownedUpgrades.includes(item.id);
            const canAfford = stats.coins >= item.cost;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{item.name}</span>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                      {item.statEffect}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">{item.description}</div>
                </div>
                <button
                  type="button"
                  disabled={owned || !canAfford}
                  onClick={() => onBuyItem(item.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    owned
                      ? 'border border-emerald-500/40 bg-emerald-950/40 text-emerald-400'
                      : canAfford
                        ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                        : 'border border-zinc-800 bg-zinc-950 text-zinc-500'
                  }`}
                >
                  {owned ? 'Equipped' : canAfford ? `Buy · ${item.cost} Shards` : `Need ${item.cost - stats.coins} more · ${item.cost} Shards`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
