/** Pixel Plotter's drawing: the blocks, the grid with its axes, and the small grid of level 4. */

import * as Phaser from 'phaser';
import { PALETTE } from '../../core/avatars';
import { C, HEX, txt } from '../../core/ui';
import { num, type Block, type Cell } from './levels';

/** A grid on screen: its top left corner, the side of a square, the number of squares and the first number. */
export class Board {
  constructor(
    readonly left: number,
    readonly top: number,
    readonly side: number,
    readonly size: number,
    readonly low: number,
  ) {}

  get width(): number {
    return this.side * this.size;
  }

  /** The middle of a square, on screen. */
  spot({ x, y }: Cell): { x: number; y: number } {
    return {
      x: this.left + (x - this.low + 0.5) * this.side,
      y: this.top + this.width - (y - this.low + 0.5) * this.side,
    };
  }

  /** A place on screen, in squares from the left and from the bottom. */
  places(x: number, y: number): { col: number; row: number } {
    return { col: (x - this.left) / this.side, row: (this.top + this.width - y) / this.side };
  }
}

const shade = (color: number, by: number): number => {
  const c = Phaser.Display.Color.IntegerToColor(color);
  const k = (v: number) => Phaser.Math.Clamp(Math.round(by > 0 ? v + (255 - v) * by : v * (1 + by)), 0, 255);
  return Phaser.Display.Color.GetColor(k(c.red), k(c.green), k(c.blue));
};

/** A rounded block with a light along its top, centred on (0, 0). Our own, and not a cube of any game. */
export function drawBlock(g: Phaser.GameObjects.Graphics, colour: string, side: number, x = 0, y = 0): Phaser.GameObjects.Graphics {
  const w = side * 0.9;
  const r = side * 0.22;
  const color = PALETTE[colour];
  g.fillStyle(shade(color, -0.35), 1).fillRoundedRect(x - w / 2, y - w / 2, w, w, r);
  g.fillStyle(color, 1).fillRoundedRect(x - w / 2, y - w / 2, w, w * 0.86, r);
  g.fillStyle(shade(color, 0.55), 0.9).fillRoundedRect(x - w * 0.32, y - w * 0.36, w * 0.36, w * 0.12, w * 0.06);
  return g;
}

export const block = (scene: Phaser.Scene, board: Board, b: Block): Phaser.GameObjects.Graphics => {
  const { x, y } = board.spot(b);
  return drawBlock(scene.add.graphics({ x, y }), b.colour, board.side);
};

export interface Numbers {
  /** The number under each column and beside each row, first to last. */
  across: Phaser.GameObjects.Text[];
  up: Phaser.GameObjects.Text[];
  /** Everything that was drawn, to go into a picture's own layer. */
  all: Phaser.GameObjects.GameObject[];
}

/**
 * The grid: squares, both axes through the middle of column 0 and row 0, the origin ringed, and a
 * number for every column and row outside the edge, where no block can hide it.
 */
export function drawBoard(scene: Phaser.Scene, board: Board, size: number = 22): Numbers {
  const { left, top, side, width, low } = board;
  const g = scene.add.graphics();
  g.fillStyle(C.slot, 1).fillRoundedRect(left - 4, top - 4, width + 8, width + 8, 10);
  g.lineStyle(1.5, C.slotEdge, 0.55);
  for (let i = 0; i <= board.size; i++) {
    g.lineBetween(left + i * side, top, left + i * side, top + width);
    g.lineBetween(left, top + i * side, left + width, top + i * side);
  }
  const zero = board.spot({ x: 0, y: 0 });
  g.lineStyle(3, C.hullDark, 0.85);
  g.lineBetween(left, zero.y, left + width + 12, zero.y);
  g.lineBetween(zero.x, top - 12, zero.x, top + width);
  g.fillStyle(C.hullDark, 1);
  g.fillTriangle(left + width + 20, zero.y, left + width + 8, zero.y - 7, left + width + 8, zero.y + 7);
  g.fillTriangle(zero.x, top - 20, zero.x - 7, top - 8, zero.x + 7, top - 8);
  g.lineStyle(3, C.fuelLight, 1).strokeCircle(zero.x, zero.y, side * 0.2);

  const across = [];
  const up = [];
  for (let i = 0; i < board.size; i++) {
    const at = board.spot({ x: low + i, y: low + i });
    across.push(txt(scene, at.x, top + width + size * 0.9, num(low + i), size, HEX.dim));
    up.push(txt(scene, left - size * 1.05, at.y, num(low + i), size, HEX.dim));
  }
  return { across, up, all: [g, ...across, ...up] };
}
