import * as Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { store } from './core/store';
import { SharpCamera } from './core/sharp';
import { DENSITY, H, W } from './core/ui';
import { BootScene } from './scenes/BootScene';
import { HubScene } from './scenes/HubScene';
import { ProfileScene } from './scenes/ProfileScene';
import { Make10Scene } from './games/make10/Make10Scene';
import { LanderScene } from './games/lander/LanderScene';
import { PushRollScene } from './games/pushroll/PushRollScene';

registerSW({
  immediate: true,
  // A new version takes over in the background. By default the page would reload for it, in the middle of a level:
  // it goes on as it is, and the parent page says that there is news (see core/newVersion.ts).
  onNeedReload: () => {},
});
// The browser looks for a new version only when the page loads, and an app that comes back from the
// iPad's Home Screen does not load again. Offline there is nothing to find, and nothing to say.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
});

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W * DENSITY,
  height: H * DENSITY,
  backgroundColor: '#0b1026',
  // Smoothed edges take a good part of the time of a frame. On a sharp screen nobody sees them.
  render: { antialiasGL: DENSITY < 2 },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  plugins: { scene: [{ key: 'sharp', plugin: SharpCamera, mapping: 'sharp' }] },
  scene: [BootScene, HubScene, ProfileScene, Make10Scene, PushRollScene, LanderScene],
});

// Handle for the smoke test and for poking around in the console.
(window as unknown as { __wallE: unknown }).__wallE = { game, store };
