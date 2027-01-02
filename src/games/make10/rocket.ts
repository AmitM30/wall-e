import * as Phaser from 'phaser';
import { C, H } from '../../core/ui';
import { BLOCK as S } from '../../scenes/BootScene';
import { tankPlaces, twoTanks } from './tank';

/** The rocket, and the measures that the screen and every kind of round share. */

export const GAP = 6;
export const ROCKET_X = 300;
export const GROUND_Y = H - 78;
export const BODY_BOTTOM = GROUND_Y - 34;
export const TANK_BOTTOM = BODY_BOTTOM - 18;
/** What two tanks stand further apart than two columns of one, so that hull shows between them. */
const BETWEEN = 34;

/** The length of `n` blocks in a row, or of a stack of them. */
export const blocksLong = (n: number): number => n * S + (n - 1) * GAP;

export interface Rocket {
  body: Phaser.GameObjects.Container;
  /** The places of the tank from the bottom up, as they lie inside `body`. */
  slots: { x: number; y: number }[];
  /** What is in each place: a block, or nothing. */
  blocks: Phaser.GameObjects.Image[];
  /** Lights the tank window while a stack is near. */
  glow: Phaser.GameObjects.Graphics;
  width: number;
  /** Where the hull ends and the nose begins. */
  top: number;
  /** Where the engines are, from the middle: one under each tank. */
  engines: number[];
}

/** The outline of a pointed nose with curved sides, from its base up to its tip. */
function curvedNose(width: number, base: number, tip: number): Phaser.Math.Vector2[] {
  const steps = 12;
  return Array.from({ length: 2 * steps + 1 }, (_, i) => {
    const side = (i - steps) / steps; // -1 at the left foot, 0 at the tip, 1 at the right foot.
    const up = 1 - Math.abs(side);
    return new Phaser.Math.Vector2((Math.sign(side) * (1 - up * up) * width) / 2, base + (tip - base) * up);
  });
}

/** The rocket is as big as its tank, and always stands on the pad. */
export function buildRocket(scene: Phaser.Scene, target: number, filled: number): Rocket {
  const places = tankPlaces(target);
  const cols = Math.max(...places.map((p) => p.col)) + 1;
  const rows = Math.max(...places.map((p) => p.row)) + 1;
  const two = twoTanks(target);
  const apart = two ? BETWEEN : 0;
  const slots = places.map(({ col, row }) => ({
    x: (col - (cols - 1) / 2) * (S + GAP) + (col < cols / 2 ? -apart : apart) / 2,
    y: TANK_BOTTOM - S / 2 - row * (S + GAP),
  }));
  const width = blocksLong(cols) + apart + 40;
  const engines = two ? [-width / 4, width / 4] : [0];
  const top = TANK_BOTTOM - blocksLong(rows) - 18;
  const g = scene.add.graphics();
  // Fins, engine, hull, nose.
  g.fillStyle(C.accentDark, 1);
  g.fillTriangle(-width / 2, BODY_BOTTOM, -width / 2 - 44, BODY_BOTTOM + 26, -width / 2, BODY_BOTTOM - 110);
  g.fillTriangle(width / 2, BODY_BOTTOM, width / 2 + 44, BODY_BOTTOM + 26, width / 2, BODY_BOTTOM - 110);
  g.fillStyle(C.hullDark, 1);
  for (const x of engines) g.fillRect(x - 24, BODY_BOTTOM, 48, 22);
  g.fillStyle(C.hull, 1).fillRoundedRect(-width / 2, top, width, BODY_BOTTOM - top, 14);
  g.fillStyle(C.accent, 1);
  // A wide straight nose looks like the roof of a house, so the wide one is curved.
  if (two) g.fillPoints(curvedNose(width, top + 12, top - 130), true);
  else g.fillTriangle(-width / 2, top + 12, 0, top - 90, width / 2, top + 12);

  // The tank window goes round the places there are: beside a single one on top is plain hull.
  const around = (color: number, pad: number) => {
    const shape = scene.add.graphics().fillStyle(color, 1);
    for (const { x, y } of slots) shape.fillRect(x - S / 2 - pad, y - S / 2 - pad, S + 2 * pad, S + 2 * pad);
    return shape;
  };
  const glow = around(C.freshLight, 12).setVisible(false);

  const body = scene.add.container(ROCKET_X, 0, [g, glow, around(C.slot, 6)]);
  body.setDepth(10);
  const blocks = slots.map(({ x, y }, i) => scene.add.image(x, y, i < filled ? 'block-fuel' : 'slot'));
  body.add(blocks);
  return { body, slots, blocks, glow, width, top, engines };
}
