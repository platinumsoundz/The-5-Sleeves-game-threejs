import React from 'react';
import { Package, Shield, ShoppingBag, Sparkles, Swords, Wind, X } from 'lucide-react';
import { PlayerStats } from '../types/game';
import { SHOP_ITEMS } from '../game/canon';

interface ShopInventoryModalProps {
  stats: PlayerStats;
  onBuyItem: (itemId: string) => void;
  onUseConsumable: (kind: 'med' | 'cell' | 'antidote' | 'trauma' | 'stamina' | 'battery') => void;
  onClose: () => void;
}

export const ShopInventoryModal: React.FC<ShopInventoryModalProps> = ({
  stats,
  onBuyItem,
  onUseConsumable,
  onClose,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/80 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-emerald-500/20 p-2 text-emerald-400">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                Rebind Supply Shop &amp; Inventory
              </h3>
              <p className="text-[11px] text-zinc-400">
                Spend gathered Shards on Sleeve upgrades and field consumables [B]
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-1 text-xs font-bold text-emerald-300">
              {stats.coins} Shards
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              aria-label="Close Shop"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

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
                  {owned ? 'Equipped' : `${item.cost} Shards`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
