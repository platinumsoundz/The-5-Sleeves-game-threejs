// CMP/consent/VIP gate (2026-12-16): platinum-ads.js must fail closed
// without a declared Google-certified CMP, mirroring Next config.ts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../public/platinum-ads.js", import.meta.url), "utf8");
const mod = { exports: {} };
vm.runInNewContext(src, { module: mod, console });
const { canShow, isCertifiedCmpDeclared } = mod.exports;
const granted = { getItem: (k) => (k === "platinum-ads-consent" ? "granted" : null) };
const base = { enabled: true, client: "ca-pub-1234567890", slot: "1234567890" };

test("no/unknown CMP = ads off even with every other flag true", () => {
  for (const cmp of [undefined, "", "true", "first-party", "google", "certified"]) {
    assert.equal(isCertifiedCmpDeclared(cmp), false, String(cmp));
    assert.equal(canShow({ ...base, cmp }, granted), false, String(cmp));
  }
});
test("declared certified CMP + consent + valid ids = can show", () => {
  for (const cmp of ["google-privacy-messaging", "certified-third-party"]) {
    assert.equal(canShow({ ...base, cmp }, granted), true, cmp);
  }
});
test("CMP alone never enables: flag/consent/VIP still gate", () => {
  const cmp = "google-privacy-messaging";
  assert.equal(canShow({ ...base, cmp, enabled: false }, granted), false);
  assert.equal(canShow({ ...base, cmp }, { getItem: () => null }), false);
  assert.equal(canShow({ ...base, cmp },
    { getItem: (k) => (k === "platinum-no-ads" ? "true" : "granted") }), false);
  assert.equal(canShow({ ...base, cmp },
    { getItem: (k) => (k === "platinum-rank" ? "vip" : "granted") }), false);
  assert.equal(canShow(null, granted), false);
});
test("rewarded/banner paths carry CMP + VIP gates; privacy page ships", () => {
  assert.match(src, /rewardedEnabled \|\| !isCertifiedCmpDeclared\(cfg\.cmp\)/);
  assert.match(src, /isVip\(safeStorage\(\)\)/, "rewarded VIP/no-ads gate");
  assert.match(src, /platinum-adsense-cmp/);
  assert.match(src, /showRevocationMessage/, "Google CMP revocation reopen");
  const privacy = readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8");
  assert.match(privacy, /Google AdSense/);
  assert.match(privacy, /adssettings\.google\.com/);
  assert.doesNotMatch(privacy, /\[(LEGAL NAME|PRIVACY EMAIL|TO BE APPROVED)/);
  const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(index, /platinum-adsense-cmp/, "CMP meta present");
  assert.match(index, /platinum-privacy-url/, "privacy meta present");
  assert.doesNotMatch(index, /<script[^>]+adsbygoogle\.js/, "no unconditional ad tag");
});
