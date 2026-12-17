// App-shell service worker for The 5 Sleeves Game (Three.js), adapted from
// the 3D game's sw.js to Vite's hashed build: the JS/CSS bundle names are
// unknown here, so the precache is only the stable shell (HTML, manifest,
// icons, title/loading backgrounds) and everything else runtime-caches on
// first use. Bump VERSION whenever shell contents change.
//
// Safe update: a new worker does NOT skipWaiting on install. It waits until
// every tab closes, or until the page posts { type: 'SKIP_WAITING' } (wire
// that to an explicit "update ready — reload" prompt, never silently, so a
// session is never swapped mid-game).
const VERSION = 'v28'; // v28: Poly Haven CC0 realistic props/HDRI runtime-cached from dl.polyhaven.org (KayKit fallback below medium/offline); v27: KayKit CC0 environment packs runtime-cached from pinned CDN (settlement density, procedural fallback before first load); v26: KayKit CC0 operative GLBs runtime-cached from pinned CDN (offline after first load, procedural fallback before); v25: HUD declutter (voice/privacy/perf in Settings, bottom corners touch-only); v24: visual overhaul (kit instancing/face/sockets/weather spread); v23: Traverse Yard universal tailoring; v22: controller fine-tune slice C (split HUD/smoothing/host layout); v21: phone-controller page + local co-op splitscreen; v20: // Spirit convergence spoke + PBR registry expansion (overnight round 28); v19: lighting-rig engine wiring; v18: rig animation blend wiring
const SHELL_CACHE = `sleeves-threejs-shell-${VERSION}`;
const RUNTIME_CACHE = `sleeves-threejs-runtime-${VERSION}`;
const KNOWN_CACHES = [SHELL_CACHE, RUNTIME_CACHE];

const SHELL = [
  './',
  './index.html',
  './controller.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './backgrounds/title-menu-background.webp',
  './backgrounds/title-menu-bg.jpg',
  './backgrounds/loading-screen-gate.jpg',
  // Static Logo 1 only (131 KB): the animated loop and the 19,769,986 B of
  // showcase cuts runtime-cache on first use, never precache.
  './assets/logo/the-5-sleeves-logo.png',
];

// Media and Vite-hashed assets are immutable by name: cache-first, never
// revalidated (revalidating multi-MB BGM/video on every play wastes data).
const MEDIA_PATTERN = /\.(?:png|jpe?g|webp|gif|svg|ico|mp3|ogg|wav|mp4|webm|woff2?|ttf)$/i;

function isImmutable(url) {
  return url.pathname.includes('/assets/') || MEDIA_PATTERN.test(url.pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      // Cache each resource independently: one missing optional background
      // must not abort installation of the whole offline shell.
      await Promise.allSettled(SHELL.map((asset) => cache.add(asset)));
      // Deliberately no skipWaiting(): see safe-update note above. A first
      // install still activates immediately (nothing to wait behind).
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Only retire this game's old caches — never another app's on a
      // shared origin.
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('sleeves-threejs-') && !KNOWN_CACHES.includes(key))
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function put(cacheName, request, response) {
  // Never cache partial (206/range) or error responses: video seeking
  // would otherwise poison the cache with a slice of the startup ident.
  if (!response || response.status !== 200) return response;
  const copy = response.clone();
  caches.open(cacheName).then((cache) => cache.put(request, copy)).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  // Range requests (video/audio seeking) go straight to the network.
  if (request.headers.has('range')) return;
  const url = new URL(request.url);
  // Google Fonts (the three OFL UI faces) cache-first so the installed
  // PWA keeps its typography offline after first load; the stylesheet
  // URL is versioned by the family/weight query in index.html and the
  // woff2 files are immutable. Other cross-origin hosts (Guild etc.)
  // keep their own caching.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(request).then(
        (cached) => cached || fetch(request).then((response) => put(RUNTIME_CACHE, request, response)),
      ),
    );
    return;
  }
  // KayKit CC0 operative + environment models: pinned-commit CDN files are immutable,
  // so cache-first like the fonts — after the first online load the
  // animated operatives work offline; before it, the game falls back
  // to procedural rigs. Only the pinned pack path is cached, no other
  // cross-origin host.
  const KAYKIT_PINNED_PATHS = [
    '/KayKit-Character-Pack-Adventures-1.0@672074b73ba276876a19e8816ecdc5241817ab47/',
    '/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/',
    '/KayKit-City-Builder-Bits-1.0@63976910ca04d16f0fc531b9c614244be8128713/',
    '/KayKit-Furniture-Bits-1.0@96d5930a8dbdb363409bbc2d3341718b00e17c9c/',
    '/KayKit-Halloween-Bits-1.0@6dc69bf6b2fa766a985754f35ec6a0324090e6c6/',
    '/KayKit-Prototype-Bits-1.0@bb159596f4f5106b663741d002c8eb45c80c0f41/',
    '/KayKit-Dungeon-Remastered-1.0@b0ca9bd96a8072ab36a3a5464f00ed1e06a16d07/',
  ];
  if (url.hostname === 'dl.polyhaven.org'
    && url.pathname.startsWith('/file/ph-assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) => cached || fetch(request).then((response) => put(RUNTIME_CACHE, request, response)),
      ),
    );
    return;
  }
  if (url.hostname === 'cdn.jsdelivr.net'
    && KAYKIT_PINNED_PATHS.some((pinned) => url.pathname.includes(pinned))) {
    event.respondWith(
      caches.match(request).then(
        (cached) => cached || fetch(request).then((response) => put(RUNTIME_CACHE, request, response)),
      ),
    );
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Navigations go to the network first so a deploy is picked up; offline
  // falls back to the cached shell. The shell is stored under the canonical
  // index URL so query-string visits (?guildGameId=…) share one entry.
  if (request.mode === 'navigate') {
    // Controller page keeps its own shell entry: an offline phone
    // must not be served the game index (or vice versa).
    const isController = url.pathname.endsWith('/controller.html');
    const shellKey = isController ? './controller.html' : './index.html';
    event.respondWith(
      fetch(request)
        .then((response) => put(SHELL_CACHE, shellKey, response))
        .catch(async () => (await caches.match(shellKey)) || caches.match('./index.html') || caches.match('./')),
    );
    return;
  }

  if (isImmutable(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) => cached || fetch(request).then((response) => put(RUNTIME_CACHE, request, response)),
      ),
    );
    return;
  }

  // Everything else same-origin (manifest, JSON, unhashed static files):
  // stale-while-revalidate — instant starts, background refresh.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => put(RUNTIME_CACHE, request, response))
        .catch(() => cached);
      return cached || network;
    }),
  );
});
