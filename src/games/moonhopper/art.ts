import * as Phaser from 'phaser';
import { drawAvatar } from '../../core/avatars';
import { C, H, HEX, W, starfield, txt } from '../../core/ui';
import type { Question } from './questions';
import { TILE_BOTTOM, TILE_TOP } from './road';

/** Everything Moon Hopper draws, in code: the Moon, the road's tiles and their dust, the astronaut, the sign and the marks. */

const TILE_H = TILE_BOTTOM - TILE_TOP;
const FACE = 0xd5dae8;
/** 0, 5, 10 and on are a shade apart, as landmarks to count from. */
const FIFTH = 0xb9c2dc;
const EDGE = 0x8f98b8;
const DUST = 0xa89a86;
const DUST_DARK = 0x85796a;
const DUST_LIGHT = 0xc3b6a2;
const INK = '#141a3a';

/** The black sky, the Earth low on one side, and grey ground with hills and craters. */
export function moon(scene: Phaser.Scene): void {
  starfield(scene, 110, 430);
  const g = scene.add.graphics();
  g.fillStyle(0x3f8fd6, 1).fillCircle(904, 124, 46);
  g.fillStyle(0x57b36a, 1).fillEllipse(890, 108, 40, 24).fillEllipse(918, 142, 30, 18);
  g.fillStyle(0xffffff, 0.75).fillEllipse(910, 100, 34, 8).fillEllipse(884, 136, 28, 7);
  g.fillStyle(C.groundDark, 1).fillEllipse(170, 478, 520, 120).fillEllipse(780, 490, 640, 150);
  g.fillStyle(C.ground, 1).fillRect(0, 466, W, H - 466);
  g.fillStyle(C.groundDark, 1);
  for (const [x, y, w] of [[120, 702, 120], [430, 736, 84], [700, 692, 150], [940, 728, 90], [300, 482, 56], [820, 478, 70]]) {
    g.fillEllipse(x, y, w, w / 4);
  }
}

/** The road the tiles are set in: there on a level, not on the level path. */
export function roadBed(scene: Phaser.Scene): void {
  scene.add.graphics().fillStyle(C.slot, 1).fillRoundedRect(12, TILE_TOP - 8, W - 24, TILE_H + 22, 16);
}

export interface Tile {
  n: number;
  /** Centred on the middle of the tile, for the light that shows the right one. */
  c: Phaser.GameObjects.Container;
  w: number;
  h: number;
  /** The light under a finger. */
  mark(on: boolean): void;
  /** Lays dust over the number, or blows it off. */
  dust(on: boolean): void;
  readonly dusty: boolean;
}

export function tile(scene: Phaser.Scene, n: number, x: number, tileW: number): Tile {
  const w = tileW - 4;
  const h = TILE_H;
  const face = scene.add.graphics();
  face.fillStyle(EDGE, 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h - 6, 10);
  face.fillStyle(n % 5 === 0 ? FIFTH : FACE, 1).fillRoundedRect(-w / 2, -h / 2, w, h - 10, 10);
  const lit = scene.add.graphics().setVisible(false);
  lit.fillStyle(C.fuelLight, 1).fillRoundedRect(-w / 2, -h / 2, w, h - 10, 10);
  lit.lineStyle(4, C.accent, 1).strokeRoundedRect(-w / 2, -h / 2, w, h - 10, 10);
  lit.setName('lit');
  const size = w > 60 ? 52 : 28;
  const num = txt(scene, 0, 20, String(n), size, INK);

  // A heap over the lower part of the tile, where the number is.
  const heap = scene.add.graphics().setVisible(false);
  const half = w / 2;
  heap.fillStyle(DUST_DARK, 1).fillRoundedRect(-half + 1, 14, w - 2, h / 2 - 20, 10);
  heap.fillStyle(DUST, 1).fillCircle(-half * 0.5, 16, half * 0.5).fillCircle(half * 0.5, 18, half * 0.48);
  heap.fillCircle(0, 2, half * 0.62).fillRect(-half + 3, 16, w - 6, h / 2 - 28);
  heap.fillStyle(DUST_LIGHT, 1);
  for (const [dx, dy, r] of [[-0.35, -2, 0.16], [0.2, 20, 0.13], [-0.15, 34, 0.1], [0.5, 40, 0.12], [-0.55, 48, 0.11]]) {
    heap.fillCircle(dx * half, dy, r * half);
  }

  const c = scene.add.container(x, (TILE_TOP + TILE_BOTTOM) / 2, [face, lit, num, heap]).setName(`tile-${n}`);
  let dusty = false;
  return {
    n,
    c,
    w,
    h,
    mark: (on) => lit.setVisible(on),
    dust(on) {
      if (on === dusty) return;
      dusty = on;
      heap.setVisible(on);
      num.setVisible(!on);
    },
    get dusty() {
      return dusty;
    },
  };
}

export interface Astronaut {
  /** Its origin is between the boots. */
  c: Phaser.GameObjects.Container;
  /** Everything above the ground, for squash and stretch. */
  body: Phaser.GameObjects.Container;
  arms(up: boolean): void;
  /** Turns the head to one side (-1), the other (1) or ahead (0). */
  look(side: number): void;
}

const SUIT = 0xf4f6fb;
const SUIT_SHADE = 0xbcc4d8;

/** The child's own character looks out of the helmet. */
export function astronaut(scene: Phaser.Scene, x: number, y: number, avatar: number): Astronaut {
  const legs = scene.add.graphics();
  for (const side of [-1, 1]) {
    legs.fillStyle(SUIT_SHADE, 1).fillRoundedRect(side * 13 - 9, -34, 18, 28, 6);
    legs.fillStyle(C.accentDark, 1).fillRoundedRect(side * 14 - 12, -12, 24, 12, 5);
  }
  const pack = scene.add.graphics();
  pack.fillStyle(SUIT_SHADE, 1).fillRoundedRect(-34, -80, 68, 44, 10);
  const torso = scene.add.graphics();
  torso.fillStyle(SUIT, 1).fillRoundedRect(-24, -76, 48, 48, 14);
  torso.fillStyle(C.accent, 1).fillRect(-24, -40, 48, 7);
  torso.fillStyle(C.fresh, 1).fillCircle(-7, -54, 5);
  torso.fillStyle(C.fuel, 1).fillCircle(8, -54, 5);

  const arms = [-1, 1].map((side) => {
    const g = scene.add.graphics({ x: side * 22, y: -66 });
    g.fillStyle(SUIT, 1).fillRoundedRect(-8, -4, 16, 38, 8);
    g.fillStyle(C.accentDark, 1).fillCircle(0, 33, 8);
    g.setAngle(-side * 24);
    return g;
  });

  const helmet = scene.add.graphics();
  helmet.fillStyle(SUIT, 1).fillCircle(0, 0, 33);
  helmet.lineStyle(3, SUIT_SHADE, 1).strokeCircle(0, 0, 33);
  helmet.fillStyle(0x27325e, 1).fillCircle(0, 1, 27);
  const face = scene.add.graphics();
  drawAvatar(face, 0, 1, 36, avatar);
  const shine = scene.add.graphics();
  shine.fillStyle(0xffffff, 0.55).fillEllipse(-14, -17, 14, 8);
  const head = scene.add.container(0, -103, [helmet, face, shine]);

  const body = scene.add.container(0, 0, [pack, arms[0], arms[1], legs, torso, head]);
  const c = scene.add.container(x, y, [body]).setName('astronaut');
  return {
    c,
    body,
    arms(up) {
      arms.forEach((a, i) => a.setAngle((i === 0 ? 1 : -1) * (up ? 152 : 24)));
    },
    look(side) {
      face.x = side * 7;
      head.setAngle(side * 10);
    },
  };
}

/** From the astronaut's boots to the top of the helmet. */
export const ASTRONAUT_H = 136;

/** One hop of the sign's little picture: an arc from x1 to x2 with an arrow head where it lands. */
function arc(g: Phaser.GameObjects.Graphics, x1: number, x2: number, y: number, rise: number, head: boolean): void {
  const curve = new Phaser.Curves.QuadraticBezier(
    new Phaser.Math.Vector2(x1, y),
    new Phaser.Math.Vector2((x1 + x2) / 2, y - 2 * rise),
    new Phaser.Math.Vector2(x2, y),
  );
  curve.draw(g, 16);
  if (!head) return;
  const end = curve.getPoint(1);
  const way = curve.getTangent(1).angle();
  const at = (turn: number) => [end.x - 10 * Math.cos(way + turn), end.y - 10 * Math.sin(way + turn)] as const;
  g.fillTriangle(end.x + 3 * Math.cos(way), end.y + 3 * Math.sin(way), ...at(0.6), ...at(-0.6));
}

/**
 * The sign the astronaut holds up: what is asked, as a picture. A number to hop to; a number,
 * one hop, and an empty place; or so many hops on or back.
 */
export function sign(scene: Phaser.Scene, q: Question): Phaser.GameObjects.Container {
  const w = 156;
  const h = 104;
  const g = scene.add.graphics();
  g.fillStyle(C.hullDark, 1).fillRect(-3, h / 2, 6, 40);
  g.fillStyle(C.hull, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
  g.lineStyle(4, C.accent, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
  const parts: Phaser.GameObjects.GameObject[] = [g];
  g.lineStyle(5, 0x2b5fd0, 1).fillStyle(0x2b5fd0, 1);

  if (q.kind === 'to') {
    // A little flag, and the number it is planted at.
    g.fillStyle(C.hullDark, 1).fillRect(-52, -30, 6, 62);
    g.fillStyle(C.accent, 1).fillTriangle(-46, -30, -14, -19, -46, -8);
    parts.push(txt(scene, 26, 2, String(q.from), 68, INK));
  } else if (q.kind === 'after' || q.kind === 'before') {
    const after = q.kind === 'after';
    const named = after ? -44 : 44;
    parts.push(txt(scene, named, 14, String(q.from), 56, INK));
    // The place that is asked for, empty, and one hop from the number to it.
    g.lineStyle(5, C.accent, 1).strokeRoundedRect(-named - 22, -10, 44, 48, 8);
    g.lineStyle(5, 0x2b5fd0, 1);
    arc(g, named * 0.75, -named * 0.75, -18, 20, true);
    parts.push(txt(scene, -named, 14, '?', 38, '#c2553b'));
  } else {
    const forward = q.kind === 'on';
    // One little arc for each hop, in the direction they go.
    const step = Math.min(32, (w - 30) / q.hops);
    const from = forward ? -(step * q.hops) / 2 : (step * q.hops) / 2;
    for (let i = 0; i < q.hops; i++) {
      const a = from + (forward ? i : -i) * step;
      arc(g, a, a + (forward ? step : -step), -12, Math.min(18, step * 0.7), i === q.hops - 1);
    }
    parts.push(txt(scene, 0, 24, `${forward ? '+' : '\u2212'}${q.hops}`, 48, INK));
  }
  return scene.add.container(0, 0, parts).setName('sign').setSize(w, h);
}

/** One of the six marks along the top: a boot print on the Moon, empty until its turn is won. */
export function drawMark(g: Phaser.GameObjects.Graphics, done: boolean): void {
  g.clear();
  g.fillStyle(done ? C.hull : C.panel, 1).fillCircle(0, 0, 16);
  g.lineStyle(2, done ? C.fuelLight : C.panelEdge, 1).strokeCircle(0, 0, 16);
  g.fillStyle(done ? C.accentDark : C.panelEdge, 1);
  g.fillRoundedRect(-6, -10, 12, 13, 5);
  g.fillRoundedRect(-5, 5, 10, 6, 3);
}

/** The number a hop is counted with, over the tile it landed on. */
export function hopNumber(scene: Phaser.Scene, x: number, y: number, n: number): Phaser.GameObjects.Text {
  return txt(scene, x, y, String(n), 40, HEX.fuel).setStroke(HEX.dark, 7);
}
