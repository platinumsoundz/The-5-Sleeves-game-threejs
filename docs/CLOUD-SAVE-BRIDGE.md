# Cloud Save / Cross-Game Progression + Deep-Link Bridge — Prep Shell

Status: **shell ready, cloud NOT ready.** No backend, no auth, no tokens,
no network calls. `CLOUD_SAVE_ENDPOINT = null`, `CLOUD_SAVE_ENABLED = false`,
and the Guild/SmartHub deep-link origin allowlist is an empty placeholder
(canonical origins unverified — never guess one). Nothing here is live.

## What exists now

- `src/game/cloudSaveBridge.ts` — pure module, no DOM/network:
  - Versioned bundle `five-sleeves.cross-game-progression` v1:
    `sourceGame` (`threejs|roblox|2d|fighting`), `exportedAt`, progression
    (level, experience, achievements id→unlock epoch seconds, completed
    quests, unlocked abilities, codex, monotonic counters), FNV-1a checksum
    over canonical JSON.
  - `exportCrossGameBundle` / `importCrossGameBundle` (JSON string the
    player moves themselves; all-or-nothing, size-capped, unknown keys and
    forbidden token/PII keys rejected at any depth, checksum verified
    against the sanitised form).
  - `mergeProgression` / `mergeBundles`: monotonic — unlocks union
    (earliest achievement time kept), level/xp/counters max, never sum, so
    re-importing cannot inflate progress.
  - Deep links: `buildDeepLink` / `parseDeepLink` for `guild` (`/guild`)
    and `smarthub` (`/smarthub`) targets. Exact-origin allowlist only (no
    suffix/subdomain matching), https only, no credentials/fragment, exact
    path, allowlisted params (`game`, `achievement`, `quest`, `panel`) with
    id-pattern values, no duplicates. Inert while the allowlist is empty.
- Mirrored in Roblox `src/shared/CloudSaveBridge.luau` (same format,
  version, canonical checksum — parity vector `e5bb2aac` pinned in both
  test suites — and merge rules).
- Checks: `node scripts/check-cloud-save-bridge.mjs` (28 checks).

## Safety rules (do not weaken)

- Checksum is **not** a signature: it detects truncation/tampering
  accidents, proves nothing about authenticity. Imported progress is
  display/cosmetic until a server authority exists; it must not grant
  currency, stats or paid entitlements.
- No tokens, passwords, email, user ids or session/backend keys in a
  bundle or a deep link — ever. Credits are deliberately absent from the
  bundle (play-earned credits never map to a unified paid balance).
- Deep-link origins are exact strings the owner verifies; no wildcards,
  no guessed domains, no http.

## OWNER steps to make it real (in order)

1. Verify + supply canonical Guild and SmartHub origins; fill
   `DEEP_LINK_ALLOWED_ORIGINS` (and Roblox `AllowedOrigins`) with those
   exact origins only, then re-run the checks.
2. Approve a backend + auth design (identity, consent, retention/deletion,
   anti-cheat/economy review) before any endpoint exists. Until then
   `CLOUD_SAVE_ENDPOINT` stays `null`.
3. If a backend is approved: server-authoritative merge (same monotonic
   rules), signed bundles, rate limits, audit log — and only then may
   imported progress grant anything.
4. Bump `CROSS_GAME_VERSION` + add a migration before any breaking bundle
   change, in both games together; old bundles must stay importable.
