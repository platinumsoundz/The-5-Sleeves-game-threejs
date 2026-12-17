import React, { useMemo, useRef, useState } from 'react';
import { Home, Sparkles } from 'lucide-react';
import {
  TOKEN_SHOP_ROUTE_FILTERS, TOKEN_SHOP_TABS, loadTokenShopSave,
  saveTokenShopSave, toggleTokenShopEquip, tokenShopRows, tokenShopSummary,
} from '../game/tokenShop';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface TokenShopPanelProps {
  /** Play-earned achievement ids from the live profile (descriptor-mapped
   * catalogue achievements unlock only once that mapping lands). */
  earnedAchievementIds: readonly string[];
  onClose: () => void;
}

/**
 * Token catalogue shop screen: this game's own 5 cosmetics + shared 12,
 * in the Marketplace panel shell (tabs, focus trap, menu navigation —
 * touch/mouse/arrows/WASD/controller via useMenuNavigation in App).
 * Checkout/redemption are flag-off fail-closed: purchase buttons render
 * honestly disabled, no endpoint is called, Shards/credits never convert
 * to tokens. Equipped selection persists in the catalogue's local slot;
 * only entitled (free/achievement/verified-server) items can equip, so
 * a forged selection shows selected-but-locked, never equipped.
 */
export const TokenShopPanel: React.FC<TokenShopPanelProps> = ({ earnedAchievementIds, onClose }) => {
  const [tab, setTab] = useState<string>('own');
  const [route, setRoute] = useState<string>('all');
  const [tokenSave, setTokenSave] = useState(() => loadTokenShopSave(window.localStorage));
  const [notice, setNotice] = useState('');
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose });

  const ctx = useMemo(() => ({
    tokenSave,
    earnedAchievementIds,
    serverEntitlements: null, // no approved endpoint yet; fail-closed
  }), [tokenSave, earnedAchievementIds]);
  const rows = useMemo(() => tokenShopRows({ tab, route, ...ctx }), [tab, route, ctx]);
  const summary = useMemo(() => tokenShopSummary(tokenShopRows(ctx)), [ctx]);

  const toggleEquip = (itemId: string) => {
    const result = toggleTokenShopEquip(tokenSave, itemId, ctx);
    if (result.ok) setTokenSave(saveTokenShopSave(window.localStorage, result.save));
    setNotice(result.message);
  };

  return (
    <div className="sleeves-panel-backdrop sleeves-arena-backdrop">
      <UnityBackground context="arena" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="token-shop-title"
        aria-describedby="token-shop-note"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Token Catalogue · Cosmetics — Checkout Not Open Yet</div>
            <h2 id="token-shop-title" className="sleeves-heading mt-1">
              <Sparkles className="mr-2 inline h-5 w-5 text-amber-300" aria-hidden="true" />
              Token Shop
            </h2>
            <p id="token-shop-note" className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              This game&apos;s own cosmetic items plus shared ecosystem cosmetics — themes,
              frames, stickers, music and picture packs only, never power, vehicles or guns
              (those stay cheat-only), and Dark/Cipher are never items. Prices are in tokens
              for when checkout opens; nothing here can be bought yet, and Shards/credits
              never convert to tokens. Free items can be equipped now.
            </p>
            <p className="mt-1 text-xs font-semibold text-cyan-200" role="status">
              {summary.own} this-game + {summary.shared} shared cosmetics · {summary.owned} owned
              · {summary.equipped} equipped · checkout not open yet
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-autofocus
            className="sleeves-chip inline-flex items-center gap-1.5"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> Close
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Token catalogue sections">
            {TOKEN_SHOP_TABS.map((tabDef, index) => (
              <button
                key={tabDef.id}
                type="button"
                role="tab"
                id={`token-shop-tab-${tabDef.id}`}
                aria-selected={tab === tabDef.id}
                aria-controls={`token-shop-panel-${tabDef.id}`}
                tabIndex={tab === tabDef.id ? 0 : -1}
                onKeyDown={(event) => {
                  let next: number | null = null;
                  if (event.key === 'ArrowRight') next = (index + 1) % TOKEN_SHOP_TABS.length;
                  else if (event.key === 'ArrowLeft') {
                    next = (index - 1 + TOKEN_SHOP_TABS.length) % TOKEN_SHOP_TABS.length;
                  } else if (event.key === 'Home') next = 0;
                  else if (event.key === 'End') next = TOKEN_SHOP_TABS.length - 1;
                  if (next === null) return;
                  event.preventDefault();
                  setTab(TOKEN_SHOP_TABS[next].id);
                  panelRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
                }}
                onClick={() => setTab(tabDef.id)}
                className={`sleeves-chip ${tab === tabDef.id ? 'sleeves-chip-active' : ''}`}
              >
                {tabDef.label}
              </button>
            ))}
          </div>
          <span className="sleeves-guild-field sleeves-guild-field-tag">
            <label htmlFor="token-shop-route">Route</label>
            <select
              id="token-shop-route"
              value={route}
              onChange={(e) => setRoute(e.target.value)}
              className="sleeves-select"
            >
              {TOKEN_SHOP_ROUTE_FILTERS.map((filter) => (
                <option key={filter.id} value={filter.id}>{filter.label}</option>
              ))}
            </select>
          </span>
        </div>

        {notice && (
          <p className="mt-3 text-xs text-cyan-200" role="status" aria-live="polite">{notice}</p>
        )}

        <div
          role="tabpanel"
          id={`token-shop-panel-${tab}`}
          aria-labelledby={`token-shop-tab-${tab}`}
          className="mt-3 max-h-[52dvh] overflow-y-auto pr-1"
        >
          {rows.length === 0 ? (
            <p className="text-xs sleeves-hud-soft" role="status">
              No catalogue items match that filter.
            </p>
          ) : (
            <ul className="grid gap-2">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={`sleeves-row ${row.equipped ? 'sleeves-row-done' : ''}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm sleeves-hud-text">{row.name}</strong>
                      <span className="sleeves-tier">{row.kindLabel}</span>
                      <span className="text-[11px] sleeves-hud-muted">{row.scopeLabel}</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed sleeves-hud-soft">
                      {row.routeLabels.join(' / ')} · {row.statusLabel}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xs font-bold sleeves-hud-text">
                      {row.priceTokens} tokens
                    </span>
                    <span className="mt-1 flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={!row.canToggleEquip}
                        aria-pressed={row.equipped}
                        aria-label={`${row.equipLabel} ${row.name}`}
                        onClick={() => toggleEquip(row.id)}
                        className="sleeves-chip inline-flex min-h-11 items-center"
                      >
                        {row.equipLabel}
                      </button>
                      <button
                        type="button"
                        disabled
                        aria-label={`Buy ${row.name} for ${row.priceTokens} tokens — checkout not open yet`}
                        className="sleeves-chip inline-flex min-h-11 items-center opacity-60"
                      >
                        Checkout not open yet
                      </button>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
