# The 5 Sleeves Game — Brainstorm: what else the game needs

**Brainstorm by Muse, 11 Dec 2026, from Ashley's prompt: SFX, VFX, guns, spells, projectiles, menus, chat/messaging, online, stats (levels, health, XP) — and anything else that helps.**

This is a research note, not a decision. Nothing here is bought or installed yet. Free options first, as always. Verify each licence on the day you download it.

## SFX (sound effects)

| What | Source | Licence / cost | Notes |
|---|---|---|---|
| Kenney audio packs (UI, impacts, voice, retro) | kenney.nl/assets | CC0, free, no sign-up | First stop. Consistent, short, dry sounds that match the Kenney art style already in the library. |
| Sonniss GDC Game Audio Bundle 2026 | gdc.sonniss.com | Royalty-free commercial, no attribution, free | 7.47 GB, 347+ files, studio-grade. Do not resell as a pack, do not train AI on it. Big download, grab it once and keep it on D:. |
| Freesound | freesound.org | Per-file: CC0 / CC-BY / CC BY-NC | Filter to CC0. For the one specific sound a pack lacks (a door, footsteps on a surface, a creature). Free account needed. |
| Mixkit SFX | mixkit.co | Free licence (read per item) | Short arcade and interface sounds. |
| ZapSplat Basic | zapsplat.com | Free, commercial OK, credit required | 100k+ sounds. Credit in the credits roll. |
| Pixabay SFX | pixabay.com | Pixabay licence, free | Broad general SFX. No reselling as-is. |
| ChipTone / jsfxr / Bfxr | ChipTone (ChipTone by SFB Games, sfxr.me) | Free tools | Generate retro SFX from nothing: lasers, explosions, jumps, pickups, powerups. Good for Sleeve blasts and UI blips. |
| Audacity | audacityteam.org | Free, open source | Edit, normalise, convert, batch-process everything above. |
| Unity Asset Store free audio | assetstore.unity.com | Per-asset EULA | Sort by price: free. Needs a Unity account. |

Ashley's own music scores the game (Platinum-Assets Audio/). SFX is the other half of the audio: footsteps, Sleeve blasts, hits, UI clicks, ambient settlement noise.

## VFX (visual effects)

| What | Source | Licence / cost | Notes |
|---|---|---|---|
| vinish.dev free VFX sprite sheets | vinish.dev/free-vfx | CC BY 4.0 (credit), free | 34 categories, 8x8 sheets, 64 frames at 30fps: explosions, fire, smoke, magic, lightning, muzzle flashes, shields, portals, beams, ice, poison, projectiles, hit flashes. In Unity: slice 8x8 in the Sprite Editor, or use as Texture Sheet Animation in a Particle System. |
| Odd Jelly "Light Sampler" (14 spell VFX) | oddjellygames.itch.io/light-sampler | Free | Holy, dark, arcane, druid, frost, storm, fire. Projectile + burst from each of 7 packs. Unity 6 (Built-in + URP), shader-based on simple meshes, no flipbooks, stays sharp up close. Same files as the paid packs, so buying a pack later just adds more. |
| Eric VFX Studio free packs (5) | ericvfxstudio.com | Free | Magic Circle (URP), Game VFX Collection (URP), RPG VFX Sprite Sheets, and more. Check pipeline (URP/Built-in/HDRP) per pack. |
| ClusterFX 2.0 | itch.io | Free | 145 pixel VFX for Unity 6 (2D URP), one line of C#: slashes, hit sparks, explosions, lightning, fire, water, ice, arcane, holy/shadow magic, pickups, status effects, weather loops. |
| Effekseer | effekseer.github.io | MIT, free | VFX editor + Unity runtime. Make your own effects instead of only using packs. |
| Unity VFX Graph | Built into Unity | Free | GPU particles. The Realistic Magic VFX Pack 2 on the Asset Store is built on it (37 effects: 10 projectiles/spells, 15 hit/explosions, 12 force fields) — check price, it may be paid. |

## Guns, spells, projectiles

- **Guns/weapons:** the Shooter Asset Library already has 132 weapon models (plus 480 vehicles, 516 sci-fi). Muzzle flashes from vinish.dev. Gun sounds from Kenney/Sonniss. A gun is: model + muzzle flash VFX + bang SFX + tracer projectile + hit spark + damage.
- **Spells:** Odd Jelly Light Sampler (above) + Quaternius spell animations already in the library (Spell enter/exit/idle/shoot). A spell is: cast animation + projectile VFX + impact VFX + sound. The four domains (Wind, Water, Earth, Fire) map neatly to spell types.
- **Projectiles:** vinish.dev has an energy orbs/projectiles set (fireball, plasma bolt, magic missile, ice shard, acid glob, dark orb, rocket, homing orb). In Unity a projectile is a small prefab with a Rigidbody/collider, a trail, and a hit effect on impact. The Godot combat prototype and Unity controller templates in the library already show the pattern.
- **Melee:** sword animations are in the Quaternius library (Sword attack/idle). Slash VFX from ClusterFX/vinish.dev. The fighting mode lives or dies on hit feel: hit-stop, screen shake, hit spark, sound.

## Menus and UI (make them better/easier)

- **Kenney UI packs (CC0):** buttons, panels, fonts, icons. Matches the art style. Free.
- **Unity UI Toolkit / uGUI + TextMeshPro:** built into Unity. TextMeshPro is the standard for crisp text.
- **DOTween (free core):** tweening library for menu animations — panels sliding in, buttons popping, health bars draining smoothly. One line of code per animation.
- **Unity Starter Assets:** includes mobile touch controls and a playground scene — a good base for the pause/settings menus.
- **Menu screens the game needs:** main menu, character creator, settings (audio, controls, graphics), pause, inventory, stats/level screen, shop, lobby browser (online), chat window. Build them as prefabs so story, fighting and online modes share them.
- **Imersa "10 Game Systems" (itch.io):** Door system free; Standard $7.99 has Inventory, Save & Load, Shop, Character Customizer; Complete $14.99 adds Starter RPG (dialogue, quests, XP/levels). Cheap if we want ready-made systems instead of writing them.

## Online, chat and messaging

Recommended stack (free tier first):

| Piece | Choice | Cost | Notes |
|---|---|---|---|
| Netcode | Netcode for GameObjects (Unity official) | Free | First-party, integrates with Unity Gaming Services. Best starting point for co-op. Alternatives: Mirror (free, open source, mature) or Fish-Networking (free, open source, high performance). |
| Lobby / sessions | Unity Lobby + Relay (Unity Gaming Services) | Free tier, Relay billed per GiB | Players host lobbies, others join by list or join code. Relay hides the host IP and punches through NAT so friends can connect without port forwarding. |
| Matchmaking | Unity Matchmaker | UGS pricing | Only needed once the player base is big enough for skill-based matching. Skip for now. |
| Voice + text chat | Vivox (Unity Gaming Services) | Free up to 5,000 peak concurrent users | 2D team channels + 3D positional voice, per-player mute/volume, speech-to-text. Unity 6 Vivox Building Block drops voice, text, device selection and a roster into a scene. Text history 7 days (30 with extended retention). |
| In-match text chat | Netcode RPCs | Free | A chat message goes to the host as an RPC, host sends it to everyone in the session. Simple, no extra service. |
| Friends / DMs / clans | Vivox for now; persistent chat later | — | Vivox history is short, so clan/guild chat and DMs outside matches need a separate chat service later (e.g. Stream Chat SDK — check pricing when we get there). Do not build a chat server from scratch. |
| Testing multiplayer | ParrelSync (free) | Free | Run two Editor instances side by side to test netcode without two PCs. |

Online custom character mode needs: accounts/identity (SmartHub was meant to be the identity layer — cloud saves and shared identity are the features that would make SmartHub earn its keep), character data saved per account, and a server-authoritative setup so clients can't cheat stats.

## Stats: levels, health, XP and more

The pattern that works: small independent systems, each a component, talking through events.

| System | Free option | Notes |
|---|---|---|
| Health & damage | atthree-health (free, Unity 6) | Damage types, resistances, armor, critical hits, world-space health bars, regeneration, team systems, death/revive, invulnerability frames. Or write one shared Health component with TakeDamage + an onDeath event — one component serves player, enemies and destructible objects. |
| XP / levels / stats | AnyRPGCore (free, open source) | Full RPG engine: character progression, quests, dialogue, combat, inventory. Big but complete. |
| XP / levels / stats (light) | Smaller Games RPG Rules (MIT, Git URL package) | Stats, XP curves, level growth, learned skills, party state, turn-based combat rules. Unity 6000.6, 54 tests passing. Install from Package Manager via git URL. |
| Stats / items / quests / saves (paid) | Game Modules 4 (Asset Store) | Stats, skills, items, inventory, loot, buffs, quests, save/load, all as ScriptableObjects. Has skills for AI coding assistants (Claude Code, Codex) so an AI can create stats/items/quests in the Editor. Check price. |
| Inventory / shop / saves | Imersa 10 Game Systems (see above) | Inventory, shop, save/load (JSON), character customizer. |
| Save / load | JSON saves (write it) | Save player level, XP, inventory, settings, story progress as JSON. Cloud saves later via Unity Cloud Save (UGS) or SmartHub. |

Stats the game needs: Health, Sleeve energy/mana, XP, level, attack/defence, speed. Enemies share the same Health component. Death fires an event that awards XP and can drop loot (ScriptableObject items). Items and stats as ScriptableObjects so designers (Ashley) can tweak numbers without touching code.

## Anything else that helps (not mentioned yet)

- **Save/load + checkpoints:** JSON saves, checkpoints, coins/platforms that persist. Imersa has it; otherwise write it (small).
- **Character customizer:** bodies/hairstyles/outfits from the asset library + a UI to pick them. Needed for the online custom character mode and for NPC variety.
- **Dialogue + quests:** AnyRPG or the Imersa RPG kit. The story mode needs NPC dialogue and tower missions.
- **HUD:** health bar, Sleeve energy bar, XP bar, minimap, crosshair, damage numbers, boss bar.
- **Settings/pause:** audio, controls, graphics quality, language.
- **Day/night + weather:** Poly Haven HDRIs for skies; vinish.dev weather overlays (rain, snow). The settlement should feel alive.
- **Footsteps + ambient audio:** surface-based footsteps, settlement ambience, wind. Sonniss bundle covers this.
- **Cinematics:** Unity Timeline + Cinemachine (built in) for story cutscenes.
- **Localization:** Japanese is on Ashley's list (he knows Japanese) — Unity Localization package, later.
- **Crash reporting + analytics:** Unity Cloud Diagnostics (free tier) so bugs in the friends' builds get reported instead of silently vanishing.
- **Input:** Unity Input System (built in, in Starter Assets) — keyboard/mouse, gamepad, touch. Rebindable keys for PC.
- **Anti-cheat (online):** server-authoritative stats — the server owns health/XP, clients only send inputs. Netcode/Mirror both support this; it is a design rule, not a plugin.
- **Cloud saves:** Unity Cloud Save (UGS) or SmartHub. This is the feature that makes SmartHub real — shared identity + cloud saves across the Guild and the game.

## Priority order (suggested)

1. Story mode core: movement, camera, combat, health, XP/levels, save/load, one tower.
2. Menus + HUD + character creator UI.
3. SFX + VFX pass (Kenney audio, vinish VFX, Odd Jelly spells).
4. Fighting mode (reuse the same character, rig, animations, hit feel).
5. Online: Netcode + Lobby/Relay + Vivox chat, then custom characters.
6. Cloud saves + SmartHub identity, then the Guild launch.

## What to gather next (free, into D:\game-assets\)

- `audio/sfx/` — Kenney audio packs (CC0), Sonniss GDC 2026 bundle (7.47 GB, keep on D:).
- `vfx/` — vinish.dev sheets (CC BY), Odd Jelly Light Sampler, Eric VFX free packs, ClusterFX 2.0.
- `code/` — Mirror or Fish-Networking (pick one with Netcode as the default), ParrelSync, AnyRPGCore, Smaller Games RPG Rules, atthree-health.
- `ui/` — Kenney UI packs, DOTween (free core via Asset Store/Package Manager).
