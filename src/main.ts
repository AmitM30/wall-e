import * as Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { H, W } from './core/ui';
import { BootScene } from './scenes/BootScene';
import { HubScene } from './scenes/HubScene';
import { Make10Scene } from './games/make10/Make10Scene';
import { LanderScene } from './games/lander/LanderScene';

registerSW({ immediate: true });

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
  scene: [BootScene, HubScene, Make10Scene, LanderScene],
});

// Handle for the smoke test and for poking around in the console.
(window as unknown as { __wallE: { game: Phaser.Game } }).__wallE = { game };
