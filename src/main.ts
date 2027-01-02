import * as Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { store } from './core/store';
import { H, W } from './core/ui';
import { BootScene } from './scenes/BootScene';
import { HubScene } from './scenes/HubScene';
import { ProfileScene } from './scenes/ProfileScene';
import { Make10Scene } from './games/make10/Make10Scene';
import { LanderScene } from './games/lander/LanderScene';

registerSW({
  immediate: true,
  // A new version takes over in the background. By default the page would reload for it, in the middle of a level:
  // it goes on as it is, and the parent page says that there is news (see core/newVersion.ts).
  onNeedReload: () => {},
});

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#0b1026',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  scene: [BootScene, HubScene, ProfileScene, Make10Scene, LanderScene],
});

// Handle for the smoke test and for poking around in the console.
(window as unknown as { __wallE: unknown }).__wallE = { game, store };
