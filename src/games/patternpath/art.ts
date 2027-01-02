import * as Phaser from 'phaser';
import { drawAvatar } from '../../core/avatars';
import { C, H, HEX, W, starfield, txt } from '../../core/ui';
import type { Cell, Kind } from './pattern';

/** The Moon, the road and what drives on it, drawn in code, and the measures they share. */

/** A block of the road is a square of this size, and stands this far from the next. */
export const BLOCK = 78;
export const SPACING = 84;
/** Where the wheels go on a road of blocks. */
export const ROAD_TOP = 318;
/** The ground that stacks stand on, and one block of a stack. */
export const STACK_BASE = 420;
export const CUBE_W = 72;
export const CUBE_H = 26;
/** Where the plain begins under the canyon. */
const PLAIN = 470;

/** The middle of place `i` on a road of `length` places. */
export const placeX = (i: number, length: number): number => W / 2 + 11 + (i - (length - 1) / 2) * SPACING;

const KIND_COLOURS: Record<Kind, [face: number, edge: number]> = {
  circle: [0xf2a93b, 0xa86a12],
  star: [0x9a6ae8, 0x5e3aa8],
  wave: [0x2f8fd0, 0x175a8a],
  triangle: [0xe2588c, 0x9a2d58],
};

/** The bold mark on a block: told apart by shape alone, with no colour. */
function drawMark(g: Phaser.GameObjects.Graphics, kind: Kind, r: number): void {
  const edge = 0x0b1026;
  if (kind === 'circle') {
    g.fillStyle(0xffffff, 1).fillCircle(0, 0, r * 0.82);
    g.lineStyle(4, edge, 1).strokeCircle(0, 0, r * 0.82);
    return;
  }
  if (kind === 'wave') {
    // Two waves, one over the other: one alone can be read as a letter.
    for (const dy of [-r * 0.46, r * 0.46]) {
      const pts = Array.from({ length: 25 }, (_, i) => {
        const t = i / 24;
        return new Phaser.Math.Vector2((t - 0.5) * r * 2.2, dy - Math.sin(t * Math.PI * 2) * r * 0.3);
      });
      g.lineStyle(r * 0.34 + 5, edge, 1).strokePoints(pts);
      g.lineStyle(r * 0.34 - 1, 0xffffff, 1).strokePoints(pts);
    }
    return;
  }
  const pts: Phaser.Math.Vector2[] = [];
  const corners = kind === 'star' ? 10 : 3;
  for (let i = 0; i < corners; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / corners;
    const rad = kind === 'star' ? r * (i % 2 ? 0.46 : 1.08) : r;
    pts.push(new Phaser.Math.Vector2(Math.cos(a) * rad, Math.sin(a) * rad + (kind === 'triangle' ? r * 0.18 : r * 0.05)));
  }
  g.fillStyle(0xffffff, 1).fillPoints(pts, true);
  g.lineStyle(4, edge, 1).strokePoints(pts, true, true);
}

/** One block of the road, round its middle. */
export function buildBlock(scene: Phaser.Scene, kind: Kind): Phaser.GameObjects.Container {
  const [face, edge] = KIND_COLOURS[kind];
  const s = BLOCK;
  const g = scene.add.graphics();
  g.fillStyle(edge, 1).fillRoundedRect(-s / 2, -s / 2, s, s, 8);
  g.fillStyle(face, 1).fillRoundedRect(-s / 2 + 4, -s / 2 + 4, s - 8, s - 11, 6);
  g.fillStyle(0xffffff, 0.35).fillRect(-s / 2 + 8, -s / 2 + 7, s - 16, 5);
  const mark = scene.add.graphics();
  drawMark(mark, kind, s * 0.28);
  return scene.add.container(0, 0, [g, mark]);
}

/** A stack `n` blocks tall, round its middle. */
export function buildStack(scene: Phaser.Scene, n: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const top = (-n * CUBE_H) / 2;
  for (let i = 0; i < n; i++) {
    const y = top + i * CUBE_H;
    g.fillStyle(C.fuelDark, 1).fillRoundedRect(-CUBE_W / 2, y, CUBE_W, CUBE_H - 1, 4);
    g.fillStyle(C.fuel, 1).fillRoundedRect(-CUBE_W / 2 + 3, y + 3, CUBE_W - 6, CUBE_H - 8, 3);
    g.fillStyle(C.fuelLight, 1).fillRect(-CUBE_W / 2 + 6, y + 4, CUBE_W - 12, 4);
  }
  return scene.add.container(0, 0, [g]);
}

export const cellHeight = (cell: Cell): number => (typeof cell === 'number' ? cell * CUBE_H : BLOCK);

/** The sky, the Earth and the far hills. */
export function drawSky(scene: Phaser.Scene): void {
  starfield(scene, 80, ROAD_TOP);
  const g = scene.add.graphics();
  g.fillStyle(0x3a7bd5, 1).fillCircle(900, 120, 44);
  g.fillStyle(0x6ee7a8, 0.85).fillEllipse(885, 108, 36, 24).fillEllipse(915, 138, 26, 18);
  g.fillStyle(0xffffff, 0.5).fillEllipse(905, 98, 34, 8);
  g.fillStyle(0x1b2147, 1);
  for (const [x, y, w] of [[120, PLAIN, 420], [470, PLAIN + 10, 520], [860, PLAIN, 460]]) g.fillEllipse(x, y, w, 110);
}

/**
 * The ground of one turn. A road of blocks is a bridge over a canyon, from one rock to another,
 * so that the gap is a hole. Stacks stand on flat ground.
 */
export function drawGround(g: Phaser.GameObjects.Graphics, length: number, stacks: boolean): void {
  const top = stacks ? STACK_BASE : PLAIN;
  g.fillStyle(C.ground, 1).fillRect(0, top, W, H - top);
  g.fillStyle(0x6a719c, 1).fillRect(0, top, W, 6);
  g.fillStyle(C.groundDark, 0.7);
  for (const [x, y, r] of [[70, 590, 46], [190, 724, 30], [850, 600, 34], [960, 712, 52]]) g.fillEllipse(x, y, r * 2, r * 0.7);
  if (stacks) return;
  const left = placeX(0, length) - BLOCK / 2 - 4;
  const right = placeX(length - 1, length) + BLOCK / 2 + 4;
  g.fillStyle(C.skyDeep, 0.85).fillRect(left, ROAD_TOP + 10, right - left, PLAIN - ROAD_TOP - 10);
  for (const [x, w] of [[0, left], [right, W - right]]) {
    g.fillStyle(C.ground, 1).fillRect(x, ROAD_TOP, w, PLAIN - ROAD_TOP + 6);
    g.fillStyle(C.hullDark, 1).fillRect(x, ROAD_TOP, w, 8);
    g.fillStyle(C.groundDark, 0.8).fillEllipse(x + w * 0.4, ROAD_TOP + 70, Math.min(40, w * 0.6), 16);
  }
}

/** The shelf the tray stands on. */
export function drawShelf(g: Phaser.GameObjects.Graphics, y: number): void {
  g.fillStyle(C.panel, 1).fillRoundedRect(232, y, 560, 20, 10);
  g.lineStyle(2, C.panelEdge, 1).strokeRoundedRect(232, y, 560, 20, 10);
}

/**
 * The hole in the road: a dashed outline of what is not there, and a question mark. The outline is
 * `w` by `h`, `dy` below the question mark.
 */
export function buildGap(scene: Phaser.Scene, w: number, h: number, dy = 0): Phaser.GameObjects.Container {
  const g = scene.add.graphics({ y: dy });
  g.fillStyle(0xffffff, 0.08).fillRect(-w / 2, -h / 2, w, h);
  g.lineStyle(4, C.fuelLight, 1);
  const dash = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 13);
    for (let i = 0; i < n; i += 2) {
      g.lineBetween(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n, y0 + ((y1 - y0) * (i + 1)) / n);
    }
  };
  dash(-w / 2, -h / 2, w / 2, -h / 2);
  dash(w / 2, -h / 2, w / 2, h / 2);
  dash(w / 2, h / 2, -w / 2, h / 2);
  dash(-w / 2, h / 2, -w / 2, -h / 2);
  return scene.add.container(0, 0, [g, txt(scene, 0, 0, '?', 52, HEX.fuel)]).setData('outline', { w, h });
}

/** The rover, its wheels on y = 0, with the child's character at the wheel. */
export function buildRover(scene: Phaser.Scene, avatar: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(C.hullDark, 1).fillRect(-34, -30, 5, -36);
  g.fillStyle(C.accent, 1).fillCircle(-31, -68, 6);
  g.fillStyle(C.hull, 1).fillRoundedRect(-44, -36, 88, 22, 9);
  g.fillStyle(C.hullDark, 1).fillRect(-44, -22, 88, 8);
  g.fillStyle(C.fresh, 1).fillRoundedRect(20, -46, 22, 12, 4);
  for (const x of [-29, 0, 29]) {
    g.fillStyle(C.skyDeep, 1).fillCircle(x, -12, 12);
    g.fillStyle(C.hullDark, 1).fillCircle(x, -12, 5);
  }
  const rider = scene.add.graphics();
  drawAvatar(rider, -6, -57, 40, avatar);
  return scene.add.container(0, 0, [g, rider]);
}

/** The flag at the end of the road, its foot on y = 0. */
export function buildFlag(scene: Phaser.Scene): { c: Phaser.GameObjects.Container; cloth: Phaser.GameObjects.Graphics } {
  const pole = scene.add.graphics();
  pole.fillStyle(C.hull, 1).fillRect(-3, -96, 6, 96).fillCircle(0, -98, 5);
  const cloth = scene.add.graphics({ x: 3, y: -94 });
  cloth.fillStyle(C.good, 1).fillTriangle(0, 0, 44, 16, 0, 32);
  return { c: scene.add.container(0, 0, [pole, cloth]), cloth };
}
