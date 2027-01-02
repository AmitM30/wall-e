import * as Phaser from 'phaser';
import { C, DENSITY } from '../core/ui';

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

  /** Graphics to draw a texture with, in design pixels. */
  private pen(): Phaser.GameObjects.Graphics {
    return this.make.graphics({ x: 0, y: 0 }, false).scaleCanvas(DENSITY, DENSITY);
  }

  /** Keeps a square drawing as a texture with DENSITY pixels to one design pixel, shown at its design size. */
  private keep(g: Phaser.GameObjects.Graphics, key: string, size: number): void {
    g.generateTexture(key, size * DENSITY, size * DENSITY);
    g.destroy();
    const frame = this.textures.get(key).get();
    // What Phaser draws is divided by the resolution; what an image measures itself by is this.
    frame.source.resolution = DENSITY;
    (frame as unknown as { data: { sourceSize: { w: number; h: number } } }).data.sourceSize = { w: size, h: size };
  }

  /** A chunky pixel block: dark rim, lit top-left edge, a few speckles. */
  private blockTexture(key: string, base: number, dark: number, light: number): void {
    const s = BLOCK;
    const g = this.pen();
    g.fillStyle(dark, 1).fillRect(0, 0, s, s);
    g.fillStyle(base, 1).fillRect(4, 4, s - 8, s - 8);
    g.fillStyle(light, 1).fillRect(4, 4, s - 8, 6);
    g.fillStyle(light, 1).fillRect(4, 4, 6, s - 8);
    g.fillStyle(dark, 0.55);
    g.fillRect(30, 18, 6, 6);
    g.fillRect(16, 32, 6, 6);
    g.fillRect(36, 36, 6, 6);
    this.keep(g, key, s);
  }

  private slotTexture(): void {
    const s = BLOCK;
    const g = this.pen();
    g.fillStyle(C.slot, 1).fillRect(0, 0, s, s);
    g.lineStyle(3, C.slotEdge, 1).strokeRect(1.5, 1.5, s - 3, s - 3);
    this.keep(g, 'slot', s);
  }

  // A plain white square looks the same at any size, so it stays as it is.
  private sparkTexture(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1).fillRect(0, 0, 8, 8);
    g.generateTexture('spark', 8, 8);
    g.destroy();
  }
}
