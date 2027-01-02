/**
 * Sets up every scene's camera for a canvas of DENSITY pixels to one design pixel, so that a scene
 * is laid out in W by H and needs to know nothing about it. A scene plugin: a new game has it
 * without asking.
 */
import * as Phaser from 'phaser';
import { DENSITY } from './ui';

export class SharpCamera extends Phaser.Plugins.ScenePlugin {
  boot(): void {
    // The camera is made anew each time the scene starts.
    this.systems!.events.on('start', () => {
      const camera = this.systems!.cameras.main;
      camera.setOrigin(0, 0).setZoom(DENSITY);
      // Phaser multiplies a shake by the canvas's width and by the zoom, both DENSITY times the
      // design's, and then draws it zoomed in: so that it shakes as far as it was asked to.
      const shake = camera.shake;
      camera.shake = (duration, intensity = 0.05, ...rest) =>
        shake.call(camera, duration, (intensity as number) / (DENSITY * DENSITY), ...rest);
    });
  }
}
