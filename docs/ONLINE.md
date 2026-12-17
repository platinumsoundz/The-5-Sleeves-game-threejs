# Online — peer-hosted party, account social still gated

Local implementation (2026-12-15). **Not playtested over a real
network** — checks use fake RTC channels; two real browsers/phones
still need a playtest, and NAT traversal may fail without TURN.

## Transport audit

Before this slice this game had **no online transport at all**:
`socialDaily.ts` is a local shell (party plan, message drafts, queued
gift intents, bundled notices, local daily quests/login streak) and
`guildSocial.ts` is local friend/guild labels. Nothing was
peer-to-peer and nothing was server-based; sends/invites were
honestly disabled with endpoint null.

Now (`src/game/peerCoop.ts`, UI in GuildSocial → Party):

- **Peer-hosted party** over a WebRTC data channel with manual
  invite/answer codes (no signalling server exists). The host is
  authoritative for roster (host + up to 3, only actually-connected
  peers — no fake players), ready flags, party chat (rate-limited,
  markup stripped) and gift routing. Guests send intents only.
- **Display gifts** between connected peers use the existing
  socialDaily catalogue; host enforces 5/day; recipient keeps the
  card in a local-first inbox (cloud endpoint null). No credits,
  Shards or paid balance move — stricter than the in-game-credits-only
  gift rule.
- **Host migration**: host checkpoints (party code, chat log, applied
  gift ids) to guests; a guest can promote (epoch+1, same code,
  roster restarts with only the new host, peers rejoin by invite,
  bundle replay refused). Nothing is duplicated or invented.
- **Still gated**: friend-list presence, direct messages to offline
  accounts, live developer notices and any ranked mode need the
  Sanctuary/SmartHub account service (endpoint null, ranked closed).
  Daily rewards/quests/login streak remain local UTC systems.
- **Not claimed**: 3D world-state sync between peers. This is the
  party/social layer; engine presence sync is future work.

Canon: four domains Wind/Water/Earth/Fire; Dark is the
Darkness-spirit identity, not a domain; Cipher is never a peer party
identity; Ajaye's Sleeve is on the left forearm; Sensei spars are
first-to-3 nonlethal.

Verify: `npm run check:peer-coop`, `npm run check:social-daily`
(script), `npm run lint`, `npm run build`.

## Slice D (2026-12-17): safety + presence, calls flag-off

- `src/game/socialSafety.ts`: block/mute/report + minor-safe policy.
  Unknown age = minor-safe (invited-party chat only, links/contact
  details stripped, no DMs/calls/stranger invites). Block/mute are
  enforced on this device; a host refuses blocked names at hello,
  chat and gifts; guests hide blocked/muted chat and blocked gifts.
  Reports queue locally unsent (endpoint null) and block locally —
  no moderator has seen them. UI: Party tab age band + per-member
  Mute/Block/Report.
- Presence port-gap slice: host-validated, rate-limited (10/s)
  bounded position/heading/element (Wind/Water/Earth/Fire only;
  Dark/Spirit never selectable) broadcast in the roster for remote
  operative rendering. This is presence only — not authoritative
  world simulation, combat, loot or saves; a modified client can
  lie about position. Engine rendering of remote operatives and
  real-network playtest remain open.
- Calls stay flag-off in Three.js (no signalling, TURN not
  configured, no mic/camera requested) until Sanctuary/Guild
  calling is approved and two-device tested.
- Friends/party account social unchanged: local labels + invited
  peers only; presence/DMs/ranked need the account service.

Verify: `npm run check:social-safety`, `npm run check:peer-coop`.

## Presence rendering (2026-12-17): interpolated remote markers

- `src/game/remoteOperatives.ts` wires `presenceInterpolation.ts` into
  the engine: invited-party members render in Story mode as
  element-coloured capsule markers + nameplates from the render-delay
  (120 ms) interpolator sample, never the raw latest snapshot.
  Extrapolation caps at 150 ms, then the marker holds, fades from
  1.5 s stale and is hidden by 4 s. Interest-cell culling (128-unit
  cells, radius 1, hard-capped) bounds what draws around the player.
- Safety re-checked at render time, not just at the host: blocked
  players never render (blocking mid-session removes the marker),
  non-invited/stranger presence renders nobody (minor-safe rule for
  every age band), nameplates strip contact details, Cipher is refused
  as a name, and forged dark/spirit/cipher elements are refused —
  Wind/Water/Earth/Fire only, undeclared element is neutral grey.
- The peer session now survives closing the Guild panel (module-scope
  session + explicit Leave that closes the WebRTC channel); a 5/s pump
  sends local Story-mode presence (under the host's 10/s cap) and
  forwards party views to the engine. Menu idling sends nothing.
- Still presence only: no authoritative world sim, combat, loot,
  appearance sync or saves; a modified client can lie about position.
  Two-device/NAT playtest still owed; TURN still not configured.

Verify: `npm run check:remote-operatives` (46/46),
`npm run check:presence-interpolation`, `npm run check:peer-coop`.
