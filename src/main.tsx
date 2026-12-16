import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { soundFX } from './game/audio';
import { installGuildBridge } from './game/guildBridge';
import { captureInstallPrompt } from './game/installPrompt';

// guild.game v1 BGM/exit bridge: installs only when framed by the exact
// Guild origin with ?guildGameId=the-5-sleeves-threejs (see guildBridge.ts);
// standalone play is unaffected. Drives the shared soundFX singleton.
installGuildBridge(soundFX);

// Capture beforeinstallprompt before React renders so an early-fired
// event is not lost; the title screen's Install button is the only
// surface that ever shows it (see installPrompt.ts).
captureInstallPrompt();

// PWA service worker (ported from 3D sw.js): production only, so dev/HMR
// is never served stale. Registration failure is non-fatal (offline simply
// stays unavailable); boot diagnostics surface the state.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* non-fatal */ });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
