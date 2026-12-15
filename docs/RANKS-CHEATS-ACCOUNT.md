# Ranks, cheats, owner panel & account prep (shared with Three.js)

One shared design, mirrored in both 3D games — do not fork it:
`3d/src/ranks-cheats.js` ≡ `threejs/src/game/ranksCheats.ts`
(same ids, rank order and rules; tests/checks assert the same behaviour).

## Ranks & permissions

`owner > admin > moderator > vip > player > guest`

- **Owner** — everything, owner panel, grant any rank.
- **Admin** — moderation + world controls, grant moderator/VIP/player.
- **Moderator** — kick / mute / review reports.
- **VIP** — cosmetic & quality-of-life only. No power, no moderation.
- **Player** — normal play, cloud save + multiplayer (when live).
- **Guest** — offline/local only.

## Rank source (prep, NOT live)

SmartHub permissions via the Sanctuary shared account. The client is
never trusted: a rank counts only when a server/auth-service validates
the session. `ACCOUNT_CONFIG.endpoint` is `null` and disabled — no URL
or secret is invented — so validation fails closed to guest.
**Offline story needs no account**; an account is optional, for cloud
saves and multiplayer only. Grant/moderation calls record intent plus
an audit entry; the server is the authority that would persist/enforce.

## Cheats (achievement-unlocked)

Fun cheats: moon gravity, big head, rainbow trail, weather/time
control, infinite glide stamina (free-roam), companion spawn, photo
filters. **Vehicles and guns exist only as achievement-unlocked
cheats**, labelled CHEAT, never canon rewards, free-roam only —
disabled in ranked/PvP/story-critical play. In multiplayer they need
the host/owner-set cheat-session flag. Any cheat use flags the session
**cheat-assisted**: achievements and leaderboards pause (sticky).

Unlocks accept equivalent achievement ids from either game's catalogue
(`unlockAnyOf`), so one registry serves both.

## Owner panel

Visible only to a server-validated owner; hidden otherwise (with the
endpoint disabled, that means hidden for everyone today). Actions are
audit-logged; the audit log itself is owner-only.

## Multiplayer prep

`prepareMultiplayerSession` + 3D room-session `rankPrepSnapshot`:
unvalidated members fail closed to guest and cannot join; the
cheat-session flag is honoured only from the host or an owner.
No live service is wired (`MULTIPLAYER_PREP.enabled === false`).

## Canon

Four domains (Wind/Water/Earth/Fire); Dark is a Darkness-spirit
identity, not a domain; Cipher is never selectable; the Rebind
stabilises, never fixes. Cheats grant no Sleeve power.

## Checks

- 3D: `node --test test/ranks-cheats.test.js` (17 tests)
- Three.js: `node scripts/check-ranks-cheats.mjs` (29 checks)
