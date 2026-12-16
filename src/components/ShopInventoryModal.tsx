import React, { useRef, useState } from 'react';
import { Award, Hammer, Package, ShoppingBag, Store, X } from 'lucide-react';
import { PlayerStats } from '../types/game';
import { SHOP_ITEMS } from '../game/canon';
import { CRAFT_RECIPES, MATERIALS, canCraft, missingMaterials } from '../game/crafting';
import { SURVIVAL_ITEMS } from '../game/survival';
import {
  BAIT_ITEMS, COOKED_FISH, FIELD_TOOLS, bestRod, fieldToolQuote,
  fishCodexView, hasCookKit,
} from '../game/fieldTools';
import {
  CROPS, GATHER_FOODS, GATHER_MATERIALS, GATHER_RECIPES, GATHER_TOOLS,
  gatherMaterialById, gatheringView,
} from '../game/gathering';
import { fieldAchievements } from '../game/fieldAchievements';
import { useFocusTrap } from './accessibility';
import { UnityBackground } from './UnityBackground';
import { ItemsConceptSheet } from './HandoverMedia';
import { RarityTag, rarityFrameStyle } from './RarityTag';
import { RARITY_LIST } from '../game/rarity';
import type { SeamFenceView } from '../game/seamFence';
import { consentSurfaceForShopItem } from '../game/morality';

type ShopTab = 'catalog' | 'belt' | 'fishing' | 'gathering' | 'achievements';

interface ShopInventoryModalProps {
  stats: PlayerStats;
  onBuyItem: (itemId: string) => void;
  onCraftItem: (recipeId: string) => void;
  onFieldToolAction: (action: 'buy-tool' | 'buy-bait' | 'cook' | 'eat' | 'sell', id: string) => void;
  onGatheringAction: (action: 'buy-tool' | 'buy-seed' | 'craft' | 'eat' | 'sell', id: string) => void;
  onUseConsumable: (kind: 'med' | 'cell' | 'antidote' | 'trauma' | 'stamina' | 'battery' | 'food' | 'drink' | 'mask') => void;
  /** Opens the display-only marketplace/inventory shell over this modal. */
  onOpenMarketplace?: () => void;
  /** Region/morality till quote (engine.shopTill) — display = debit. */
  priceFor?: (basePrice: number, side: 'buy' | 'sell') => number;
  tillLabel?: string;
  /** Seam Fence panel (engine.seamFencePanelView); null away from
   *  the Dark-region keeper. Prices are the fence till quotes. */
  seamFence?: SeamFenceView;
  /** Spirit-consent gate for premium (rare+) stock
   *  (engine.spiritConsentGate('shop-premium')). Essential stock,
   *  seeds, selling and repair of owned tools always trade. */
  premiumGate?: { allowed: boolean; reason: string };
  onFenceBuy?: () => void;
  onFenceSell?: (id: string) => void;
  onClose: () => void;
}

export const ShopInventoryModal: React.FC<ShopInventoryModalProps> = ({
  stats,
  onBuyItem,
  onCraftItem,
  onFieldToolAction,
  onGatheringAction,
  onUseConsumable,
  onOpenMarketplace,
  priceFor,
  tillLabel,
  seamFence,
  premiumGate,
  onFenceBuy,
  onFenceSell,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const till = (basePrice: number, side: 'buy' | 'sell' = 'buy') =>
    priceFor ? priceFor(basePrice, side) : basePrice;
  const premiumWithheld = (item: { rarity?: string | null }) =>
    consentSurfaceForShopItem(item) === 'shop-premium'
    && premiumGate !== undefined && !premiumGate.allowed;
  const [tab, setTab] = useState<ShopTab>('catalog');
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'upgrade' | 'consumable'>('all');
  const [showStatsDrawer, setShowStatsDrawer] = useState(false);
  const [beltSubTab, setBeltSubTab] = useState<'medical' | 'survival'>('medical');
  const [fishingSubTab, setFishingSubTab] = useState<'gear' | 'codex'>('gear');
  const [gatherSubTab, setGatherSubTab] = useState<'garden' | 'crafting'>('garden');
  useFocusTrap(panelRef, { onEscape: onClose });
  // Derived from existing save counters; display-only, no rewards.
  const fieldProgress = fieldAchievements({
    fieldTools: stats.fieldTools, gathering: stats.gathering,
  });

  const tabs: { id: ShopTab; label: string }[] = [
    { id: 'catalog', label: 'Shop' },
    { id: 'belt', label: 'Belt' },
    { id: 'fishing', label: 'Fishing' },
    { id: 'gathering', label: 'Gather & Craft' },
    { id: 'achievements', label: `Awards (${fieldProgress.unlocked}/${fieldProgress.total})` },
  ];

  return (
    <div className="sleeves-shell pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4">
      <UnityBackground context="pause" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="shop-title" tabIndex={-1} className="sleeves-glass sleeves-circuit relative z-10 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl p-3.5 shadow-2xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b sleeves-hud-border pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="shrink-0 rounded-lg bg-emerald-500/20 p-2 text-emerald-400">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 id="shop-title" className="sleeves-heading">
                Rebind Supply Shop &amp; Inventory
              </h3>
              <p className="text-[11px] sleeves-hud-muted">
                Spend gathered Shards on Sleeve upgrades and field consumables [B]
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1.5 text-xs font-bold text-emerald-300">
              {stats.coins.toLocaleString('en-GB')} Shards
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
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 sleeves-hud-muted sleeves-hud-hover-track sleeves-hud-hover-text"
              aria-label="Close Shop"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Shop and inventory sections">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              onClick={() => setTab(entry.id)}
              className={`min-h-11 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                tab === entry.id
                  ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                  : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="mt-2.5 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {tab === 'catalog' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border sleeves-hud-border sleeves-hud-inset px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sleeves-hud-text">
                  <span>ATK <strong>{stats.attack}</strong></span>
                  <span>DEF <strong>{stats.defense}</strong></span>
                  <span>SPD <strong>+{(stats.speedBonus * 10).toFixed(0)}%</strong></span>
                  <span>HP/Eng <strong>{stats.maxHp}/{stats.maxEnergy}</strong></span>
                  <span>Pylons <strong>{stats.pylonsActivated.length}/4</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Filter shop stock"
                    value={catalogFilter}
                    onChange={(e) => setCatalogFilter(e.target.value as 'all' | 'upgrade' | 'consumable')}
                    className="sleeves-select min-h-11 text-xs"
                  >
                    <option value="all">All Stock ({SHOP_ITEMS.length})</option>
                    <option value="upgrade">Upgrades</option>
                    <option value="consumable">Supplies</option>
                  </select>
                  <button
                    type="button"
                    aria-expanded={showStatsDrawer}
                    onClick={() => setShowStatsDrawer((v) => !v)}
                    className="sleeves-chip min-h-11 px-2.5 text-[11px] font-semibold"
                  >
                    {showStatsDrawer ? 'Hide Sheet' : 'Concept & Key'}
                  </button>
                </div>
              </div>
              {showStatsDrawer && (
                <div className="space-y-2 rounded-xl border sleeves-hud-border sleeves-hud-inset p-2.5">
                  <p className="sleeves-currency-note">
                    Shards are in-game only, earned in play and spent only in this shop. Shards never convert to credits or paid balance.
                  </p>
                  <ItemsConceptSheet />
                  <div className="flex flex-wrap items-center gap-1.5" aria-label="Rarity tiers, lowest to highest">
                    <span className="text-[10px] font-bold uppercase tracking-wider sleeves-hud-muted">Rarity</span>
                    {RARITY_LIST.map((tier) => (
                      <RarityTag key={tier.id} rarity={tier.id} />
                    ))}
                  </div>
                </div>
              )}
              {tillLabel && (
                <p data-shop-till className="text-[11px] font-semibold text-emerald-300">
                  {tillLabel} · prices follow your standing and region; the till always trades.
                </p>
              )}
              {seamFence && (
                <section
                  data-seam-fence
                  aria-label="Seam Fence black-market till"
                  className="rounded-xl border border-violet-500/40 bg-violet-950/30 p-3"
                >
                  <h4 className="text-xs font-bold text-violet-200">
                    {seamFence.title} · {seamFence.keeperName} · {seamFence.hoursLabel}
                    {seamFence.open ? '' : ' · shut'}
                  </h4>
                  <p className="mt-1 text-[11px] sleeves-hud-soft">{seamFence.note}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={!seamFence.open || !seamFence.buy.itemId}
                      onClick={() => onFenceBuy?.()}
                      className="min-h-11 min-w-11 rounded-lg border border-violet-400/50 bg-violet-900/50 px-3 py-1.5 text-xs font-bold text-violet-100 hover:border-violet-300 disabled:opacity-40"
                    >
                      {seamFence.buy.label}
                    </button>
                    {seamFence.sellRows.map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        disabled={!seamFence.open}
                        onClick={() => onFenceSell?.(row.id)}
                        className="min-h-11 min-w-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-1.5 text-xs font-semibold sleeves-hud-text hover:border-violet-300 disabled:opacity-40"
                      >
                        {row.label}
                      </button>
                    ))}
                  </div>
                  {seamFence.sellRows.length === 0 && (
                    <p className="mt-1.5 text-[11px] sleeves-hud-muted">
                      ◆ Nothing carried the fence buys — gather materials or garden food first.
                    </p>
                  )}
                </section>
              )}

              {/* Supply Catalog */}
              <div className="space-y-2">
                {SHOP_ITEMS.filter((item) => catalogFilter === 'all' || item.kind === catalogFilter).map((item) => {
                  const owned = item.kind === 'upgrade' && stats.ownedUpgrades.includes(item.id);
                  const waits = !owned && premiumWithheld(item);
                  const price = till(item.cost);
                  const canAfford = stats.coins >= price;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border sleeves-hud-border sleeves-hud-inset p-2.5 sm:flex-nowrap"
                      style={rarityFrameStyle(item.rarity)}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold sleeves-hud-text">{item.name}</span>
                          <RarityTag rarity={item.rarity} />
                          <span className="rounded sleeves-hud-inset px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                            {item.statEffect}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] sleeves-hud-muted">{item.description}</div>
                      </div>
                      <button
                        type="button"
                        disabled={owned || waits || !canAfford}
                        aria-label={waits ? `Buy ${item.name} waits — ${premiumGate?.reason}` : undefined}
                        onClick={() => onBuyItem(item.id)}
                        className={`min-h-11 shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          owned
                            ? 'border border-emerald-500/40 bg-emerald-950/40 text-emerald-400'
                            : canAfford
                              ? 'bg-emerald-500 sleeves-hud-on-accent hover:bg-emerald-400'
                              : 'border sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                        }`}
                      >
                        {owned ? '◆ Equipped' : waits ? '◆ Premium waits — consent withheld' : canAfford ? `◆ Buy · ${price} Shards` : `◆ Need ${price - stats.coins} more · ${price}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'belt' && (
            <>
              <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Belt subsections">
                <button
                  type="button"
                  aria-pressed={beltSubTab === 'medical'}
                  onClick={() => setBeltSubTab('medical')}
                  className={`min-h-11 rounded-lg border px-3 py-1 text-xs font-bold ${
                    beltSubTab === 'medical'
                      ? 'border-sky-400 bg-sky-950/60 text-sky-200'
                      : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                  }`}
                >
                  Medical &amp; Energy
                </button>
                <button
                  type="button"
                  aria-pressed={beltSubTab === 'survival'}
                  onClick={() => setBeltSubTab('survival')}
                  className={`min-h-11 rounded-lg border px-3 py-1 text-xs font-bold ${
                    beltSubTab === 'survival'
                      ? 'border-orange-400 bg-orange-950/60 text-orange-200'
                      : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                  }`}
                >
                  Food, Water &amp; Scent
                </button>
              </div>
              {beltSubTab === 'medical' && (
              <div className="rounded-xl border sleeves-hud-border sleeves-hud-inset p-3">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider sleeves-hud-muted">
                  <Package className="h-3.5 w-3.5 text-sky-400" />
                  Field Belt Inventory
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2">
                    <div>
                      <div className="text-xs font-bold sleeves-hud-text">Med-Pack [H]</div>
                      <div className="text-[10px] sleeves-hud-muted">Owned: {stats.medPacks} • +55 HP</div>
                    </div>
                    <button
                      type="button"
                      disabled={stats.medPacks <= 0 || (stats.hp >= stats.maxHp && stats.contamination <= 0)}
                      onClick={() => onUseConsumable('med')}
                      className="min-h-11 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400 disabled:opacity-40"
                    >
                      Use
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2">
                    <div>
                      <div className="text-xs font-bold sleeves-hud-text">Capacitor [G]</div>
                      <div className="text-[10px] sleeves-hud-muted">Owned: {stats.energyCells} • +65 Eng</div>
                    </div>
                    <button
                      type="button"
                      disabled={stats.energyCells <= 0 || stats.energy >= stats.maxEnergy}
                      onClick={() => onUseConsumable('cell')}
                      className="min-h-11 rounded-lg border border-sky-500/40 bg-sky-950/50 px-3 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400 disabled:opacity-40"
                    >
                      Use
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2">
                    <div>
                      <div className="text-xs font-bold sleeves-hud-text">Antidote [N]</div>
                      <div className="text-[10px] sleeves-hud-muted">Owned: {stats.antidotes} • 60s Immune</div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        stats.antidotes <= 0 ||
                        (stats.disease === 'none' && stats.contamination <= 0 && stats.immunityTimer > 30)
                      }
                      onClick={() => onUseConsumable('antidote')}
                      className="min-h-11 rounded-lg border border-teal-500/40 bg-teal-950/50 px-3 py-1 text-xs font-semibold text-teal-300 hover:border-teal-400 disabled:opacity-40"
                    >
                      Use
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2">
                    <div>
                      <div className="text-xs font-bold sleeves-hud-text">Trauma Kit [6]</div>
                      <div className="text-[10px] sleeves-hud-muted">Owned: {stats.traumaKits} • 100% Heal</div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        stats.traumaKits <= 0 ||
                        (stats.hp >= stats.maxHp && stats.disease === 'none' && stats.stamina >= stats.maxStamina)
                      }
                      onClick={() => onUseConsumable('trauma')}
                      className="min-h-11 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400 disabled:opacity-40"
                    >
                      Use
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2">
                    <div>
                      <div className="text-xs font-bold sleeves-hud-text">Stamina Surge [O]</div>
                      <div className="text-[10px] sleeves-hud-muted">Owned: {stats.staminaBoosts} • 18s Sprint</div>
                    </div>
                    <button
                      type="button"
                      disabled={stats.staminaBoosts <= 0}
                      onClick={() => onUseConsumable('stamina')}
                      className="min-h-11 rounded-lg border border-amber-500/40 bg-amber-950/50 px-3 py-1 text-xs font-semibold text-amber-300 hover:border-amber-400 disabled:opacity-40"
                    >
                      Use
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2">
                    <div>
                      <div className="text-xs font-bold sleeves-hud-text">Battery Pack [I]</div>
                      <div className="text-[10px] sleeves-hud-muted">
                        Charge: {Math.round(stats.batteryCharge)}% • Recharges
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={stats.batteryCharge < 15 || stats.energy >= stats.maxEnergy}
                      onClick={() => onUseConsumable('battery')}
                      className="min-h-11 rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-3 py-1 text-xs font-semibold text-cyan-300 hover:border-cyan-400 disabled:opacity-40"
                    >
                      Drain
                    </button>
                  </div>
                </div>
              </div>
              )}

              {beltSubTab === 'survival' && (
              <div className="rounded-xl border border-orange-500/30 bg-orange-950/20 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-300">
                  <Package className="h-3.5 w-3.5" />
                  Food, Water &amp; Scent — hunger {Math.round(stats.hunger)} · thirst {Math.round(stats.thirst)} · {stats.scentLabel}
                </div>
                <p className="mb-2 text-[10px] sleeves-hud-muted">
                  Eat [7], drink [8], mask scent [9]. Forage, wells, ponds and springs in the
                  world are free; rain, snow and ash wash scent away.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {SURVIVAL_ITEMS.map((item) => {
                    const carried = stats.survivalItems[item.id] || 0;
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2">
                        <div>
                          <div className="text-xs font-bold sleeves-hud-text">{item.glyph} {item.name}</div>
                          <div className="text-[10px] sleeves-hud-muted">
                            Owned: {carried}
                            {item.hunger ? ` • +${item.hunger} hunger` : ''}
                            {item.thirst ? ` • +${item.thirst} thirst` : ''}
                            {item.maskSeconds ? ' • scent masked 3m' : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={carried <= 0}
                          onClick={() => onUseConsumable(
                            item.kind === 'food' ? 'food' : item.kind === 'drink' ? 'drink' : 'mask')}
                          className="min-h-11 rounded-lg border border-orange-500/40 bg-orange-950/50 px-3 py-1 text-xs font-semibold text-orange-300 hover:border-orange-400 disabled:opacity-40"
                        >
                          Use
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}
            </>
          )}

          {tab === 'fishing' && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  <Package className="h-3.5 w-3.5" />
                  Field Tools &amp; Fishing · Rod: {bestRod(stats.fieldTools)?.name ?? 'none'} · caught {stats.fieldTools.totalCaught} · {stats.fieldTools.caughtSpecies.length}/5
                </div>
                <div className="flex gap-1.5">
                  <button type="button" aria-pressed={fishingSubTab === 'gear'} onClick={() => setFishingSubTab('gear')} className={`sleeves-chip min-h-11 px-2.5 text-xs ${fishingSubTab === 'gear' ? 'sleeves-chip-active' : ''}`}>Rods &amp; Bait</button>
                  <button type="button" aria-pressed={fishingSubTab === 'codex'} onClick={() => setFishingSubTab('codex')} className={`sleeves-chip min-h-11 px-2.5 text-xs ${fishingSubTab === 'codex' ? 'sleeves-chip-active' : ''}`}>Fish Codex</button>
                </div>
              </div>
              {fishingSubTab === 'gear' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {FIELD_TOOLS.map((tool) => {
                  const owned = stats.fieldTools.ownedTools.includes(tool.id);
                  // Rod trade-in is real (old rod removed, credit off
                  // the base before the till): display the net till
                  // price the engine will debit, never the full price.
                  const quote = fieldToolQuote(stats.fieldTools, tool.id, {
                    currency: 'shards', priceMultiplier: 1,
                  });
                  const netPrice = quote ? till(quote.netBasePrice) : till(tool.priceShards);
                  const waits = !owned && premiumWithheld(tool);
                  return (
                    <div key={tool.id} className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2" style={rarityFrameStyle(tool.rarity)}>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                          {tool.glyph} {tool.name} <RarityTag rarity={tool.rarity} />
                        </div>
                        <div className="text-[10px] sleeves-hud-muted">
                          {tool.kind === 'rod'
                            ? `Catch ${Math.round(tool.catchChance * 100)}% · up to ${tool.maxFishRarity?.toUpperCase()} fish`
                            : 'Cook raw fish anywhere'}
                        </div>
                      </div>
                      <button type="button" disabled={owned || waits || stats.coins < netPrice}
                        aria-label={waits ? `Buy ${tool.name} waits — ${premiumGate?.reason}` : undefined}
                        onClick={() => onFieldToolAction('buy-tool', tool.id)}
                        className="min-h-11 shrink-0 rounded-lg border border-sky-500/40 bg-sky-950/50 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400 disabled:opacity-40">
                        {owned ? '◆ Owned'
                          : waits ? '◆ Premium waits — consent withheld'
                          : quote?.tradeIn
                            ? `◆ Buy · ${netPrice} Shards · trade-in ${quote.tradeIn.name} −${quote.tradeInCredit}`
                            : `◆ Buy · ${netPrice} Shards`}
                      </button>
                    </div>
                  );
                })}
                {BAIT_ITEMS.map((bait) => { const waits = premiumWithheld(bait); return (
                  <div key={bait.id} className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2" style={rarityFrameStyle(bait.rarity)}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                        {bait.glyph} {bait.name} <RarityTag rarity={bait.rarity} />
                      </div>
                      <div className="text-[10px] sleeves-hud-muted">
                        Pack of {bait.packCount} · carried {stats.fieldTools.bait[bait.id] || 0} · +{Math.round(bait.catchBonus * 100)}% catch
                      </div>
                    </div>
                    <button type="button" disabled={waits || stats.coins < till(bait.priceShards)}
                      aria-label={waits ? `Buy ${bait.name} waits — ${premiumGate?.reason}` : undefined}
                      onClick={() => onFieldToolAction('buy-bait', bait.id)}
                      className="min-h-11 shrink-0 rounded-lg border border-sky-500/40 bg-sky-950/50 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400 disabled:opacity-40">
                      {waits ? '◆ Premium waits — consent withheld' : `◆ Buy pack · ${till(bait.priceShards)} Shards`}
                    </button>
                  </div>
                ); })}
              </div>
              )}
              {fishingSubTab === 'codex' && (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {fishCodexView(stats.fieldTools).map((fish) => (
                  <div key={fish.id} className="rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2" style={rarityFrameStyle(fish.rarity)}>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                      {fish.glyph} {fish.caught ? fish.name : `??? (${fish.rarity.toUpperCase()} fish)`} <RarityTag rarity={fish.rarity} />
                    </div>
                    <div className="text-[10px] sleeves-hud-muted">
                      Carried {fish.carried} · raw +{fish.hunger} hunger · sell {till(fish.sellShards, 'sell')} Shards
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <button type="button" disabled={fish.carried <= 0} onClick={() => onFieldToolAction('eat', fish.id)}
                        className="min-h-11 rounded-lg border border-orange-500/40 bg-orange-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-300 disabled:opacity-40">Eat raw</button>
                      <button type="button" disabled={fish.carried <= 0 || !hasCookKit(stats.fieldTools)} onClick={() => onFieldToolAction('cook', fish.id)}
                        className="min-h-11 rounded-lg border border-amber-500/40 bg-amber-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 disabled:opacity-40">
                        {hasCookKit(stats.fieldTools) ? 'Cook' : 'Cook (kit)'}
                      </button>
                      <button type="button" disabled={fish.carried <= 0} onClick={() => onFieldToolAction('sell', fish.id)}
                        className="min-h-11 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 disabled:opacity-40">◆ Sell · {till(fish.sellShards, 'sell')}</button>
                    </div>
                  </div>
                ))}
                <div className="rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2">
                  <div className="text-xs font-bold sleeves-hud-text">{COOKED_FISH.glyph} {COOKED_FISH.name}</div>
                  <div className="text-[10px] sleeves-hud-muted">
                    Carried {stats.fieldTools.cookedFish} · +{COOKED_FISH.hunger} hunger · sell {till(COOKED_FISH.sellShards, 'sell')} Shards
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button type="button" disabled={stats.fieldTools.cookedFish <= 0} onClick={() => onFieldToolAction('eat', COOKED_FISH.id)}
                      className="min-h-11 rounded-lg border border-orange-500/40 bg-orange-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-300 disabled:opacity-40">Eat</button>
                    <button type="button" disabled={stats.fieldTools.cookedFish <= 0} onClick={() => onFieldToolAction('sell', COOKED_FISH.id)}
                      className="min-h-11 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 disabled:opacity-40">◆ Sell · {till(COOKED_FISH.sellShards, 'sell')}</button>
                  </div>
                </div>
              </div>
              )}
            </div>
          )}

          {tab === 'gathering' && (
            <>
              <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Gathering subsections">
                <button
                  type="button"
                  aria-pressed={gatherSubTab === 'garden'}
                  onClick={() => setGatherSubTab('garden')}
                  className={`min-h-11 rounded-lg border px-3 py-1 text-xs font-bold ${
                    gatherSubTab === 'garden'
                      ? 'border-lime-400 bg-lime-950/60 text-lime-200'
                      : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                  }`}
                >
                  Tools, Seeds &amp; Garden
                </button>
                <button
                  type="button"
                  aria-pressed={gatherSubTab === 'crafting'}
                  onClick={() => setGatherSubTab('crafting')}
                  className={`min-h-11 rounded-lg border px-3 py-1 text-xs font-bold ${
                    gatherSubTab === 'crafting'
                      ? 'border-amber-400 bg-amber-950/60 text-amber-200'
                      : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                  }`}
                >
                  Materials &amp; Crafting
                </button>
              </div>
              {gatherSubTab === 'garden' && (
              <div className="rounded-xl border border-lime-500/30 bg-lime-950/20 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-lime-300">
                  <Hammer className="h-3.5 w-3.5" />
                  Digging, Gardening &amp; Harvest Tools — plots growing {gatheringView(stats.gathering).plotsGrowing}
                  {' '}· ready {gatheringView(stats.gathering).plotsReady}
                  {' '}· holes refilling {gatheringView(stats.gathering).holesRefilling}
                </div>
                <p className="mb-2 text-[10px] sleeves-hud-muted">
                  Dig, plant and gather only at marked spots in the world [E] — roads, settlements and
                  the map are never dug, and holes refill themselves. Tools wear with use; buying a
                  damaged tool repairs it.
                </p>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {GATHER_MATERIALS.map((material) => (
                    <span key={material.id} title={material.description}
                      className="inline-flex items-center gap-1.5 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 py-1 text-[11px] font-semibold sleeves-hud-text"
                      style={rarityFrameStyle(material.rarity)}>
                      {material.glyph} {material.name}: {stats.gathering.materials[material.id] || 0}
                      <RarityTag rarity={material.rarity} />
                      {(stats.gathering.materials[material.id] || 0) > 0 && (
                        <button type="button" onClick={() => onGatheringAction('sell', material.id)}
                          className="min-h-11 rounded border border-emerald-500/40 bg-emerald-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          ◆ Sell · {till(material.sellShards, 'sell')}
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {GATHER_TOOLS.map((tool) => {
                    const durability = stats.gathering.tools[tool.id];
                    const owned = durability !== undefined;
                    const repairCost = owned
                      ? Math.max(1, Math.ceil(tool.priceShards * (1 - durability / tool.maxDurability)))
                      : tool.priceShards;
                    const waits = !owned && premiumWithheld(tool);
                    return (
                      <div key={tool.id} className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2"
                        style={rarityFrameStyle(tool.rarity)}>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                            {tool.glyph} {tool.name} <RarityTag rarity={tool.rarity} />
                          </div>
                          <div className="text-[10px] sleeves-hud-muted">
                            {owned ? `Durability ${durability}/${tool.maxDurability}` : `Durability ${tool.maxDurability}`}
                            {' '}· +{tool.yieldBonus} yield · {tool.description}
                          </div>
                        </div>
                        <button type="button"
                          disabled={waits || (owned && durability >= tool.maxDurability) || stats.coins < till(repairCost)}
                          aria-label={waits ? `Buy ${tool.name} waits — ${premiumGate?.reason}` : undefined}
                          onClick={() => onGatheringAction('buy-tool', tool.id)}
                          className="min-h-11 shrink-0 rounded-lg border border-lime-500/40 bg-lime-950/50 px-2.5 py-1 text-xs font-semibold text-lime-300 disabled:opacity-40">
                          {owned && durability >= tool.maxDurability ? '◆ Owned'
                            : waits ? '◆ Premium waits — consent withheld'
                            : owned ? `◆ Repair · ${till(repairCost)}` : `◆ Buy · ${till(tool.priceShards)} Shards`}
                        </button>
                      </div>
                    );
                  })}
                  {CROPS.map((crop) => (
                    <div key={crop.id} className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2"
                      style={rarityFrameStyle(crop.rarity)}>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                          {crop.glyph} {crop.name} Seed <RarityTag rarity={crop.rarity} />
                        </div>
                        <div className="text-[10px] sleeves-hud-muted">
                          Pack of {crop.seedPack} · carried {stats.gathering.materials[crop.seedId] || 0}
                          {' '}· grows in {(crop.growSeconds / 720).toFixed(2)} day(s)
                        </div>
                      </div>
                      <button type="button" disabled={stats.coins < till(crop.seedPriceShards)}
                        onClick={() => onGatheringAction('buy-seed', crop.id)}
                        className="min-h-11 shrink-0 rounded-lg border border-lime-500/40 bg-lime-950/50 px-2.5 py-1 text-xs font-semibold text-lime-300 disabled:opacity-40">
                        ◆ Buy · {till(crop.seedPriceShards)} Shards
                      </button>
                    </div>
                  ))}
                  {GATHER_FOODS.map((food) => {
                    const carried = stats.gathering.foods[food.id] || 0;
                    return (
                      <div key={food.id} className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2"
                        style={rarityFrameStyle(food.rarity)}>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                            {food.glyph} {food.name} <RarityTag rarity={food.rarity} />
                          </div>
                          <div className="text-[10px] sleeves-hud-muted">
                            Carried {carried} · +{food.hunger} hunger · garden-grown
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <button type="button" disabled={carried <= 0}
                            onClick={() => onGatheringAction('eat', food.id)}
                            className="min-h-8 rounded-lg border border-orange-500/40 bg-orange-950/50 px-2 py-0.5 text-[11px] font-semibold text-orange-300 disabled:opacity-40">Eat</button>
                          <button type="button" disabled={carried <= 0}
                            onClick={() => onGatheringAction('sell', food.id)}
                            className="min-h-11 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 disabled:opacity-40">◆ Sell · {till(food.sellShards, 'sell')}</button>
                        </div>
                      </div>
                    );
                  })}
                  {GATHER_RECIPES.map((recipe) => {
                    const owned = (recipe.output.kind === 'armour' || recipe.output.kind === 'weapon')
                      && stats.ownedUpgrades.includes(recipe.output.id);
                    const missing = Object.entries(recipe.cost)
                      .filter(([id, amount]) => (stats.gathering.materials[id] || 0) < amount);
                    const costLabel = Object.entries(recipe.cost)
                      .map(([id, amount]) => `${amount} ${gatherMaterialById(id)?.name ?? id} (${stats.gathering.materials[id] || 0})`)
                      .join(' + ');
                    return (
                      <div key={recipe.id} className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2"
                        style={rarityFrameStyle(recipe.rarity)}>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                            {recipe.name} <RarityTag rarity={recipe.rarity} />
                          </div>
                          <div className="text-[10px] sleeves-hud-muted">
                            {costLabel} · {recipe.description}
                          </div>
                        </div>
                        <button type="button" disabled={owned || missing.length > 0}
                          onClick={() => onGatheringAction('craft', recipe.id)}
                          className="min-h-11 shrink-0 rounded-lg border border-amber-500/40 bg-amber-950/50 px-2.5 py-1 text-xs font-semibold text-amber-300 disabled:opacity-40">
                          {owned ? '◆ Owned' : missing.length ? '◆ Missing' : '◆ Craft · materials only'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}

              {gatherSubTab === 'crafting' && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  <Hammer className="h-3.5 w-3.5" />
                  Materials &amp; Crafting
                </div>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {MATERIALS.map((material) => (
                    <span
                      key={material.id}
                      title={material.description}
                      className="inline-flex items-center gap-1.5 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 py-1 text-[11px] font-semibold sleeves-hud-text"
                      style={rarityFrameStyle(material.rarity)}
                    >
                      {material.glyph} {material.name}: {stats.materials[material.id]}
                      <RarityTag rarity={material.rarity} />
                    </span>
                  ))}
                </div>
                <p className="mb-2 text-[10px] sleeves-hud-muted">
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
                        className="flex items-center justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2"
                        style={rarityFrameStyle(recipe.rarity)}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                            {recipe.name} <RarityTag rarity={recipe.rarity} />
                          </div>
                          <div className="text-[10px] sleeves-hud-muted">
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
                          className="min-h-11 shrink-0 rounded-lg border border-amber-500/40 bg-amber-950/50 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:border-amber-400 disabled:opacity-40"
                        >
                          ◆ Craft · materials only · no Shards
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}
            </>
          )}

          {tab === 'achievements' && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                <Award className="h-3.5 w-3.5" />
                Field Achievements — {fieldProgress.unlocked}/{fieldProgress.total} unlocked
                {fieldProgress.next ? ` · next: ${fieldProgress.next.title}` : ' · all complete'}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {fieldProgress.achievements.map((row) => (
                  <div
                    key={row.id}
                    className={`rounded-lg border px-3 py-2 ${row.unlocked
                      ? 'border-cyan-400/50 bg-cyan-950/40'
                      : 'sleeves-hud-border sleeves-hud-inset'}`}
                  >
                    <div className="text-xs font-bold sleeves-hud-text">
                      {row.glyph} {row.title}
                      <span className="ml-2 text-[10px] font-semibold text-cyan-300">
                        {row.unlocked ? 'UNLOCKED' : `${row.current}/${row.target}`}
                      </span>
                    </div>
                    <div className="text-[10px] sleeves-hud-muted">{row.description}</div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[10px] sleeves-hud-muted">
                Commendations only — no Shards, items or power. Bait also drops from
                supply crates, and touch players cast with the FISH button at a pond or spring.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
