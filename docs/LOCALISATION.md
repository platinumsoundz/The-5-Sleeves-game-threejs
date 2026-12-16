# Localisation (i18n)

Hand-rolled, zero new dependencies. Source locale **en-GB**; skeleton core-UI
catalogues for **es, fr, de, pt, ja**.

## Where things live

| Piece | File |
| --- | --- |
| Typed locale registry, catalogues, `translate()`, `resolveLocale()`, Intl helpers | `src/i18n/locales.ts` |
| React provider + `useI18n()` hook (`t`, `formatNumber/Percent/Date/List/Seconds`) | `src/i18n/i18n.tsx` |
| Persisted setting (`locale` on `PresentationSettings`) | `src/game/presentation.ts` |
| Language selector | Settings panel (`PresentationPanel`) + main-menu top bar (`MainMenu`) |

## How it works

- **Typed keys.** `enGB` is `as const`; `MessageKey = keyof typeof enGB`, so a
  typo'd key is a compile error. Other catalogues are
  `Partial<Record<MessageKey, string>>` — they may omit keys, never invent
  untyped ones.
- **Fallback chain.** `translate(locale, key, params)` walks
  locale catalogue → en-GB → the key itself. A skeleton locale therefore
  never renders blank text; untranslated strings show in English (UK).
- **Interpolation.** `{name}` placeholders. Number params are formatted with
  `Intl.NumberFormat` for the active locale, `Date` params with
  `Intl.DateTimeFormat`. A missing param is left as `{name}` so it is visible
  in testing instead of silently blank.
- **Pluralisation.** When `params.count` is a number, `key.<category>`
  (category from `Intl.PluralRules` for the *target* locale) then `key.other`
  are tried before the bare key, in each catalogue along the fallback chain.
  Example: `t('hud.shards', { count })` → `hud.shards.one` / `.other`.
- **Intl formatting.** Use the hook helpers, never `toLocaleString()` with no
  locale and never hand-rolled grouping/percent/date code:
  `formatNumber`, `formatPercent` (takes a fraction), `formatDate`,
  `formatList`, `formatSeconds` (localised unit).
- **Document language.** `I18nProvider` keeps `<html lang>`, `<html dir>` and
  `document.title` in sync with the active locale. This is also an
  accessibility requirement: screen readers pick voice/pronunciation from
  `lang`. `index.html` ships `lang="en-GB"` for first paint.
- **Persistence & first run.** The choice is stored inside the existing
  settings object (unified store `settings.presentation` section,
  migrated from `sleeves-threejs.presentation.v1`), so it travels with
  save export/import. On first run (or a pre-i18n save with no `locale`
  field) the starting locale is detected from `navigator.languages` via
  `resolveLocale()` (`fr-CA` → `fr`, `PT_br` → `pt`, any `en-*` → `en-GB`,
  unknown → `en-GB`). Once saved, the player's choice always wins. Resetting
  settings deliberately keeps the current language.
- **Selector.** Options show each language's native name with a `lang`
  attribute; skeleton locales are marked "· core UI". Changing language in
  Settings announces the change to screen readers in the *new* language.

## Coverage — what is and is not translated

Catalogue coverage of the keyed strings is ~90% for es/fr/de/pt and ~88% for
ja (`localeCoverage()` in `locales.ts`; en-GB is 100%). But that is coverage
of the **keyed core chrome only**. Wired through `t()` today:

- App chrome: skip link, loading, canvas/main labels, photo button, mode and
  language announcements.
- Main menu: kicker, asset status, badge, intro, all five mode cards
  (tag/title/description), panel/tutorial/records/wardrobe/export/import
  buttons, audio toggle, music-player label.
- Settings panel: tabs, headings, every settings label (difficulty, language,
  text size, high contrast, reduced motion, volumes, camera, screen shake),
  reset, achievements heading/count, daily-challenge heading (Intl date).
- HUD: health/Sleeve/stamina labels and bar names, level, Shards (plural),
  quest-chain labels, boss health, shop/map/skills/settings/mute/menu,
  fighting wins/round/stage/rung/boss labels, super-ready, combo (plural),
  run clock, timer.
- Results: rematch/restart/next-rung/ladder, ladder points, champion/rung
  lines, Boss Rush cleared/down/run-over lines, results kicker, rank/best
  rank, menu buttons.

**Not yet keyed (still English in every locale):** story/dialogue/Cipher log
text, quest and mission copy, codex and achievement bodies, difficulty
blurbs, shop/skill/map contents, tutorial steps, character-studio labels,
arena/boss-rush lobby copy, records boards, wardrobe/emote names, engine
callouts/banners, and game-layer summary strings (e.g. in `leaderboards.ts`,
`seasonal.ts`). These fall back to English rather than breaking, but they are
the bulk of the remaining translation work. Do not claim the game is "fully
translated" until they are keyed and translated.

## Adding a string / a locale

1. Add the key to `enGB` first (that makes it a valid `MessageKey`).
2. Use `t('your.key', { … })` in the component; format numbers/dates via the
   hook helpers, not string concatenation.
3. Add translations to the skeleton catalogues as they become available —
   partial is fine, fallback covers the rest.
4. New locale: add a `LocaleCode`, a registry entry (native name, `dir`,
   `complete: false` until it matches en-GB), and it automatically appears in
   both selectors and in `resolveLocale()`.

## Canon guardrail

Localisation must never introduce a selectable Cipher domain. The four
Sleeve domains are Wind, Water, Earth and Fire (`DOMAIN_LIST` in
`src/game/canon.ts`); Cipher is a distinct ally/identity, not a domain, in
every locale. Domain names in HUD labels are passed through as data, not
translated into new domains.
