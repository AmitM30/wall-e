import * as Phaser from 'phaser';
import { PALETTE } from '../../core/avatars';
import { C, starfield } from '../../core/ui';
import { wholeRows, type Mirror, type Picture } from './pictures';

/** The drawing of Mirror Blocks: blocks, the board, the mirror and what is beside them. */

/** Where the board is on the screen. */
export interface Board {
  size: number;
  cell: number;
  left: number;
  top: number;
}

export const FOLD_AT = { x: 928, y: 418 };
export const SPEAKER_AT = { x: 96, y: 668 };
/** The colours stand above the speaking character, also when there are four. */
export const trayAt = (k: number, of: number): { x: number; y: number } => ({ x: 96, y: 360 + (k - (of - 1) / 2) * 116 });

export function boardFor(size: number): Board {
  const cell = Math.min(96, Math.floor(640 / size));
  return { size, cell, left: 512 - (size * cell) / 2, top: 418 - (size * cell) / 2 };
}

export function placeAt(board: Board, i: number): { x: number; y: number } {
  return {
    x: board.left + ((i % board.size) + 0.5) * board.cell,
    y: board.top + (Math.floor(i / board.size) + 0.5) * board.cell,
  };
}

const TEXTURE = 96;
export const blockKey = (letter: string): string => `mirror-block-${letter}`;

const shade = (color: number, by: number): number => {
  const c = Phaser.Display.Color.IntegerToColor(color);
  const mix = (v: number) => Math.round(by > 0 ? v + (255 - v) * by : v * (1 + by));
  return Phaser.Display.Color.GetColor(mix(c.red), mix(c.green), mix(c.blue));
};

/** A block of every colour, in the style of the other games: dark rim, lit top-left edge. */
export function makeBlocks(scene: Phaser.Scene): void {
  const s = TEXTURE;
  for (const [letter, color] of Object.entries(PALETTE)) {
    if (scene.textures.exists(blockKey(letter))) continue;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(shade(color, -0.4), 1).fillRect(0, 0, s, s);
    g.fillStyle(color, 1).fillRect(7, 7, s - 14, s - 14);
    g.fillStyle(shade(color, 0.45), 1).fillRect(7, 7, s - 14, 11).fillRect(7, 7, 11, s - 14);
    g.fillStyle(shade(color, -0.4), 0.45);
    for (const [x, y] of [
      [56, 34],
      [30, 60],
      [66, 66],
    ])
      g.fillRect(x, y, 10, 10);
    g.generateTexture(blockKey(letter), s, s);
    g.destroy();
  }
}

export function block(scene: Phaser.Scene, x: number, y: number, size: number, letter: string): Phaser.GameObjects.Image {
  return scene.add.image(x, y, blockKey(letter)).setDisplaySize(size, size);
}

export function sky(scene: Phaser.Scene): void {
  starfield(scene, 70);
}

/** The empty places. On a flat mirror the lower half is water, and the picture is reflected in it. */
export function drawPlaces(g: Phaser.GameObjects.Graphics, board: Board, mirror: Mirror): void {
  const { size, cell, left, top } = board;
  const wide = size * cell;
  g.fillStyle(C.panel, 0.92).fillRoundedRect(left - 8, top - 8, wide + 16, wide + 16, 14);
  // Still water under the whole lower half, out to the edge of the board.
  if (mirror === 'flat') g.fillStyle(0x2b6d99, 1).fillRoundedRect(left - 8, top + wide / 2, wide + 16, wide / 2 + 8, { tl: 0, tr: 0, bl: 14, br: 14 });
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const water = mirror === 'flat' && r >= size / 2;
      g.fillStyle(water ? 0x1f5a86 : C.slot, 1).fillRect(left + c * cell + 2, top + r * cell + 2, cell - 4, cell - 4);
      g.lineStyle(2, water ? 0x4f95c4 : C.slotEdge, 0.8).strokeRect(left + c * cell + 2, top + r * cell + 2, cell - 4, cell - 4);
    }
  }
}

/** The glowing mirror: a line up and down, across, or both. */
export function drawMirror(g: Phaser.GameObjects.Graphics, board: Board, mirror: Mirror): void {
  const { size, cell, left, top } = board;
  const wide = size * cell;
  const mid = { x: left + wide / 2, y: top + wide / 2 };
  const lines: [number, number, number, number][] = [];
  if (mirror !== 'flat') lines.push([mid.x, top - 14, mid.x, top + wide + 14]);
  if (mirror !== 'upright') lines.push([left - 14, mid.y, left + wide + 14, mid.y]);
  for (const [width, color, alpha] of [
    [22, 0x7fdcff, 0.16],
    [12, 0x7fdcff, 0.4],
    [5, 0xffffff, 1],
  ]) {
    g.lineStyle(width, color, alpha);
    for (const line of lines) g.lineBetween(...line);
  }
  if (mirror !== 'flat') return;
  // The surface of still water shines: a pale band, and a few glints just under it.
  g.fillStyle(0xbff1ff, 0.22).fillRect(left - 14, mid.y, wide + 28, 14);
  g.fillStyle(0xffffff, 0.8);
  for (let k = 0; k < size; k++) g.fillRect(left + (k + (k % 2 ? 0.15 : 0.5)) * cell, mid.y + (k % 3 === 1 ? 15 : 8), cell * 0.3, 3);
}

/** The shape to trace: a faint block with a white edge. */
export function hintBlock(scene: Phaser.Scene, x: number, y: number, size: number, letter: string): Phaser.GameObjects.Container {
  const edge = scene.add.graphics();
  edge.lineStyle(3, 0xffffff, 0.45).strokeRect(-size / 2 + 5, -size / 2 + 5, size - 10, size - 10);
  return scene.add.container(x, y, [block(scene, 0, 0, size - 10, letter).setAlpha(0.26), edge]);
}

/** A place where a twin is missing: an outline that wobbles with the blocks that are wrong. */
export function gapMark(scene: Phaser.Scene, x: number, y: number, size: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.lineStyle(5, 0xffffff, 0.9);
  const half = size / 2 - 8;
  const dash = half / 2;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    g.lineBetween(sx * half, sy * half, sx * (half - dash), sy * half);
    g.lineBetween(sx * half, sy * half, sx * half, sy * (half - dash));
  }
  return g;
}

/** The big round button: a flap of the picture folding over the mirror. */
export function foldArt(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(C.freshDark, 1).fillCircle(0, 7, 68);
  g.fillStyle(C.fresh, 1).fillCircle(0, 0, 68);
  // The mirror, a solid half, and its twin in outline.
  g.fillStyle(0xffffff, 1).fillRect(-3, -40, 6, 80);
  g.fillTriangle(-40, -26, -12, -12, -12, 30).fillTriangle(-40, -26, -40, 18, -12, 30);
  g.lineStyle(5, 0xffffff, 1).strokePoints(
    [
      new Phaser.Math.Vector2(40, -26),
      new Phaser.Math.Vector2(12, -12),
      new Phaser.Math.Vector2(12, 30),
      new Phaser.Math.Vector2(40, 18),
    ],
    true,
    true,
  );
  // An arrow over the top, from one half to the other.
  g.lineStyle(6, C.freshDark, 1).beginPath().arc(0, -24, 25, Math.PI * 1.1, Math.PI * 1.9).strokePath();
  g.fillStyle(C.freshDark, 1).fillTriangle(30, -42, 30, -22, 12, -31);
  return g;
}

/** One of the six marks along the top: a pair of wings, filled when its picture is whole. */
export function drawPip(g: Phaser.GameObjects.Graphics, done: boolean, now: boolean): void {
  g.clear();
  for (const side of [-1, 1]) {
    const wing = [
      new Phaser.Math.Vector2(side * 3, 0),
      new Phaser.Math.Vector2(side * 19, -13),
      new Phaser.Math.Vector2(side * 19, 13),
    ];
    if (done) g.fillStyle(side < 0 ? C.fuelLight : C.good, 1).fillPoints(wing, true);
    else g.lineStyle(3, now ? C.fuelLight : C.panelEdge, 1).strokePoints(wing, true, true);
  }
  g.fillStyle(done || now ? 0xffffff : C.panelEdge, 1).fillRect(-1.5, -15, 3, 30);
}

/** A whole picture drawn small, for the choice of a pack. */
export function smallPicture(scene: Phaser.Scene, x: number, y: number, cell: number, picture: Picture): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  const rows = wholeRows(picture);
  // The rows with blocks in sit in the middle, not the empty ones above and below.
  const filled = rows.flatMap((row, r) => (/[^.]/.test(row) ? [r] : []));
  const top = -((filled[0] + filled[filled.length - 1] + 1) / 2) * cell;
  const left = -(rows.length / 2) * cell;
  rows.forEach((row, r) =>
    [...row].forEach((letter, c) => {
      const color = PALETTE[letter];
      if (color !== undefined) g.fillStyle(color, 1).fillRect(left + c * cell, top + r * cell, cell - 1.5, cell - 1.5);
    }),
  );
  return g;
}
