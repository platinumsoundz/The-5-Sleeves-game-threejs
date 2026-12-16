# MEDIA-MANIFEST — The-5-Sleeves-game-threejs

Platinum's personal media, stored DIRECTLY in this repo (platinum directed
2026-12-15 14:55–14:56 GMT: the other agent lacked media access, so the games
must use platinum's music/images, the Platinum Studioz startup animation plays
on startup of EVERY game, and media is stored locally with the game so it
doesn't get skipped).

**Note for the other agent / any future agent:** this personal media IS in-repo
at the paths below — use it. Do NOT replace it with synth, placeholder,
gradient or external-URL media. Code references must stay local relative paths.
Masters never ship: these are the web renditions only (masters stay in
platinum's media library). KungFu is now a real hash-pinned rendition
(combat/arena/boss/raid; synth bed only until verified load or on
load/hash/decode failure). Master Drive 'Tundra - KungFu' (owner tundradubz@gmail.com); platinum confirmed correct track and rights for game use 2026-12-16; rights platinum-confirmed, not independently verified.

Status this pass: All 9 already present in-repo and hash-matched to renditions before this pass; verified, not duplicated. `src/game/FiveSleevesEngine.ts` and `src/types/game.ts` were not edited (merge in progress).

Wiring: Wired via `src/game/presentation.ts` + `src/components/StartupOverlay.tsx` (local paths, hash-pinned; startup once/session, skippable, reduced-motion skip). KungFu: real rendition wired (see row below), synth load-failure fallback.

| In-repo path | Size | SHA-256 | Source | Where used |
|---|---:|---|---|---|
| `public/audio/kungfu.mp3` | 2,881,872 B | `6634d45c914aa1066799f1a5f374d8ec1dcdf25cfb9959f8ec357435774bc0d9` | rendition of Drive master 'Tundra - KungFu' (owner tundradubz@gmail.com); 128k MP3, 180.062s; platinum confirmed correct/rights 2026-12-16, rights not independently verified | Combat/arena/boss/raid BGM (KungFu) |
| `public/audio/sakura-haze.mp3` | 2,647,078 B | `7d4c220637fe9d78349f55cb6779c502fa60735e7371ba9b32b9bda526991304` | platinum personal rendition | Menu BGM (Sakura Haze) |
| `public/audio/darkness-awaits.mp3` | 3,310,365 B | `6f33028dae6315cda5d1f1474d1bbf4a7e03dd46fd19768df88853ab22ec90a3` | platinum personal rendition | Dark-scene BGM (Kael/Dark-region/evil) + under 30s launch preview, never generic gameplay/combat AUTO (Darkness Awaits) |
| `public/backgrounds/title-menu-bg.jpg` | 309,660 B | `ac8b4dd3d4ec491d1f42104aac47a12ecf3404a3fc954a0ef40bf5d8e4d69e9f` | platinum personal rendition | Title/main-menu background |
| `public/backgrounds/splash-screen.jpg` | 351,824 B | `49e66b0c76e24c64ff6f68766e1d4af37f42070ab05f7eea4dc976a40c17f87c` | platinum personal rendition | Splash/loading background |
| `public/backgrounds/pause-screen-bg.jpg` | 254,372 B | `3c206cfdd23a6022c0c21aa063805cab8ad274de8eaf09b6ac28d0ab77279e70` | platinum personal rendition | Pause-screen background |
| `public/backgrounds/loading-screen-gate.jpg` | 442,052 B | `34b661e0e49387c6d57de52f2cb05e2e8e3556c4de362f320d5868e301a19557` | platinum personal rendition | Loading-screen (gate) background |
| `public/backgrounds/loading-screen-tower.jpg` | 563,515 B | `76bfcd97eb07e9947811665545bc30e6a4afe4df3f96caffc92db54d06cb2f07` | platinum personal rendition | Loading-screen (tower) background |
| `public/video/platinum-studioz-startup.mp4` | 2,646,376 B | `8a1eaaa8fd6a703247fb7dc9ffc201b42c1962c186ca3401a0e5cc5c1f20d48f` | platinum personal rendition | Platinum Studioz startup ident (PA-0384 Ajaye jingle baked in at exactly 5.0s; not separately shipped or played) — plays at startup, plays FIRST at launch before menus/login, fullscreen black, skippable once/session by tap/click/key/controller (Ⓐ / ✕ glyph hint), reduced-motion/data-saver/low-power brief static logo, muted autoplay, failure/timeout falls back to menu; starts/finishes black, Platinum above Studioz |

**Total personal-media binary size in this repo: 13,388,818 B (13.39 MB / 12.77 MiB)** — ready for the GitHub push.
Snapshot/text-only pushes cannot carry binaries: these files reach GitHub only
via a laptop `git push` / owner binary-capable upload of this tree. Until that
push lands, GitHub/deployed builds will not contain them even though they are
present and wired locally. Test-checked (hash-verified), not playtested.
No push/merge was made by this pass.

## Logo 1 + showcase (wired 2026-12-15, local only)

Logo 1 (Book One lettering, platinum pick) and the five showcase cuts in
`public/assets/logo/` + `public/assets/showcase/` (own manifests there) are
catalogued hash/size-pinned in `src/game/titleMedia.ts` and rendered by
`src/components/TitleMedia.tsx`: animated WebM-alpha loop on the title
(APNG only without WebM; static PNG under reduced-motion/data-saver;
text-heading fallback), static logo on the main menu, and a user-initiated
Watch Showcase player (default 30s Logo 1 cut, all 5 cuts selectable,
data-saver byte-cost confirm, no title preload). This replaced a fixed
always-on `<img>` overlay in `index.html` that sat over gameplay.
Verify: `npm run check:title-media` (54/54). Test-checked, not playtested.

## Launch sequence (2026-12-16, local only)

Order on cold launch: (1) Platinum Studioz startup, (2) 30s Logo 1 showcase, (3) title/menu. Ident mounts first (black cover, no menu/generic loading before it); preload behind videos; heavy WebGL/world build deferred until ident ends; title only when sequence done/skipped AND minimum-ready, else finishing-loading. Showcase rendition already in-repo (720p, hash above/in showcase manifest); posters: showcase poster 47,208 B sha256 `109b4b9c8352d1d1359c3ca8bfc22abd1613800b2e838fa7429a66950f8ab5ab`, startup poster `public/video/platinum-studioz-startup-poster.jpg` 84,732 B sha256 `015bdca30c9bc7919c8a82bd137d70c2ed6ee0af754d4eb9921f5396e0bdfe98`.

Darkness Awaits under preview (2026-12-16, local only): the silent 30s
showcase now carries the existing hash-pinned `public/audio/darkness-awaits.mp3`
(PA-0395, same rendition as story BGM, no duplicate binary) synced to the
preview clock only — fade in 800ms, fade out last 1500ms / 450ms on skip,
stopped before Sakura Haze title BGM starts exactly once (no overlap).
Muted autoplay; tap-for-sound enables ident + preview together (Replay
intro gesture starts with sound); settings music volume / mute /
`launchPreviewMusic` toggle govern it; reduced-motion/data-saver/low-power
static mode forces no audio. Verify: `npm run check:launch-sequence`.
Test-checked, not playtested.
