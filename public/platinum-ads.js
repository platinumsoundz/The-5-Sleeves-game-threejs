/* Platinum ecosystem consent + AdSense (2026-12-16).
   Optional services stay OFF until explicit acceptance:
   diagnostics (Sentry/PostHog, key platinum-observability-consent)
   and advertising (Google AdSense, key platinum-ads-consent), with a
   versioned record (platinum-consent-v1) kept in sync — same keys as
   the React ConsentManager in Guild/SmartHub/Sanctuary/Studio.
   Reject all is one click, same size/style as Accept all, toggles
   are never pre-ticked, and a Privacy choices button lets people
   change or revoke at any time. AdSense additionally stays disabled
   until publisher ID + slot + enabled flag are configured for an
   approved domain AND a Google-certified CMP is declared
   (platinum-adsense-cmp meta / PLATINUM_ADS_CONFIG.cmp =
   google-privacy-messaging|certified-third-party; the first-party
   banner is NOT a certified CMP, UK/EEA/CH fail closed without it).
   No approval or earnings are implied. Where a
   React ConsentManager owns the UI it sets PlatinumConsentManaged
   and this file only renders ads. */
(function (global, nodeModule) {
  'use strict';
  var CONSENT_KEY = 'platinum-ads-consent';
  var OBS_KEY = 'platinum-observability-consent';
  var RECORD_KEY = 'platinum-consent-v1';
  var NO_ADS_KEY = 'platinum-no-ads';
  var RANK_KEY = 'platinum-rank';
  function validClient(id) { return /^ca-pub-\d+$/.test(String(id || '').trim()); }
  function validSlot(id) { return /^\d+$/.test(String(id || '').trim()); }
  function storeGet(storage, key) {
    try { return storage ? storage.getItem(key) : null; } catch (e) { return null; }
  }
  function storeSet(storage, key, value) {
    try { if (storage) storage.setItem(key, value); return true; } catch (e) { return false; }
  }
  function safeStorage() {
    // Accessing localStorage itself can throw when storage is blocked.
    try { return global.localStorage || null; } catch (e) { return null; }
  }
  function isVip(storage) {
    if (storeGet(storage, NO_ADS_KEY) === 'true') return true;
    return ['vip','moderator','admin','developer','owner'].indexOf(String(storeGet(storage, RANK_KEY)||'').toLowerCase()) >= 0;
  }
  function isCertifiedCmpDeclared(cmp) {
    return cmp === 'google-privacy-messaging' || cmp === 'certified-third-party';
  }
  function canShow(cfg, storage) {
    return !!(cfg && cfg.enabled && isCertifiedCmpDeclared(cfg.cmp)
      && validClient(cfg.client) && validSlot(cfg.slot)
      && storeGet(storage, CONSENT_KEY) === 'granted' && !isVip(storage));
  }
  function parseRecord(raw) {
    if (!raw) return null;
    try {
      var v = JSON.parse(raw);
      if (!v || v.version !== 1 || typeof v.diagnostics !== 'boolean'
        || typeof v.advertising !== 'boolean') return null;
      return v;
    } catch (e) { return null; }
  }
  function resolveConsent(storage) {
    var record = parseRecord(storeGet(storage, RECORD_KEY));
    if (record) {
      return { decided: true, choices: { diagnostics: record.diagnostics, advertising: record.advertising } };
    }
    var obs = storeGet(storage, OBS_KEY), ads = storeGet(storage, CONSENT_KEY);
    return {
      decided: (obs === 'yes' || obs === 'no') && (ads === 'granted' || ads === 'denied'),
      choices: { diagnostics: obs === 'yes', advertising: ads === 'granted' }
    };
  }
  function writeConsent(choices, storage) {
    storage = storage || safeStorage();
    var record = {
      version: 1,
      diagnostics: !!(choices && choices.diagnostics),
      advertising: !!(choices && choices.advertising),
      decidedAt: new Date().toISOString()
    };
    storeSet(storage, RECORD_KEY, JSON.stringify(record));
    storeSet(storage, OBS_KEY, record.diagnostics ? 'yes' : 'no');
    storeSet(storage, CONSENT_KEY, record.advertising ? 'granted' : 'denied');
    if (typeof global.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      global.dispatchEvent(new CustomEvent('platinum-consent-changed', { detail: record }));
      global.dispatchEvent(new CustomEvent('platinum-ads-consent-changed', {
        detail: record.advertising ? 'granted' : 'denied'
      }));
    }
    return record;
  }
  function meta(name) {
    if (typeof document === 'undefined') return '';
    var el = document.querySelector('meta[name="' + name + '"]');
    return el ? el.getAttribute('content') : '';
  }
  function config() {
    var c = global.PLATINUM_ADS_CONFIG || {};
    return {
      enabled: c.enabled === true || meta('platinum-ads-enabled') === 'true',
      client: c.client || meta('platinum-adsense-client'),
      slot: c.slot || meta('platinum-adsense-slot'),
      rewardedEnabled: c.rewardedEnabled === true || meta('platinum-ads-rewarded-enabled') === 'true',
      cmp: c.cmp || meta('platinum-adsense-cmp'),
      privacyUrl: c.privacyUrl || meta('platinum-privacy-url') || ''
    };
  }
  function loadScript(client) {
    if (document.getElementById('google-adsense')) return;
    var s = document.createElement('script');
    s.id = 'google-adsense'; s.async = true; s.crossOrigin = 'anonymous';
    // H5 games adBreak (rewarded) requires the frequency hint on the tag.
    s.setAttribute('data-ad-frequency-hint', '90s');
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
    document.head.appendChild(s);
  }
  function render() {
    if (typeof document === 'undefined') return;
    var cfg = config(), storage = safeStorage();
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

  /* --- Consent UI (skipped when a React ConsentManager owns it) --- */
  var BTN = 'flex:1 1 130px;min-height:44px;padding:10px 16px;border-radius:999px;'
    + 'border:1px solid rgba(255,255,255,.55);background:rgba(255,255,255,.12);'
    + 'color:#fff;font:600 14px system-ui;cursor:pointer';
  function el(tag, text, css) {
    var n = document.createElement(tag);
    if (text) n.textContent = text;
    if (css) n.style.cssText = css;
    return n;
  }
  function removeById(id) {
    var n = document.getElementById(id);
    if (n) n.remove();
  }
  function choicesForm(draft) {
    var wrap = el('div', '', 'display:grid;gap:10px;margin-top:12px;text-align:left');
    [['diagnostics', 'Diagnostics — Sentry error reports and PostHog usage events, scrubbed and capped, no session replay.'],
     ['advertising', 'Advertising — Google AdSense ads. VIP/no-ads members never see display ads either way.']
    ].forEach(function (pair) {
      var label = el('label', '', 'display:flex;gap:10px;align-items:flex-start;cursor:pointer');
      var box = document.createElement('input');
      box.type = 'checkbox'; box.checked = !!draft[pair[0]];
      box.style.cssText = 'width:22px;height:22px;margin-top:2px;flex:none';
      box.onchange = function () { draft[pair[0]] = box.checked; };
      label.appendChild(box);
      label.appendChild(el('span', pair[1]));
      wrap.appendChild(label);
    });
    return wrap;
  }
  function actionRow(buttons) {
    var row = el('div', '', 'display:flex;flex-wrap:wrap;gap:10px;margin-top:14px');
    buttons.forEach(function (pair) {
      var b = el('button', pair[0], BTN);
      b.type = 'button'; b.onclick = pair[1];
      row.appendChild(b);
    });
    return row;
  }
  function privacyLink(cfg) {
    if (!cfg.privacyUrl) return null;
    var a = el('a', 'privacy notice', 'color:inherit;text-decoration:underline');
    a.href = cfg.privacyUrl;
    return a;
  }
  function applyChoice(choices) {
    writeConsent(choices);
    removeById('platinum-consent-banner');
    removeById('platinum-consent-panel');
    render();
    privacyButton();
  }
  function consentBanner() {
    if (global.PlatinumConsentManaged) return;
    var cfg = config(), storage = safeStorage();
    if (!cfg.enabled || !isCertifiedCmpDeclared(cfg.cmp) || !validClient(cfg.client) || isVip(storage)) return;
    if (!storage || resolveConsent(storage).decided) return;
    if (document.getElementById('platinum-consent-banner')) return;
    var draft = resolveConsent(storage).choices;
    var bar = el('section', '', 'position:fixed;left:12px;right:12px;'
      + 'bottom:max(12px,env(safe-area-inset-bottom));z-index:2147482000;max-width:760px;'
      + 'margin:0 auto;background:#111827;color:#f9fafb;border:1px solid rgba(255,255,255,.25);'
      + 'border-radius:14px;padding:16px;font:14px/1.5 system-ui;box-shadow:0 12px 40px rgba(0,0,0,.45)');
    bar.id = 'platinum-consent-banner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Privacy choices');
    bar.appendChild(el('strong', 'Your privacy choices'));
    var p = el('p', 'Optional services only run if you accept them: diagnostics '
      + '(Sentry error reports, PostHog usage events) and advertising (Google AdSense). '
      + 'They stay off until you choose, rejecting changes nothing about using this app, '
      + 'and you can change or withdraw your choice at any time via Privacy choices. ',
      'margin:6px 0 0');
    var link = privacyLink(cfg);
    if (link) { p.appendChild(document.createTextNode('See the ')); p.appendChild(link); p.appendChild(document.createTextNode('.')); }
    bar.appendChild(p);
    var formHost = el('div');
    bar.appendChild(formHost);
    var customizing = false;
    bar.appendChild(actionRow([
      ['Reject all', function () { applyChoice({ diagnostics: false, advertising: false }); }],
      ['Customize', function () {
        if (!customizing) { customizing = true; formHost.appendChild(choicesForm(draft)); this.textContent = 'Save choices'; }
        else applyChoice(draft);
      }],
      ['Accept all', function () { applyChoice({ diagnostics: true, advertising: true }); }]
    ]));
    document.body.appendChild(bar);
  }
  function openPrivacyChoices() {
    if (typeof document === 'undefined' || global.PlatinumConsentManaged) return;
    // Google Privacy & messaging owns the TCF choice once its tag has
    // loaded: reopen its revocation message instead of only our panel.
    if (config().cmp === 'google-privacy-messaging'
        && global.googlefc && typeof global.googlefc.showRevocationMessage === 'function') {
      try { global.googlefc.showRevocationMessage(); return; } catch (e) { /* fall through */ }
    }
    removeById('platinum-consent-panel');
    var cfg = config();
    var draft = resolveConsent(safeStorage()).choices;
    var scrim = el('div', '', 'position:fixed;inset:0;z-index:2147482500;'
      + 'background:rgba(0,0,0,.55);display:grid;place-items:end center;padding:12px');
    scrim.id = 'platinum-consent-panel';
    var panel = el('section', '', 'width:min(640px,100%);max-height:86dvh;overflow:auto;'
      + 'background:#111827;color:#f9fafb;border:1px solid rgba(255,255,255,.25);'
      + 'border-radius:14px;padding:18px;font:14px/1.5 system-ui');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Privacy choices');
    var head = el('div', '', 'display:flex;align-items:center;justify-content:space-between;gap:12px');
    head.appendChild(el('h2', 'Privacy choices', 'margin:0;font-size:20px'));
    var close = el('button', '✕', 'min-width:44px;min-height:44px;border-radius:999px;'
      + 'border:1px solid rgba(255,255,255,.4);background:transparent;color:inherit;cursor:pointer');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close privacy choices');
    close.onclick = function () { scrim.remove(); };
    head.appendChild(close);
    panel.appendChild(head);
    var p = el('p', 'Optional services run only with your acceptance. Turning one off '
      + 'revokes it straight away for new error reports, usage events and ad requests. ');
    var link = privacyLink(cfg);
    if (link) { p.appendChild(document.createTextNode('Details in the ')); p.appendChild(link); p.appendChild(document.createTextNode('.')); }
    panel.appendChild(p);
    panel.appendChild(choicesForm(draft));
    panel.appendChild(actionRow([
      ['Reject all', function () { applyChoice({ diagnostics: false, advertising: false }); }],
      ['Save choices', function () { applyChoice(draft); }],
      ['Accept all', function () { applyChoice({ diagnostics: true, advertising: true }); }]
    ]));
    scrim.appendChild(panel);
    scrim.onclick = function (e) { if (e.target === scrim) scrim.remove(); };
    document.body.appendChild(scrim);
  }
  function privacyButton() {
    if (typeof document === 'undefined' || global.PlatinumConsentManaged) return;
    var cfg = config(), storage = safeStorage();
    var relevant = (cfg.enabled && isCertifiedCmpDeclared(cfg.cmp) && validClient(cfg.client))
      || (storage && resolveConsent(storage).decided);
    if (!relevant || document.getElementById('platinum-privacy-choices')) return;
    if (document.getElementById('platinum-consent-banner')) return;
    var b = el('button', 'Privacy choices', 'position:fixed;left:max(12px,env(safe-area-inset-left));'
      + 'bottom:max(12px,env(safe-area-inset-bottom));z-index:2147482000;min-height:44px;'
      + 'padding:10px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.4);'
      + 'background:rgba(17,24,39,.92);color:#f9fafb;font:600 13px system-ui;cursor:pointer');
    b.id = 'platinum-privacy-choices';
    b.type = 'button';
    b.setAttribute('aria-haspopup', 'dialog');
    b.onclick = openPrivacyChoices;
    document.body.appendChild(b);
  }
  /* Optional rewarded: resolves only on a real completed H5 ad break.
     Never grants a reward when ads are unconfigured/unapproved/blocked. */
  function rewarded() {
    var cfg = config();
    // Optional + opt-in only: flag, certified CMP, consent and VIP/no-ads
    // all gate it. VIP/no-ads members are never offered rewarded ads.
    if (!cfg.rewardedEnabled || !isCertifiedCmpDeclared(cfg.cmp) || !validClient(cfg.client)
        || storeGet(safeStorage(), CONSENT_KEY) !== 'granted'
        || isVip(safeStorage())) {
      return Promise.resolve({ rewarded: false, reason: 'unavailable' });
    }
    loadScript(cfg.client);
    // adBreak is defined by the AdSense tag itself, so on first use it
    // does not exist yet: poll briefly instead of failing unavailable.
    if (typeof global.adBreak !== 'function') {
      return new Promise(function (resolve) {
        var tries = 0;
        var timer = setInterval(function () {
          tries += 1;
          if (typeof global.adBreak === 'function') { clearInterval(timer); resolve(rewarded()); }
          else if (tries >= 20) { clearInterval(timer); resolve({ rewarded: false, reason: 'unavailable' }); }
        }, 250);
      });
    }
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
    openPrivacyChoices: openPrivacyChoices,
    getConsent: function () { return resolveConsent(safeStorage()); },
    setConsent: function (v) {
      var current = resolveConsent(safeStorage()).choices;
      writeConsent({ diagnostics: current.diagnostics, advertising: !!v });
      render();
    },
    setNoAds: function (v) { storeSet(safeStorage(), NO_ADS_KEY, v ? 'true' : 'false'); render(); } };
  if (nodeModule && nodeModule.exports) {
    nodeModule.exports = { validClient: validClient, validSlot: validSlot, isVip: isVip,
      isCertifiedCmpDeclared: isCertifiedCmpDeclared,
      canShow: canShow, resolveConsent: resolveConsent, writeConsent: writeConsent };
  }
  if (typeof document !== 'undefined') {
    var start = function () { consentBanner(); render(); privacyButton(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
    if (typeof global.addEventListener === 'function') {
      global.addEventListener('platinum-consent-changed', function () { render(); });
      global.addEventListener('platinum-consent-manager-ready', function () {
        removeById('platinum-consent-banner');
        removeById('platinum-privacy-choices');
        render();
      });
    }
  }
})(typeof window !== 'undefined' ? window : globalThis, typeof module !== 'undefined' ? module : null);
