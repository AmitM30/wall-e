/** A game that is still wrapped: a present in the place of its tile on the hub. */
import * as Phaser from 'phaser';
import { C } from '../core/ui';

/** The paper, in the colours of the family treat's gift. */
const PAPER = 0xff8fb8;
const PAPER_DARK = 0xe56a98;

/**
 * Draws the present around (0, 0), as big as a tile, with the path's colour round it. A moon
 * hangs on the one that opens tomorrow: after one sleep, for a child who cannot read.
 */
export function drawWrapped(g: Phaser.GameObjects.Graphics, w: number, h: number, path: number, tomorrow: boolean): void {
  const top = -h / 2;
  g.fillStyle(PAPER_DARK, 1).fillRoundedRect(-w / 2, top + 6, w, h, 22);
  g.fillStyle(PAPER, 1).fillRoundedRect(-w / 2, top, w, h, 22);
  // Dots on the paper.
  g.fillStyle(0xffffff, 0.35);
  for (let row = 0; row < 3; row++) {
    for (let x = -w / 2 + 22 + (row % 2) * 17; x < w / 2 - 12; x += 34) g.fillCircle(x, top + h * (0.2 + row * 0.3), 4);
  }
  // The ribbon, both ways, and its bow.
  g.fillStyle(C.fuelLight, 1).fillRect(-14, top, 28, h);
  g.fillRect(-w / 2, -12, w, 24);
  for (const way of [-1, 1]) {
    g.fillStyle(C.fuelLight, 1).fillTriangle(0, 0, way * 52, -30, way * 52, 18);
    g.fillStyle(C.fuel, 1).fillTriangle(way * 10, 0, way * 42, -17, way * 42, 8);
    g.fillStyle(C.fuelLight, 1).fillTriangle(0, 4, way * 30, 40, way * 10, 44);
  }
  g.fillStyle(C.fuel, 1).fillCircle(0, 0, 14);
  g.lineStyle(4, path, 1).strokeRoundedRect(-w / 2, top, w, h, 22);
  if (!tomorrow) return;
  const x = w / 2 - 36;
  const y = h / 2 - 34;
  g.fillStyle(C.panel, 1).fillCircle(x, y, 27);
  g.lineStyle(3, C.fuelLight, 1).strokeCircle(x, y, 27);
  g.fillStyle(C.fuelLight, 1).fillCircle(x - 3, y + 1, 15);
  g.fillStyle(C.panel, 1).fillCircle(x + 5, y - 5, 13);
  g.fillStyle(0xffffff, 1).fillCircle(x + 12, y + 8, 3).fillCircle(x + 8, y - 15, 2);
}
