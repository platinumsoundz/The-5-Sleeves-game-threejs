import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { soundFX } from './game/audio';
import { installGuildBridge } from './game/guildBridge';

// guild.game v1 BGM/exit bridge: installs only when framed by the exact
// Guild origin with ?guildGameId=the-5-sleeves-threejs (see guildBridge.ts);
// standalone play is unaffected. Drives the shared soundFX singleton.
installGuildBridge(soundFX);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
