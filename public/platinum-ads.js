/* Platinum ecosystem AdSense: consent-gated, VIP/no-ads, rewarded optional.
   Disabled until publisher ID + slot + enabled flag are configured AND the
   user grants ad consent. No approval or earnings are implied. */
(function (global, nodeModule) {
  'use strict';
  var CONSENT_KEY = 'platinum-ads-consent';
  var NO_ADS_KEY = 'platinum-no-ads';
  var RANK_KEY = 'platinum-rank';
  function validClient(id) { return /^ca-pub-\d+$/.test(String(id || '').trim()); }
  function validSlot(id) { return /^\d+$/.test(String(id || '').trim()); }
  function isVip(storage) {
    try {
      if (storage.getItem(NO_ADS_KEY) === 'true') return true;
      return ['vip','moderator','admin','developer','owner'].indexOf(String(storage.getItem(RANK_KEY)||'').toLowerCase()) >= 0;
    } catch (e) { return false; }
  }
  function canShow(cfg, storage) {
    return !!(cfg && cfg.enabled && validClient(cfg.client) && validSlot(cfg.slot)
      && storage.getItem(CONSENT_KEY) === 'granted' && !isVip(storage));
  }
  function meta(name) {
    var el = document.querySelector('meta[name="' + name + '"]');
    return el ? el.getAttribute('content') : '';
  }
  function config() {
    var c = global.PLATINUM_ADS_CONFIG || {};
    return {
      enabled: c.enabled === true || meta('platinum-ads-enabled') === 'true',
      client: c.client || meta('platinum-adsense-client'),
      slot: c.slot || meta('platinum-adsense-slot'),
      rewardedEnabled: c.rewardedEnabled === true || meta('platinum-ads-rewarded-enabled') === 'true'
    };
  }
  function loadScript(client) {
    if (document.getElementById('google-adsense')) return;
    var s = document.createElement('script');
    s.id = 'google-adsense'; s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
    document.head.appendChild(s);
  }
  function render() {
    var cfg = config(), storage = global.localStorage;
    document.querySelectorAll('[data-platinum-ad-slot]').forEach(function (host) {
      host.innerHTML = '';
      if (!canShow(cfg, storage)) { host.hidden = true; return; }
      host.hidden = false;
      var ins = document.createElement('ins');
      ins.className = 'adsbygoogle'; ins.style.display = 'block';
      ins.setAttribute('data-ad-client', cfg.client);
      ins.setAttribute('data-ad-slot', cfg.slot);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      host.appendChild(ins);
      loadScript(cfg.client);
      try { (global.adsbygoogle = global.adsbygoogle || []).push({}); } catch (e) {}
    });
  }
  function consentBanner() {
    var cfg = config();
    if (!cfg.enabled || !validClient(cfg.client) || isVip(global.localStorage)) return;
    if (global.localStorage.getItem(CONSENT_KEY)) return;
    var bar = document.createElement('div');
    bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Advertising consent');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));z-index:2147483000;background:#111827;color:#fff;padding:14px;border-radius:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:center;font:14px system-ui';
    bar.innerHTML = '<span>Allow Google ads to support Platinum? VIP members see no display ads.</span>';
    [['Accept ads','granted'],['No thanks','denied']].forEach(function (pair) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = pair[0];
      b.style.cssText = 'min-height:44px;padding:10px 16px;border-radius:999px;border:1px solid #fff6;background:#fff2;color:#fff;cursor:pointer';
      b.onclick = function () { global.localStorage.setItem(CONSENT_KEY, pair[1]); bar.remove(); render(); };
      bar.appendChild(b);
    });
    document.body.appendChild(bar);
  }
  /* Optional rewarded: resolves only on a real completed H5 ad break.
     Never grants a reward when ads are unconfigured/unapproved/blocked. */
  function rewarded() {
    var cfg = config();
    if (!cfg.rewardedEnabled || !validClient(cfg.client)
        || global.localStorage.getItem(CONSENT_KEY) !== 'granted'
        || typeof global.adBreak !== 'function') {
      return Promise.resolve({ rewarded: false, reason: 'unavailable' });
    }
    loadScript(cfg.client);
    return new Promise(function (resolve) {
      var done = false;
      global.adBreak({ type: 'reward', name: 'platinum-rewarded',
        beforeReward: function (show) { show(); },
        adDismissed: function () { if (!done) { done = true; resolve({ rewarded: false, reason: 'dismissed' }); } },
        adViewed: function () { if (!done) { done = true; resolve({ rewarded: true }); } },
        adBreakDone: function (info) { if (!done) { done = true; resolve({ rewarded: false, reason: (info && info.breakStatus) || 'not-shown' }); } }
      });
    });
  }
  global.PlatinumAds = { render: render, rewarded: rewarded, canShow: canShow,
    setConsent: function (v) { global.localStorage.setItem(CONSENT_KEY, v ? 'granted' : 'denied'); render(); },
    setNoAds: function (v) { global.localStorage.setItem(NO_ADS_KEY, v ? 'true' : 'false'); render(); } };
  if (nodeModule && nodeModule.exports) {
    nodeModule.exports = { validClient: validClient, validSlot: validSlot, isVip: isVip, canShow: canShow };
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { consentBanner(); render(); });
    else { consentBanner(); render(); }
  }
})(typeof window !== 'undefined' ? window : globalThis, typeof module !== 'undefined' ? module : null);
