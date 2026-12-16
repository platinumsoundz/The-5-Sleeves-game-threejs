import React, { useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  ARMOUR_ITEMS, ARMOUR_SLOTS, ARMOUR_SLOT_LABELS, ENCHANTMENTS,
  applyEnchantment, armourAbilities, armourBonuses, armourById, armourCard,
  armourShardPrice, armourShardSellPrice, armourShopStock, buyArmour,
  enchantmentFitsSlot, equipArmour, filterArmourItems, isEquipped,
  removeEnchantment, sellArmour, unequipArmour,
  type ArmourSlot, type ArmourSort, type ArmourState, type ArmouryCommitStatus,
} from '../game/armourAccessories';
import { RARITY_LIST, type RarityId } from '../game/rarity';
import { consentSurfaceForShopItem } from '../game/morality';
import { RarityTag, rarityFrameStyle } from './RarityTag';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface ArmouryPanelProps {
  state: ArmourState;
  level: number;
  /** Shard balance; tier-table base prices pass through the morality
   *  till below (in-game Shards only, never converted/paid balance). */
  balance: number;
  /** Region/morality till quote (engine.shopTill) — display = debit,
   *  same single quote source as the Supply Shop. Absent (engine not
   *  ready) falls back to the flat tier price, as the shop modal does. */
  priceFor?: (basePrice: number, side: 'buy' | 'sell') => number;
  tillLabel?: string;
  /** Spirit-consent gate for premium (rare+) stock
   *  (engine.spiritConsentGate('shop-premium')). Essential
   *  common/uncommon stock and selling always trade — no soft-lock,
   *  willTrade always; a light deed restores consent. */
  premiumGate?: { allowed: boolean; reason: string };
  /** Host commits transactionally (stale-tab guard, charge, save,
   *  refund on write failure) and reports the outcome for the notice. */
  onChange: (state: ArmourState, balance: number) => ArmouryCommitStatus;
  onClose: () => void;
}

type Tab = 'owned' | 'shop' | 'catalogue';

/**
 * Armoury: 12-slot armour/accessories with rarity (colour + label), stats,
 * enchantments and sockets, shop stock, equip/unequip, buy/sell. Pure
 * presentation over game/armourAccessories.ts — the host owns state/save.
 * Canon note is printed in-panel: domains are flavour only, Dark is a
 * Darkness-spirit identity (spirit-AI, Kael only), Cipher (spirit-AI,
 * Ajaye only) is never an item, no piece grants a
 * Sleeve, and active enchantments cost finite energy/stamina.
 */
export const ArmouryPanel: React.FC<ArmouryPanelProps> = ({
  state, level, balance, onChange, onClose, priceFor, tillLabel, premiumGate,
}) => {
  const till = (basePrice: number, side: 'buy' | 'sell') =>
    priceFor ? priceFor(basePrice, side) : basePrice;
  const buyPrice = (item: (typeof ARMOUR_ITEMS)[number]) =>
    till(armourShardPrice(item), 'buy');
  const sellPrice = (item: (typeof ARMOUR_ITEMS)[number]) =>
    till(armourShardSellPrice(item), 'sell');
  const premiumWithheld = (item: (typeof ARMOUR_ITEMS)[number]) =>
    consentSurfaceForShopItem(item) === 'shop-premium'
    && premiumGate !== undefined && !premiumGate.allowed;
  const [tab, setTab] = useState<Tab>('owned');
  const [slot, setSlot] = useState<ArmourSlot | 'all'>('all');
  const [rarity, setRarity] = useState<RarityId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ArmourSort>('rarity-desc');
  const [rotation, setRotation] = useState(0);
  const [enchantChoice, setEnchantChoice] = useState(ENCHANTMENTS[0].id);
  const [notice, setNotice] = useState('');
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose });

  const bonuses = armourBonuses(state);
  const abilities = armourAbilities(state);
  const items = useMemo(() => {
    const base = tab === 'shop'
      ? armourShopStock({ level, rotation })
      : tab === 'owned'
        ? ARMOUR_ITEMS.filter((item) => state.owned.includes(item.id))
        : ARMOUR_ITEMS;
    return filterArmourItems(base, { slot, rarity, query, sort });
  }, [tab, level, rotation, state.owned, slot, rarity, query, sort]);

  const act = (result: { ok: boolean; reason: string; state: ArmourState; balance?: number }) => {
    if (!result.ok) {
      setNotice(`Not possible: ${result.reason.replace(/-/g, ' ')}.`);
      return;
    }
    const status = onChange(result.state, result.balance ?? balance);
    setNotice(status === 'saved' ? ''
      : status === 'stale'
        ? 'Armoury changed in another tab or window — refreshed from the saved slot, nothing was charged, granted or sold. Try again.'
        : status === 'write-failed'
          ? 'Not saved — storage unavailable, so nothing was charged, granted or sold.'
          : 'Not possible: Shard balance unavailable or changed — nothing was charged, granted or sold.');
  };

  return (
    <div
      className="sleeves-panel-backdrop sleeves-arena-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <UnityBackground context="pause" />
      <div
        ref={panelRef} tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog" aria-modal="true" aria-labelledby="armoury-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Armoury • Armour &amp; Accessories</div>
            <h2 id="armoury-title" className="sleeves-heading mt-1">
              Armoury ({state.owned.length}/{ARMOUR_ITEMS.length} owned · {bonuses.equippedCount}/12 worn)
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              Twelve slots from head to charm. Rarity is colour and label together.
              Wind, Water, Earth and Fire are flavour and field-kit synergy only —
              no piece grants a Sleeve, Dark is a Darkness-spirit identity (spirit-AI,
              Kael only, never a fifth domain or selectable element), Cipher is never an item
              (spirit-AI, bonded to Ajaye only), and active enchantments cost
              finite energy and stamina. Mythic pieces are loot-only, never sold.
              Balance: {balance} Shards · Level {level}. In Story, hold [;] or the touch BLOCK button to guard (halves a blow, fires on-block enchantments); worn bonuses apply immediately and are never baked into your checkpoint save.
            </p>
            <p className="mt-1 text-xs text-cyan-200">
              Worn totals: DEF +{bonuses.stats.defense} · HP +{bonuses.stats.maxHp} ·
              STA +{bonuses.stats.maxStamina} · ATK +{bonuses.stats.attack} ·
              SPD {Math.round(bonuses.stats.speed * 100)}%
              {bonuses.synergy.map((s) => ` · ${s.key} synergy x${s.pieces}`).join('')}
              {abilities.length ? ` · ${abilities.length} active enchantments` : ''}
            </p>
            {tillLabel && (
              <p className="mt-1 text-xs text-amber-200" data-armoury-till>
                {tillLabel} · Armoury prices follow your standing and region;
                the till always trades. Premium (rare+) stock waits while your
                spirit withholds consent — essential stock and selling always
                trade, and a light deed restores consent.
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Close armoury" className="sleeves-chip">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Armoury sections">
          {(['owned', 'shop', 'catalogue'] as Tab[]).map((id) => (
            <button
              key={id} type="button" role="tab" aria-selected={tab === id}
              className="sleeves-chip" onClick={() => setTab(id)}
            >
              {id === 'owned' ? 'Owned' : id === 'shop' ? 'Shop stock' : 'Full catalogue'}
            </button>
          ))}
          {tab === 'shop' && (
            <button type="button" className="sleeves-chip" onClick={() => setRotation((r) => r + 1)}>
              Next stock rotation
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <label className="text-xs">
            Slot{' '}
            <select
              className="sleeves-select" value={slot}
              onChange={(e) => setSlot(e.target.value as ArmourSlot | 'all')}
            >
              <option value="all">All slots</option>
              {ARMOUR_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {ARMOUR_SLOT_LABELS[s]}{state.equipped[s] ? ' (worn)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            Rarity{' '}
            <select
              className="sleeves-select" value={rarity}
              onChange={(e) => setRarity(e.target.value as RarityId | 'all')}
            >
              <option value="all">All rarities</option>
              {RARITY_LIST.map((tier) => (
                <option key={tier.id} value={tier.id}>{tier.label}</option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            Sort{' '}
            <select
              className="sleeves-select" value={sort}
              onChange={(e) => setSort(e.target.value as ArmourSort)}
            >
              <option value="rarity-desc">Rarity</option>
              <option value="value-desc">Value</option>
              <option value="level-asc">Level</option>
              <option value="name">Name</option>
              <option value="catalogue">Catalogue</option>
            </select>
          </label>
          <input
            type="search" value={query} placeholder="Search armour…"
            aria-label="Search armour"
            className="sleeves-select"
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className="text-xs">
            Socket enchantment{' '}
            <select
              className="sleeves-select" value={enchantChoice}
              onChange={(e) => setEnchantChoice(e.target.value)}
            >
              {ENCHANTMENTS.map((def) => (
                <option key={def.id} value={def.id}>{def.name} ({def.trigger})</option>
              ))}
            </select>
          </label>
        </div>

        {notice && <p role="status" className="mt-2 text-xs text-amber-300">{notice}</p>}

        <div className="mt-3 grid max-h-[52dvh] gap-2 overflow-y-auto pr-1">
          {items.length === 0 && (
            <p className="text-xs sleeves-hud-soft">
              Nothing here yet — buy from shop stock or find pieces as loot.
            </p>
          )}
          {items.map((item) => {
            const card = armourCard(state, item.id);
            if (!card) return null;
            const worn = isEquipped(state, item.id);
            const chosen = ENCHANTMENTS.find((def) => def.id === enchantChoice);
            const canSocket = card.owned && card.socketsUsed < card.sockets
              && chosen && enchantmentFitsSlot(chosen, item.slot)
              && !item.enchantments.includes(chosen.id);
            return (
              <article
                key={item.id} className="sleeves-row rounded p-3"
                style={rarityFrameStyle(item.rarity)}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm">{item.name}</strong>
                  <RarityTag rarity={item.rarity} />
                  <span className="text-[11px] uppercase tracking-wide sleeves-hud-muted">
                    {card.slotLabel} · {card.category} · Lv {item.levelReq}
                    {card.domain ? ` · ${card.domain}` : ''}
                    {card.identity ? ' · Darkness-spirit identity' : ''}
                    {card.lootOnly ? ' · loot-only' : ''}
                    {worn ? ' · WORN' : ''}
                  </span>
                </div>
                <p className="mt-1 text-xs text-cyan-100">{card.statLine || 'No stat bonus'}</p>
                <p className="mt-1 text-xs leading-relaxed sleeves-hud-soft">{item.description}</p>
                {card.enchantments.map((row) => (
                  <p key={row.id} className="mt-1 text-xs text-violet-200">
                    ✦ {row.line}
                    {row.source === 'socket' && (
                      <button
                        type="button" className="sleeves-chip ml-2"
                        onClick={() => act(removeEnchantment(state, item.id, row.id))}
                      >
                        Remove
                      </button>
                    )}
                  </p>
                ))}
                {card.sockets > 0 && (
                  <p className="mt-1 text-[11px] sleeves-hud-muted">
                    Enchantment sockets: {card.socketsUsed}/{card.sockets} used
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {card.owned && !worn && (
                    <button
                      type="button" className="sleeves-chip"
                      disabled={level < item.levelReq}
                      onClick={() => act(equipArmour(state, item.id, level))}
                    >
                      Equip{level < item.levelReq ? ` (Lv ${item.levelReq})` : ''}
                    </button>
                  )}
                  {worn && (
                    <button
                      type="button" className="sleeves-chip"
                      onClick={() => act(unequipArmour(state, item.slot))}
                    >
                      Unequip
                    </button>
                  )}
                  {!card.owned && tab === 'shop' && (
                    <button
                      type="button" className="sleeves-chip min-h-11"
                      disabled={balance < buyPrice(item) || premiumWithheld(item)}
                      aria-label={premiumWithheld(item)
                        ? `Buy ${item.name} waits — ${premiumGate?.reason}`
                        : `Buy ${item.name} for ${buyPrice(item)} Shards`}
                      onClick={() => act(buyArmour(state, item.id, {
                        balance, price: buyPrice(item),
                      }))}
                    >
                      ◆ Buy · {buyPrice(item)} Shards
                      {premiumWithheld(item) ? ' · consent withheld' : ''}
                    </button>
                  )}
                  {card.owned && (
                    <button
                      type="button" className="sleeves-chip min-h-11"
                      aria-label={`Sell ${item.name} for ${sellPrice(item)} Shards`}
                      onClick={() => act(sellArmour(state, item.id, {
                        balance, price: sellPrice(item),
                      }))}
                    >
                      ◆ Sell · {sellPrice(item)} Shards
                    </button>
                  )}
                  {!card.owned && tab === 'shop' && premiumWithheld(item) && (
                    <span className="text-[11px] text-amber-300" role="status">
                      {premiumGate?.reason}
                    </span>
                  )}
                  {canSocket && (
                    <button
                      type="button" className="sleeves-chip"
                      onClick={() => act(applyEnchantment(state, item.id, enchantChoice))}
                    >
                      Socket {chosen?.name}
                    </button>
                  )}
                  {armourById(state.equipped[item.slot]) && !worn && card.owned && (
                    <span className="text-[11px] sleeves-hud-muted">
                      Replaces {armourById(state.equipped[item.slot])?.name}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
