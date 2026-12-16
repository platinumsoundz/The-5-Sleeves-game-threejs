# AdSense

Consent-gated display slot + optional rewarded hook (`window.PlatinumAds.rewarded()`). Disabled until Google approves this exact domain and publisher/slot env or meta values are set. VIP/no-ads (`platinum-no-ads=true` or rank vip+) suppresses display ads. Rewarded resolves only on a real completed ad; never fake rewards, approval or earnings. Confirm `ads.txt` publisher ID matches the AdSense account before enabling.

## Status 2026-12-16 (ads fix slice, local — not pushed/deployed by this slice)
Publisher confirmed: `pub-8267279636493149` / `ca-pub-8267279636493149`;
payments confirmed set up by owner. Ads code is consent-gated and
**flag-off**; `ads.txt` is live on the 10 domains (owner-reported).
Sites are still **Requires review** in AdSense — no site is approved yet,
no slot IDs exist, and no ads are serving. Do not set any enabled flag
until, in order: (1) this exact domain shows Ready/approved in
AdSense > Sites, (2) a Google-certified CMP message is published for it
(free route: AdSense > Privacy & messaging > European regulations —
EEA+UK+Switzerland, Consent / Do not consent / Manage options, with this
site's privacy URL — then Publish; also a US-states message if US traffic
is monetised), (3) ad units are created and slot IDs configured,
(4) Auto ads is OFF for game surfaces. Then set the CMP declaration
(`google-privacy-messaging`) together with the enabled/client/slot values
in production only and redeploy once. The first-party Privacy choices
banner is not a certified CMP; with Google Privacy & messaging the tag
loads only after first-party advertising acceptance, then Google's own
message collects TCF consent — verify that sequence in a UK/EEA profile
before relying on it, and never click your own live ads.
`*.vercel.app` / `*.pages.dev` subdomains may fail site review as
non-owned root domains; a custom domain may be required (paid — parked
until owner asks). VIP/no-ads (`platinum-no-ads=true` or rank vip+)
suppresses display and rewarded; rewarded is optional, tap-to-start only,
and resolves only on a real completed H5 ad.
Env: `VITE_ADSENSE_ENABLED`, `VITE_ADSENSE_CLIENT_ID`, `VITE_ADSENSE_SLOT`, `VITE_ADSENSE_CMP`, `VITE_ADSENSE_REWARDED_ENABLED` (see `.env.example`). Privacy: `/privacy.html` (new 2026-12-16). Test: `npm run test:ads`.
