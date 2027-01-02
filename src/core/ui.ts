import * as Phaser from 'phaser';
import { AVATAR_GRID, drawGrid } from './avatars';
import type { Badge } from './badges';
import { densityFor } from './density';
import { sfx } from './sfx';

export const W = 1024;
export const H = 768;

/** Canvas pixels to one design pixel: see density.ts. All layout stays in W by H. */
export const DENSITY =
  typeof window === 'undefined' ? 1 : densityFor(window.screen.width, window.screen.height, window.devicePixelRatio);

/**
 * Where a finger is, in design pixels. A pointer's x and y are canvas pixels. Not worldX and
 * worldY: those are left as they were once a finger is outside the canvas.
 */
export const fingerAt = (p: Phaser.Input.Pointer): { x: number; y: number } => ({ x: p.x / DENSITY, y: p.y / DENSITY });

export const C = {
  sky: 0x0b1026,
  skyDeep: 0x060918,
  ground: 0x4a5078,
  groundDark: 0x343a5c,
  fuel: 0xf2a93b,
  fuelDark: 0xb8741a,
  fuelLight: 0xffd27a,
  fresh: 0x4fd1a5,
  freshDark: 0x1f8f6c,
  freshLight: 0xa6f0d4,
  slot: 0x141a3a,
  slotEdge: 0x5b66a8,
  hull: 0xe9edf5,
  hullDark: 0xaeb6c9,
  accent: 0xff7a59,
  accentDark: 0xc2553b,
  panel: 0x151b3d,
  panelEdge: 0x3a4480,
  good: 0x6ee7a8,
  bad: 0xff6b6b,
  weight: 0xff8a6b,
  thrust: 0x4fd1a5,
} as const;

export const HEX = {
  ink: '#ffffff',
  dim: '#9aa3c7',
  good: '#6ee7a8',
  bad: '#ff8f8f',
  fuel: '#ffd27a',
  dark: '#06251b',
} as const;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export function txt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  s: string,
  size = 32,
  color: string = HEX.ink,
  bold = true,
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, s, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      fontStyle: bold ? 'bold' : 'normal',
      resolution: DENSITY,
    })
    .setOrigin(0.5);
}

/** A field of stars, a few of them twinkling. */
export function starfield(scene: Phaser.Scene, count = 90, maxY = H): void {
  const g = scene.add.graphics();
  const rnd = new Phaser.Math.RandomDataGenerator(['wall-e-stars']);
  for (let i = 0; i < count; i++) {
    const x = rnd.between(0, W);
    const y = rnd.between(0, maxY);
    const s = rnd.pick([2, 2, 2, 3, 4]);
    g.fillStyle(0xffffff, rnd.realInRange(0.35, 0.95));
    g.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 8; i++) {
    const star = scene.add.rectangle(rnd.between(0, W), rnd.between(0, maxY * 0.7), 4, 4, 0xffffff);
    scene.tweens.add({
      targets: star,
      alpha: 0.15,
      duration: rnd.between(900, 2200),
      yoyo: true,
      repeat: -1,
      delay: rnd.between(0, 1500),
    });
  }
}

export interface ButtonOpts {
  fill?: number;
  edge?: number;
  color?: string;
  size?: number;
  radius?: number;
}

/** A big, chunky button with a pressed state. Returns its container. */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  opts: ButtonOpts = {},
): Phaser.GameObjects.Container {
  const fill = opts.fill ?? C.fresh;
  const edge = opts.edge ?? C.freshDark;
  const r = opts.radius ?? 18;
  const g = scene.add.graphics();
  g.fillStyle(edge, 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, r);
  g.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  const t = txt(scene, 0, 0, label, opts.size ?? 30, opts.color ?? HEX.dark);
  const c = scene.add.container(x, y, [g, t]);
  c.setSize(w, h + 6);
  c.setInteractive({ useHandCursor: true });
  // Only a press that began here counts. A card can come up under a finger that is still
  // holding the lander's engine, and letting go must not press what is on it.
  let pressedBy: Phaser.Input.Pointer | null = null;
  c.on('pointerdown', (p: Phaser.Input.Pointer) => {
    pressedBy = p;
    c.setScale(0.96);
    sfx.tap();
  });
  c.on('pointerout', (p: Phaser.Input.Pointer) => {
    if (p === pressedBy) pressedBy = null;
    c.setScale(1);
  });
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    c.setScale(1);
    if (p !== pressedBy) return;
    pressedBy = null;
    onClick();
  });
  return c;
}

/** Round home button: a little house, no words. */
export function homeButton(scene: Phaser.Scene, onClick: () => void): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(C.panel, 0.9).fillCircle(0, 0, 30);
  g.lineStyle(2, C.panelEdge, 1).strokeCircle(0, 0, 30);
  g.fillStyle(0xffffff, 1);
  g.fillTriangle(-16, -2, 0, -17, 16, -2);
  g.fillRect(-11, -2, 22, 15);
  g.fillStyle(C.panel, 1).fillRect(-4, 4, 8, 9);
  const c = scene.add.container(48, 48, [g]);
  c.setSize(64, 64);
  c.setInteractive({ useHandCursor: true });
  // As with every button, only a press that began here counts: a drag may end on it.
  let pressedBy: Phaser.Input.Pointer | null = null;
  c.on('pointerdown', (p: Phaser.Input.Pointer) => (pressedBy = p));
  c.on('pointerout', (p: Phaser.Input.Pointer) => {
    if (p === pressedBy) pressedBy = null;
  });
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (p !== pressedBy) return;
    pressedBy = null;
    sfx.tap();
    onClick();
  });
  c.setDepth(50);
  return c;
}

/** Rounded panel used for cards and the HUD. */
export function panel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.94,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(C.panel, alpha).fillRoundedRect(x, y, w, h, 20);
  g.lineStyle(2, C.panelEdge, 1).strokeRoundedRect(x, y, w, h, 20);
  return g;
}

/** A five-point star, filled when earned and outlined when not. */
export function drawStar(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
  filled: boolean,
  edge: number = C.panelEdge,
): void {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * rad, y + Math.sin(a) * rad));
  }
  if (filled) g.fillStyle(C.fuelLight, 1).fillPoints(pts, true);
  else g.lineStyle(Math.max(2, r / 6), edge, 1).strokePoints(pts, true, true);
}

/** Three stars in a row, centred on x, with `count` of them filled. */
export function starRow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  count: number,
  r = 12,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  for (let i = 0; i < 3; i++) drawStar(g, x + (i - 1) * r * 2.4, y, r, i < count);
  return g;
}

/**
 * A badge as a round cloth patch; characters are rounded squares. One still to be
 * earned is only an outline of the patch and of its picture.
 */
export function badgePatch(
  scene: Phaser.Scene,
  x: number,
  y: number,
  size: number,
  badge: Badge,
  earned: boolean,
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const cell = (size * 0.68) / AVATAR_GRID;
  if (earned) {
    g.fillStyle(badge.bg, 1).fillCircle(0, 0, size * 0.48);
    g.lineStyle(size * 0.06, C.fuelLight, 1).strokeCircle(0, 0, size * 0.47);
    drawGrid(g, 0, 0, cell, badge.rows);
  } else {
    const t = Math.max(2, size / 40);
    g.lineStyle(t, C.slotEdge, 1).strokeCircle(0, 0, size * 0.48);
    g.fillStyle(C.slotEdge, 1);
    const color = (r: number, c: number) => badge.rows[r]?.[c] ?? '.';
    // A line runs wherever the colour changes, so that ten blocks look like ten and not like two bars.
    for (let r = 0; r <= AVATAR_GRID; r++) {
      for (let c = 0; c <= AVATAR_GRID; c++) {
        const cx = (c - AVATAR_GRID / 2) * cell - t / 2;
        const cy = (r - AVATAR_GRID / 2) * cell - t / 2;
        if (color(r, c) !== color(r - 1, c)) g.fillRect(cx, cy, cell + t, t);
        if (color(r, c) !== color(r, c - 1)) g.fillRect(cx, cy, t, cell + t);
      }
    }
  }
  return scene.add.container(x, y, [g]).setName(badge.id).setData('earned', earned);
}
