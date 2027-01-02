import * as Phaser from 'phaser';
import { drawAvatar } from '../../core/avatars';
import { C, H, W, starfield, txt } from '../../core/ui';
import { PAD_HALF } from './levels';
import { CLICKS, CLICK_LENGTH, TRACK_END, type Ground, type Zone } from './physics';

/** Everything Push and Roll draws, in code, and where it is on the screen. */

/** Where the start line is, and how long a post of track is. */
export const START_X = 250;
export const POST_PX = 53;
/** The ground the wheels stand on. */
export const GROUND_Y = 560;
/** One click of rail or ramp along the screen, and how much the ramp rises with it. */
export const CLICK_PX = CLICK_LENGTH * POST_PX;
const RISE_PX = 15;
export const RAMP_ANGLE = Math.atan(RISE_PX / CLICK_PX);
/** The cart is drawn 62 wide, and shown a little bigger. */
export const CART_SCALE = 1.16;
const CART_HALF = 31 * CART_SCALE;

export const screenX = (x: number): number => START_X + x * POST_PX;

/** Where the cart's wheels touch, and how it leans: on the ramp it points down the slope. */
export function cartPose(x: number, ramp: boolean): { x: number; y: number; angle: number } {
  if (!ramp || x >= 0) return { x: screenX(x), y: GROUND_Y, angle: 0 };
  const clicks = -x / CLICK_LENGTH;
  // It tips over the foot of the ramp gently, not with a snap.
  const angle = RAMP_ANGLE * Math.min(1, clicks / 2);
  return { x: screenX(x), y: GROUND_Y - clicks * RISE_PX, angle };
}

/** The unit along which a pull goes: back along the rail, or up the ramp. */
export function pullAxis(ramp: boolean): { x: number; y: number; click: number } {
  if (!ramp) return { x: -1, y: 0, click: CLICK_PX };
  const click = Math.hypot(CLICK_PX, RISE_PX);
  return { x: -CLICK_PX / click, y: -RISE_PX / click, click };
}

/** The sky over a Moon Base: stars and the Earth. Behind the path and the track. */
export function sky(scene: Phaser.Scene): void {
  starfield(scene, 90, GROUND_Y - 60);
  const g = scene.add.graphics();
  g.fillStyle(0x6cc3ff, 0.16).fillCircle(850, 190, 66);
  g.fillStyle(0x3f86d9, 1).fillCircle(850, 190, 52);
  g.fillStyle(0x4cc26b, 1).fillEllipse(832, 172, 44, 26).fillEllipse(872, 206, 30, 38).fillEllipse(826, 214, 18, 12);
  g.fillStyle(0xffffff, 0.75).fillEllipse(862, 166, 40, 9).fillEllipse(840, 196, 34, 7);
  // The rock under everything, with its craters.
  g.fillStyle(C.ground, 1).fillRect(0, GROUND_Y + 70, W, H - GROUND_Y - 70);
  for (const [x, y, w] of [
    [70, 150, 80],
    [300, 178, 44],
    [520, 136, 110],
    [790, 165, 70],
    [950, 130, 40],
  ]) {
    g.fillStyle(0x5a6192, 1).fillEllipse(x, GROUND_Y + y + 3, w + 6, w * 0.34);
    g.fillStyle(C.groundDark, 1).fillEllipse(x, GROUND_Y + y, w, w * 0.3);
  }
}

/** The Moon Base behind the track: hills, domes with lit windows, and a rocket that waits. */
export function horizon(scene: Phaser.Scene): void {
  const g = scene.add.graphics();
  g.fillStyle(0x1b2148, 1);
  for (const [x, w, h] of [
    [120, 420, 190],
    [500, 520, 130],
    [900, 440, 220],
  ]) {
    g.fillEllipse(x, GROUND_Y + 4, w, h);
  }
  for (const [x, r] of [
    [350, 74],
    [455, 46],
    [730, 60],
  ]) {
    g.fillStyle(C.panelEdge, 1).slice(x, GROUND_Y, r, Math.PI, 0, false).fillPath();
    g.lineStyle(3, C.slotEdge, 1).beginPath().arc(x, GROUND_Y, r * 0.68, Math.PI * 1.1, Math.PI * 1.5).strokePath();
    g.fillStyle(C.fuelLight, 0.9);
    for (let i = -1; i <= 1; i++) g.fillRect(x + i * r * 0.46 - 6, GROUND_Y - r * 0.4, 12, 12);
  }
  // The rocket, far off, past the end of the track.
  g.fillStyle(0x8b93b8, 1).fillRoundedRect(956, GROUND_Y - 178, 36, 150, { tl: 18, tr: 18, bl: 2, br: 2 });
  g.fillStyle(C.accentDark, 1).fillTriangle(956, GROUND_Y - 80, 936, GROUND_Y - 20, 956, GROUND_Y - 30);
  g.fillTriangle(992, GROUND_Y - 80, 1012, GROUND_Y - 20, 992, GROUND_Y - 30);
  g.fillStyle(C.slot, 1).fillCircle(974, GROUND_Y - 138, 10);
  g.fillStyle(C.fuelLight, 0.9).fillCircle(974, GROUND_Y - 138, 6);
}

const GROUNDS: Record<Ground, { top: number; body: number; edge: number }> = {
  ice: { top: 0xbfeaff, body: 0x62acd8, edge: 0xffffff },
  grass: { top: 0x4cb866, body: 0x2d7a48, edge: 0x9be36b },
  sand: { top: 0xe8c478, body: 0xb98b46, edge: 0xffe3a6 },
};

/**
 * The track: a strip of ground from edge to edge, in the grounds of its zones, each of which
 * looks like what it is, and the posts behind it. With metres, each post says how far it is.
 */
export function drawTrack(scene: Phaser.Scene, zones: Zone[], metres: boolean): Phaser.GameObjects.Container {
  const track = scene.add.container(0, 0).setDepth(2);
  const g = scene.add.graphics();
  track.add(g);
  for (let x = 1; x < TRACK_END; x++) {
    const px = screenX(x);
    g.fillStyle(C.hullDark, 1).fillRect(px - 2, GROUND_Y - 36, 4, 36);
    g.fillStyle(x % 5 === 0 ? C.fuelLight : C.hull, 1).fillCircle(px, GROUND_Y - 38, 5);
  }
  zones.forEach((zone, i) => {
    const from = i === 0 ? 0 : screenX(zone.from);
    const to = i === zones.length - 1 ? W : screenX(zones[i + 1].from);
    drawGround(g, zone.ground, from, to);
  });
  if (metres) {
    // Under the ground, so that they hide none of it.
    g.fillStyle(C.panel, 0.95).fillRoundedRect(screenX(0.5), GROUND_Y + 76, screenX(12.55) - screenX(0.5), 30, 12);
    for (let x = 1; x < TRACK_END; x++) {
      g.fillStyle(C.hull, 1).fillRect(screenX(x) - 1.5, GROUND_Y + 70, 3, 8);
      track.add(txt(scene, screenX(x), GROUND_Y + 91, `${x} m`, 18, '#ffffff'));
    }
  }
  return track;
}

function drawGround(g: Phaser.GameObjects.Graphics, ground: Ground, from: number, to: number): void {
  const { top, body, edge } = GROUNDS[ground];
  const w = to - from;
  g.fillStyle(body, 1).fillRect(from, GROUND_Y, w, 70);
  g.fillStyle(top, 1).fillRect(from, GROUND_Y, w, 24);
  g.fillStyle(edge, 1).fillRect(from, GROUND_Y, w, 4);
  const rnd = new Phaser.Math.RandomDataGenerator([ground]);
  if (ground === 'grass') {
    for (let x = from + 6; x < to - 8; x += 17) {
      const tall = rnd.between(6, 11);
      g.fillStyle(edge, 1).fillTriangle(x - 5, GROUND_Y + 2, x - 2, GROUND_Y - tall, x + 2, GROUND_Y + 2);
      g.fillStyle(top, 1).fillTriangle(x, GROUND_Y + 2, x + 5, GROUND_Y - tall + 3, x + 7, GROUND_Y + 2);
    }
    for (let x = from + 30; x < to - 10; x += 71) {
      g.fillStyle(0xffffff, 1).fillCircle(x, GROUND_Y + 14, 3.5);
      g.fillStyle(C.fuelLight, 1).fillCircle(x, GROUND_Y + 14, 1.5);
    }
  } else if (ground === 'ice') {
    // Long slanted gleams, and a few sharp glints.
    g.fillStyle(0xffffff, 0.75);
    for (let x = from + 20; x < to - 44; x += 62) {
      g.fillPoints([v(x + 16, 6), v(x + 30, 6), v(x + 14, 22), v(x, 22)], true);
      g.fillPoints([v(x + 38, 6), v(x + 43, 6), v(x + 27, 22), v(x + 22, 22)], true);
    }
    for (let x = from + 50; x < to - 20; x += 131) glint(g, x, GROUND_Y + 44, 9);
  } else {
    // Heaps that the wheels go through: sand looks soft and deep, also in a short strip.
    for (let x = from + 13; x < Math.min(to, W) - 10; x += 26) {
      g.fillStyle(top, 1).slice(x, GROUND_Y + 2, 13, Math.PI, 0, false).fillPath();
      g.fillStyle(edge, 1).fillCircle(x - 3, GROUND_Y - 6, 3);
    }
    for (let i = 0; i < w / 5; i++) {
      g.fillStyle(rnd.pick([0xb98b46, 0xffe3a6, 0x9a7034]), 1).fillRect(from + rnd.between(2, w - 5), GROUND_Y + rnd.between(6, 62), 3, 3);
    }
    g.lineStyle(3, edge, 0.8);
    for (let x = from + 8; x < to - 34; x += 46) {
      g.beginPath().arc(x + 14, GROUND_Y + 2, 16, 0.25 * Math.PI, 0.75 * Math.PI).strokePath();
    }
  }
}

const v = (x: number, down: number) => new Phaser.Math.Vector2(x, GROUND_Y + down);

export function glint(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  g.fillStyle(0xffffff, 0.95);
  g.fillTriangle(x - r, y, x, y - 2, x + r, y).fillTriangle(x - r, y, x, y + 2, x + r, y);
  g.fillTriangle(x, y - r, x - 2, y, x, y + r).fillTriangle(x, y - r, x + 2, y, x, y + r);
}

/** The metal rail the launcher pushes on, or the ramp, with a dot for each click of it. */
export function drawStartPlace(g: Phaser.GameObjects.Graphics, ramp: boolean): void {
  if (!ramp) {
    g.fillStyle(0x222a55, 1).fillRect(0, GROUND_Y, START_X, 70);
    g.fillStyle(C.hullDark, 1).fillRect(0, GROUND_Y, START_X + 4, 7);
    g.fillStyle(C.hull, 1).fillRect(0, GROUND_Y, START_X + 4, 3);
    for (let x = 14; x < START_X; x += 30) g.fillStyle(C.slotEdge, 1).fillRect(x, GROUND_Y + 48, 12, 22);
    // The air can the pusher is fixed to, with its valve.
    g.fillStyle(C.hull, 1).fillRect(3, GROUND_Y - 62, 7, 12).fillRect(0, GROUND_Y - 66, 13, 5);
    g.fillStyle(C.accentDark, 1).fillRoundedRect(0, GROUND_Y - 52, 13, 52, 5);
    g.fillStyle(C.accent, 1).fillRect(0, GROUND_Y - 44, 13, 6).fillRect(0, GROUND_Y - 14, 13, 6);
  } else {
    const topX = START_X - CLICKS * CLICK_PX;
    const topY = GROUND_Y - CLICKS * RISE_PX;
    const points = [new Phaser.Math.Vector2(START_X, GROUND_Y), new Phaser.Math.Vector2(topX, topY), new Phaser.Math.Vector2(0, topY), new Phaser.Math.Vector2(0, GROUND_Y)];
    g.fillStyle(0x222a55, 1).fillRect(0, GROUND_Y, START_X, 70);
    g.fillStyle(C.panelEdge, 1).fillPoints(points, true);
    g.lineStyle(4, C.slotEdge, 1);
    for (let x = 22; x < START_X - 20; x += 48) {
      const height = Math.min(CLICKS * RISE_PX, ((START_X - x) / CLICK_PX) * RISE_PX);
      g.lineBetween(x, GROUND_Y, x, GROUND_Y - height);
    }
    g.lineStyle(8, C.hull, 1).lineBetween(START_X, GROUND_Y + 2, topX, topY + 2);
    g.lineBetween(topX, topY + 2, 0, topY + 2);
  }
}

/** Where the dot of a click is: under the rail, or inside the ramp below where the cart would stand. */
export function clickDot(clicks: number, ramp: boolean): { x: number; y: number } {
  const x = START_X - clicks * CLICK_PX;
  if (!ramp) return { x, y: GROUND_Y + 27 };
  return { x: x - 12, y: GROUND_Y - clicks * RISE_PX + 14 };
}

/** Where the pusher's plate is, just behind the cart. It stops at the start line. */
export const plateX = (cartX: number): number => Math.min(cartX, START_X) - CART_HALF - 5;

/**
 * The air pusher: a bellows from its air can to the plate behind the cart. Pulling back squeezes
 * it, and it bulges; letting go, it puffs out again. It pushes as hard at the end as at the start.
 */
export function drawPusher(g: Phaser.GameObjects.Graphics, cartX: number): void {
  const plate = plateX(cartX);
  const y = GROUND_Y - 26;
  const from = 13;
  const folds = 6;
  const length = Math.max(0, plate - from);
  const fold = length / folds;
  const squeeze = 1 - length / (plateX(START_X) - from);
  const inner = 13 + 6 * squeeze;
  const outer = 20 + 10 * squeeze;
  const at = (x: number, down: number) => new Phaser.Math.Vector2(x, y + down);
  g.clear();
  for (let i = 0; i < folds; i++) {
    const x = from + fold * i;
    const points = [at(x, -inner), at(x + fold / 2, -outer), at(x + fold, -inner), at(x + fold, inner), at(x + fold / 2, outer), at(x, inner)];
    g.fillStyle(i % 2 ? 0x3f86d9 : 0x6cc3ff, 1).fillPoints(points, true);
    // Edge by edge: joined lines would stick out in spikes from a fold squeezed thin.
    g.lineStyle(2, 0x1d4f8f, 1);
    points.forEach((p, n) => g.lineBetween(p.x, p.y, points[(n + 1) % points.length].x, points[(n + 1) % points.length].y));
  }
  g.fillStyle(C.hull, 1).fillRoundedRect(plate - 3, y - 22, 8, 44, 3);
}

/** The mark under the middle of the cart, which is what counts: a small triangle on the ground. */
export function drawMark(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
  g.fillStyle(C.hull, 1).fillTriangle(-9, 20, 9, 20, 0, 5);
  g.lineStyle(2, C.skyDeep, 1).strokeTriangle(-9, 20, 9, 20, 0, 5);
  return g;
}

export interface CartArt {
  /** Its origin is where the wheels touch the ground. */
  c: Phaser.GameObjects.Container;
  /** Body, load and rider: what bounces on the wheels. */
  body: Phaser.GameObjects.Container;
  wheels: Phaser.GameObjects.Container[];
  rider: Phaser.GameObjects.Container | null;
  crates: Phaser.GameObjects.Graphics[];
}

/** The cart, with the child's own character in it, and crates when it is loaded. */
export function buildCart(scene: Phaser.Scene, avatar: number, loaded: boolean, withRider = true): CartArt {
  const back = scene.add.graphics();
  back.fillStyle(C.accentDark, 1).fillRoundedRect(-CART_HALF + 3, -46, 2 * CART_HALF - 6, 14, 5);
  const front = scene.add.graphics();
  front.fillStyle(C.accent, 1).fillRoundedRect(-CART_HALF, -40, 2 * CART_HALF, 24, { tl: 4, tr: 12, bl: 9, br: 9 });
  front.fillStyle(0xffffff, 0.35).fillRect(-CART_HALF + 5, -36, 2 * CART_HALF - 14, 4);
  front.fillStyle(C.accentDark, 1).fillRect(-CART_HALF + 2, -23, 2 * CART_HALF - 4, 4);
  front.fillStyle(C.fuelLight, 1).fillCircle(CART_HALF - 6, -28, 4);
  const body = scene.add.container(0, 0, [back]);

  let rider: Phaser.GameObjects.Container | null = null;
  if (withRider) {
    const g = scene.add.graphics();
    g.fillStyle(C.hull, 1).fillRoundedRect(-19, -38, 38, 38, 12);
    drawAvatar(g, 0, -19, 32, avatar);
    rider = scene.add.container(loaded ? 11 : 0, -34, [g]);
    body.add(rider);
  }
  const crates: Phaser.GameObjects.Graphics[] = [];
  if (loaded) {
    for (const [x, y] of [
      [-18, -53],
      [-18, -79],
    ]) {
      const crate = scene.add.graphics({ x, y });
      crate.fillStyle(0xb9834a, 1).fillRect(-13, -13, 26, 26);
      crate.lineStyle(3, 0x7a5230, 1).strokeRect(-11.5, -11.5, 23, 23).lineBetween(-10, -10, 10, 10);
      crates.push(crate);
      body.add(crate);
    }
  }
  body.add(front);

  const wheels = [-19, 19].map((x) => {
    const g = scene.add.graphics();
    g.fillStyle(C.skyDeep, 1).fillCircle(0, 0, 12);
    g.lineStyle(2, C.slotEdge, 1).strokeCircle(0, 0, 11);
    g.fillStyle(C.hull, 1).fillCircle(0, 0, 5);
    // Spokes, so that the turning shows.
    g.fillStyle(C.hullDark, 1).fillRect(-1.5, -9, 3, 18).fillRect(-9, -1.5, 18, 3);
    return scene.add.container(x, -12, [g]);
  });
  const c = scene.add.container(START_X, GROUND_Y, [body, ...wheels]).setScale(CART_SCALE);
  if (loaded) press(body, wheels);
  return { c, body, wheels, rider, crates };
}

/** A load pushes the body down onto its wheels, and flattens the tyres a little. */
function press(body: Phaser.GameObjects.Container, wheels: Phaser.GameObjects.Container[]): void {
  body.y = 4;
  wheels.forEach((w) => w.setScale(1.08, 0.88).setY(-10.5));
}

export interface PadArt {
  c: Phaser.GameObjects.Container;
  /** Lights the pad up when the cart stands on it. */
  light: () => void;
}

/** A landing place on the Moon Base, with a flag and a bobbing arrow that say: here. */
export function buildPad(scene: Phaser.Scene, distance: number): PadArt {
  const half = PAD_HALF * POST_PX + 2;
  const glow = scene.add.graphics().setAlpha(0);
  for (const [grow, alpha] of [[26, 0.18], [16, 0.28], [8, 0.4]]) {
    glow.fillStyle(C.fuelLight, alpha).fillRoundedRect(-half - grow, -10 - grow, 2 * (half + grow), 22 + 2 * grow, 14);
  }
  const g = scene.add.graphics();
  g.fillStyle(C.slot, 1).fillRoundedRect(-half - 3, -5, 2 * half + 6, 20, 7);
  g.fillStyle(C.hull, 1).fillRoundedRect(-half, -4, 2 * half, 14, 5);
  g.fillStyle(C.fuel, 1);
  for (let x = -half + 5; x < half - 8; x += 14) g.fillRect(x, 2, 7, 7);
  // The flag stands behind the middle, so that the cart covers only its foot.
  g.fillStyle(C.hull, 1).fillRect(-2, -108, 4, 104);
  const flag = scene.add.graphics({ x: 2, y: -106 });
  flag.fillStyle(C.good, 1).fillTriangle(0, 0, 34, 12, 0, 24);
  const arrow = scene.add.graphics({ x: 0, y: -148 });
  arrow.fillStyle(C.fuelLight, 1).fillRect(-7, -22, 14, 18).fillTriangle(-17, -5, 17, -5, 0, 14);
  const beacons = scene.add.graphics();
  const lamps = (color: number) => {
    beacons.clear();
    for (const x of [-half + 2, half - 2]) beacons.fillStyle(color, 1).fillCircle(x, -6, 5);
  };
  lamps(C.accent);
  scene.tweens.add({ targets: arrow, y: -136, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  scene.tweens.add({ targets: flag, scaleX: 0.85, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const c = scene.add.container(screenX(distance), GROUND_Y, [glow, g, flag, arrow, beacons]);
  return {
    c,
    light: () => {
      lamps(C.good);
      arrow.setVisible(false);
      scene.tweens.add({ targets: glow, alpha: 1, duration: 260, yoyo: true, hold: 700 });
    },
  };
}

/** The soft bale at the end of the track. */
export function buildBale(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(0xd9a441, 1).fillRoundedRect(0, -50, 46, 50, 16);
  g.fillStyle(0xf2c96b, 1).fillRoundedRect(3, -47, 38, 18, 9);
  g.lineStyle(2, 0xa9761f, 1);
  for (const [x, y] of [[8, -38], [24, -20], [10, -12], [30, -40], [34, -8]]) g.lineBetween(x, y, x + 9, y - 3);
  g.fillStyle(C.accentDark, 1).fillRect(10, -50, 6, 50).fillRect(30, -50, 6, 50);
  return scene.add.container(screenX(TRACK_END) + CART_HALF + 1, GROUND_Y, [g]);
}
