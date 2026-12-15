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
