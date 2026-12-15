# Tiered saves: local first, email second, host for online (shared design)

Platinum directive 2026-12-15: *"Offline modes need to be saved locally
first, via email second, and online modes save data needs to be saved on
the host until proper servers are set up, then it should be saved via
email and log in."*

One shared design, mirrored in both 3D games — do not fork it:
`3d/src/cloud-save.js` ≡ `threejs/src/game/cloudSaveBridge.ts`
(same tier ids, status labels and rules; tests/checks assert the same
behaviour). This is prep: no endpoint, account or server is live, and
none is invented here.

## The three tiers

| Tier | Used for | Authority |
|---|---|---|
| `local-primary` | Offline / story / local modes | This device — always works, no account |
| `email-cloud-secondary` | Optional sync copy of offline saves; future home of online saves | Sanctuary-issued email account, SmartHub ranks (server-validated) |
| `host-online` | Online modes until persistent servers exist | The peer-to-peer session host |

## 1. Offline: local first, email second

- The on-device save (existing localStorage saves) is the source of
  truth. Story/offline play never needs an account.
- Email-account cloud save is a **secondary, optional sync copy** only,
  for players logged in via the Sanctuary shared account / SmartHub.
  `SAVE_TIER_CONFIG.offline.endpoint` is `null` and
  `emailSyncEnabled` is `false` until Ashley + platinum approve a real
  backend; `attemptEmailCloudSync()` refuses before any network call.
- Cloud never blocks play and **never overwrites newer local progress**:
  `resolveTieredConflict()` decides by revision first (a lower-revision
  cloud copy loses, action `keep-local-push-to-cloud`), then checksum
  (equal revision + different checksum is a conflict and local stays
  authoritative offline). Progression merges monotonically
  (union/max, never sums), so sync cannot inflate anything.

## 2. Online: saved on the host, claimed to email later

- Until proper servers exist, the **host holds the authoritative
  session save snapshot per player** (`createHostSaveStore()`):
  checksum-verified tiered saves, stale revisions refused, identical
  re-records idempotent.
- Guests keep their data: `exportFor(slot)` hands a player their
  snapshot at session end, and `exportAll()` / `importSnapshot()` move
  the whole store to a new host on host migration without duplication.
- Migration path: when persistent servers + email login are live,
  `planHostSaveClaim()` imports host-saved data into the player's email
  account — server-validated login required, verified by
  checksum+revision, **once only** (an already-claimed checksum refuses,
  so nothing duplicates into rewards). Under the shipped config it
  always refuses with `persistent-server-not-live`.

## 3. Trust rules (both tiers, always)

- Client-claimed **rank and credits are never trusted** and are never
  carried in a tiered save envelope (forbidden-field validation refuses
  bundles containing them; sanitisation drops them on create). Rank
  comes from SmartHub permissions via the Sanctuary account, validated
  by the server — see `docs/RANKS-CHEATS-ACCOUNT.md`.
- **Credits never convert** to the paid/unified balance
  (`creditsConvertToPaidBalance: false`; claims carry
  `creditsExcluded: true`).
- The **cheat-assisted flag travels with the save** across local, host
  and email-claim paths, and merging can only set it, never clear it.
- Canon holds: Dark is a Darkness-spirit identity / region, not a
  domain; Cipher is never selectable (and only appears after the first
  tower in story); Ajaye's green Sleeve is on his left forearm only.
  Canon-forbidden ids are dropped during sanitisation.

## Envelope

`five-sleeves.tiered-save` v1: `{ mode, tier, origin, revision,
updatedAt, cheatAssisted, progression, sessionId?, playerSlot?,
checksum }`. Progression is each game's existing sanitised,
display-only shape; the FNV-1a checksum detects corruption/tampering
accidents — it is not a signature, and a future server must still
re-validate everything. Session/player-slot ids are opaque local ids,
never an email or PII.

## What is NOT done (honest gaps)

- No live email sync, account login, persistent server or host
  transport wiring: routes plan to local-only / host-only today
  (`planSaveRoute()`), and the future legs need an approved config
  (exact endpoint) **and** a server-validated session together.
- The host store is pure logic prep; the peer-to-peer session code does
  not call it yet, and no save is auto-exported on disconnect yet.
- Existing local saves are not yet wrapped in tiered envelopes or
  revision-stamped by the games' save paths; that wiring lands with
  the first real sync/host integration so revisions mean something.
- Enabling any of this needs Ashley + platinum approval (shared
  account / SmartHub), plus a server that re-validates rank, credits
  and progression instead of trusting the client.

## Checks

- 3D: `node --test test/save-tiers.test.js`
- Three.js: `node scripts/check-save-tiers.mjs`
