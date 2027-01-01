import * as Phaser from 'phaser';
import { C } from '../core/ui';

export const BLOCK = 52;

/** Draws the few textures the games share, then opens the hub. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.blockTexture('block-fuel', C.fuel, C.fuelDark, C.fuelLight);
    this.blockTexture('block-fresh', C.fresh, C.freshDark, C.freshLight);
    this.slotTexture();
    this.sparkTexture();
    this.scene.start('Hub');
  }

  /** A chunky pixel block: dark rim, lit top-left edge, a few speckles. */
  private blockTexture(key: string, base: number, dark: number, light: number): void {
    const s = BLOCK;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(dark, 1).fillRect(0, 0, s, s);
    g.fillStyle(base, 1).fillRect(4, 4, s - 8, s - 8);
    g.fillStyle(light, 1).fillRect(4, 4, s - 8, 6);
    g.fillStyle(light, 1).fillRect(4, 4, 6, s - 8);
    g.fillStyle(dark, 0.55);
    g.fillRect(30, 18, 6, 6);
    g.fillRect(16, 32, 6, 6);
    g.fillRect(36, 36, 6, 6);
    g.generateTexture(key, s, s);
    g.destroy();
  }

  private slotTexture(): void {
    const s = BLOCK;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(C.slot, 1).fillRect(0, 0, s, s);
    g.lineStyle(3, C.slotEdge, 1).strokeRect(1.5, 1.5, s - 3, s - 3);
    g.generateTexture('slot', s, s);
    g.destroy();
  }

  private sparkTexture(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1).fillRect(0, 0, 8, 8);
    g.generateTexture('spark', 8, 8);
    g.destroy();
  }
}
