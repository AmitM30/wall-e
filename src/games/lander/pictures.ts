import type * as Phaser from 'phaser';
import { pathLayout } from '../../core/pathLayout';
import { C, HEX, W, txt } from '../../core/ui';
import { drawLever } from './lever';
import { MISSIONS } from './missions';
import type { Stage } from './stages';
import { worldOf } from './worlds';

/**
 * The Lander's own drawings that are not the flight: the five stages on the mission path,
 * and the picture that moves on a brief card.
 */

/** Where on the path a new stage begins. */
export const stageBreaks: number[] = MISSIONS.flatMap((m, i) => (i > 0 && m.stage !== MISSIONS[i - 1].stage ? [i] : []));

const BOARD = { bottom: 600, edge: 7 };
const ART_Y = 566;

/**
 * Behind each stage's stops, a board of its own, and under them a small picture of what the
 * stage is about: the engine, worlds that pull, two forces, a measure, a sum. No words.
 */
export function stageArt(scene: Phaser.Scene, path: Phaser.GameObjects.Container): void {
  const g = scene.add.graphics();
  const starts = [0, ...stageBreaks];
  const { stops, r } = pathLayout(MISSIONS.length, W, stageBreaks);
  // Round the highest stop, also while it breathes.
  const top = Math.min(...stops.map((s) => s.y)) - r * 1.1 - BOARD.edge;
  starts.forEach((from, i) => {
    const to = (starts[i + 1] ?? MISSIONS.length) - 1;
    const left = stops[from].x - r - BOARD.edge;
    const right = stops[to].x + r + BOARD.edge;
    g.fillStyle(C.panel, 0.75).fillRoundedRect(left, top, right - left, BOARD.bottom - top, 22);
    g.lineStyle(2, C.panelEdge, 1).strokeRoundedRect(left, top, right - left, BOARD.bottom - top, 22);
    ART[MISSIONS[from].stage](g, (left + right) / 2, ART_Y);
  });
  path.addAt(g, 0);
}

/** An arrow from (x, y), `length` pixels up (or down, when negative). Its tip is at the length. */
export function arrow(g: Phaser.GameObjects.Graphics, x: number, y: number, length: number, color: number, width = 6): void {
  const size = Math.abs(length);
  if (size < 1) return;
  const head = Math.min(16, size * 0.6);
  const end = y - length;
  const neck = end + Math.sign(length) * head;
  g.lineStyle(width, color, 1).lineBetween(x, y, x, neck);
  g.fillStyle(color, 1).fillTriangle(x - width * 2, neck, x + width * 2, neck, x, end);
}

/**
 * The one scale of the force arrows, in every mission that draws them, so that a longer arrow is
 * always a stronger force. Short enough that the Moon's two arrows can still be compared.
 */
export const NEWTONS_PER_PX = 40;

/** The two force arrows stand side by side on one line: the pull down from it, the push up. */
export const PAIR = { pull: 62, push: 100, from: 46, to: 116 };

/**
 * The pull and the push beside a lander at (x, y), `pull` and `push` pixels long. While the two
 * are the same length, a soft light is behind them, `glow` strong. `beat`, from 0 to 1, makes
 * the pull swell: it is winning too little, and the push should be less.
 */
export function forcePair(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  pull: number,
  push: number,
  glow: number,
  beat: number | null = null,
): void {
  const length = pull;
  if (beat !== null) {
    g.fillStyle(C.weight, 0.15 + 0.3 * beat).fillRoundedRect(x + PAIR.pull - 20, y, 40, pull + 10 + 6 * beat, 18);
  }
  if (glow > 0) {
    for (const [grow, strength] of [[16, 0.4], [8, 0.7], [0, 1]]) {
      g.fillStyle(C.fuelLight, glow * strength * 0.5).fillRoundedRect(
        x + PAIR.from - grow,
        y - length - 8 - grow,
        PAIR.to - PAIR.from + 2 * grow,
        2 * length + 16 + 2 * grow,
        24 + grow,
      );
    }
  }
  arrow(g, x + PAIR.pull, y, -pull, C.weight, 8 + 3 * (beat ?? 0));
  arrow(g, x + PAIR.push, y, push, C.thrust, 8);
  g.lineStyle(3, C.hull, 0.9).lineBetween(x + PAIR.from, y, x + PAIR.to, y);
}

/** One turn of the card's picture of the lever. */
const LIFT_MS = 4200;

/**
 * The picture for the lever missions: the lever goes up, the push grows beside the pull, and
 * stops where the two are the same, which lights them. With `tooFast` it first goes further.
 * `match` is where on the lever that is, and `pull` the pull in newtons.
 */
export function matchPicture(
  scene: Phaser.Scene,
  top: number,
  match: number,
  pull: number,
  tooFast: boolean,
): { art: Phaser.GameObjects.Container; move: (ms: number) => void } {
  const g = scene.add.graphics();
  const art = scene.add.container(0, 0, [g]);
  const lever = { x: W / 2 - 120, top: top + 34, bottom: top + 206 };
  const draw = (level: number, glow: number) => {
    g.clear();
    drawLever(g, lever, level, null, 0.7);
    const length = pull / NEWTONS_PER_PX;
    forcePair(g, W / 2, top + 120, length, (length * level) / match, glow);
  };
  // Points of one turn: [when, level].
  const more = Math.min(1, match * 1.5);
  const points = tooFast
    ? [[0, 0], [500, 0], [1300, more], [2100, more], [2600, match], [LIFT_MS, match]]
    : [[0, 0], [600, 0], [2000, match], [LIFT_MS, match]];
  const matched = points[points.length - 2][0];
  const move = (ms: number) => {
    const t = ms % LIFT_MS;
    const next = points.findIndex(([when]) => when > t);
    const [from, a] = points[next - 1];
    const [to, b] = points[next];
    draw(a + ((b - a) * (t - from)) / (to - from), t >= matched ? 0.4 + 0.1 * Math.sin(t / 150) : 0);
  };
  return { art, move };
}

/** The height the ball falls in the picture, in metres and in pixels. */
const DROP = { m: 5, px: 190 };
/** All three balls are let go together, this often. Long enough for the Moon's to land and rest. */
const AGAIN_MS = 3400;
const PULL_PX = 11;
const COLUMN = 220;

/**
 * Moon, Mars and Earth side by side, and the same ball dropped on each at the same moment,
 * falling at its true speed, again and again. Beside each, its pull as an arrow of true
 * relative length. `names` are the worlds' names, and `here` is this mission's world.
 */
export function dropPicture(
  scene: Phaser.Scene,
  top: number,
  names: string[],
  here: string,
): { art: Phaser.GameObjects.Container; move: (ms: number) => void } {
  const art = scene.add.container(0, 0);
  const g = scene.add.graphics();
  art.add(g);
  const floor = top + 20 + DROP.px;
  const balls = names.map((name, i) => {
    const world = worldOf(name);
    const x = W / 2 + (i - (names.length - 1) / 2) * COLUMN;
    const mine = name === here;
    g.fillStyle(world.sky ?? C.skyDeep, 1).fillRoundedRect(x - 96, top, 192, floor - top + 34, 14);
    g.fillStyle(world.ground, 1).fillRoundedRect(x - 96, floor + 14, 192, 20, { tl: 0, tr: 0, bl: 14, br: 14 });
    g.lineStyle(mine ? 5 : 2, mine ? C.fuelLight : C.panelEdge, 1).strokeRoundedRect(x - 96, top, 192, floor - top + 34, 14);
    arrow(g, x + 44, top + 40, -world.g * PULL_PX, C.weight, 7);
    art.add(txt(scene, x, floor + 58, name, mine ? 28 : 22, mine ? HEX.fuel : HEX.dim, mine));
    const ball = scene.add.circle(x - 30, top + 20, 14, C.hull).setName(`ball-${name}`);
    art.add(ball);
    return { ball, seconds: Math.sqrt((2 * DROP.m) / world.g) };
  });
  const move = (ms: number) => {
    const t = (ms % AGAIN_MS) / 1000;
    for (const { ball, seconds } of balls) ball.y = top + 20 + DROP.px * Math.min(1, t / seconds) ** 2;
  };
  return { art, move };
}

const ART: Record<Stage, (g: Phaser.GameObjects.Graphics, x: number, y: number) => void> = {
  1: (g, x, y) => {
    g.fillStyle(C.hull, 1).fillRoundedRect(x - 16, y - 24, 32, 22, 6);
    g.fillStyle(C.fuel, 1).fillTriangle(x - 7, y, x + 7, y, x, y + 22);
  },
  2: (g, x, y) => {
    [
      [-26, 7, 0xaeb6c9],
      [-4, 11, 0xc2553b],
      [26, 15, 0x4f9dd1],
    ].forEach(([dx, r, color]) => g.fillStyle(color, 1).fillCircle(x + dx, y, r));
  },
  3: (g, x, y) => {
    arrow(g, x - 10, y + 22, 44, C.thrust);
    arrow(g, x + 14, y - 22, -44, C.weight);
  },
  4: (g, x, y) => {
    g.lineStyle(3, C.hull, 1).strokeRect(x - 30, y - 10, 60, 22);
    for (let i = 1; i < 6; i++) g.lineBetween(x - 30 + i * 10, y - 10, x - 30 + i * 10, y - (i % 2 === 0 ? 0 : 4));
  },
  5: (g, x, y) => {
    // A minus and an equals sign: what is left over.
    g.fillStyle(C.fuelLight, 1).fillRect(x - 26, y - 2, 20, 5);
    g.fillRect(x + 6, y - 9, 20, 5);
    g.fillRect(x + 6, y + 5, 20, 5);
  },
};
