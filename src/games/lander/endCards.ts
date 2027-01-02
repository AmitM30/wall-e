import * as Phaser from 'phaser';
import type { Badge } from '../../core/badges';
import { C, H, HEX, W, badgePatch, button, panel, starRow, txt } from '../../core/ui';
import { closerWords, type Flight, type endWords } from './words';

/**
 * The two cards after a flight: the end card, which a child reads in five seconds,
 * and "Look closer" behind it, with the graph and whatever sums the mission has taught.
 * Each is one container, and the scene decides what its buttons do.
 */

/** A moment of the flight, for the graph. */
export interface Sample {
  t: number;
  v: number;
  burning: boolean;
}

const QUIET = { fill: C.panelEdge, edge: C.sky, color: HEX.ink, size: 24 };

export interface EndCard {
  words: ReturnType<typeof endWords>;
  flight: Flight;
  /** New ones only. */
  badges: Badge[];
  /** Whether the card has just come up, and not back from "Look closer": the badges pop in once. */
  fresh: boolean;
  onRetry: () => void;
  /** Null when there is no next mission to go to. */
  onNext: (() => void) | null;
  onMissions: () => void;
  onCloser: () => void;
}

export function endCard(scene: Phaser.Scene, o: EndCard): Phaser.GameObjects.Container {
  const { outcome, stars } = o.flight;
  const h = o.badges.length > 0 ? 576 : 484;
  const top = (H - h) / 2;
  const bottom = top + h;
  const color = { landed: HEX.good, overfuel: HEX.fuel, crash: HEX.bad }[outcome];
  const card = scene.add.container(0, 0, [
    panel(scene, 132, top, 760, h, 1),
    txt(scene, W / 2, top + 62, o.words.title, 46, color),
    starRow(scene, W / 2, top + 140, stars, 30),
    txt(scene, W / 2, top + 216, o.words.speed, 32),
    o.words.isNews
      ? txt(scene, W / 2, top + 264, o.words.next, 22, HEX.good).setAlign('center')
      : txt(scene, W / 2, top + 264, o.words.next, 24, HEX.ink, false),
  ]);

  o.badges.forEach((badge, i) => {
    const name = txt(scene, 42, 0, badge.name, 20).setOrigin(0, 0.5);
    // The patch and its name together are centred on their place in the row.
    const x = W / 2 + (i - (o.badges.length - 1) / 2) * 244 - (name.width + 10) / 2;
    const patch = badgePatch(scene, x, top + 344, 64, badge, true);
    patch.add(name);
    card.add(patch);
    if (!o.fresh) return;
    patch.setScale(0);
    scene.tweens.add({ targets: patch, scale: 1, duration: 450, delay: 300 + i * 260, ease: 'Back.easeOut' });
  });

  card.add(
    button(scene, W / 2, bottom - 154, 160, 46, 'Look closer', o.onCloser, { ...QUIET, size: 19, radius: 14 }),
  );
  const y = bottom - 62;
  if (o.onNext) {
    card.add([
      button(scene, 300, y, 190, 68, 'Retry', o.onRetry, QUIET),
      button(scene, 512, y, 210, 68, 'Next mission', o.onNext, { size: 24 }),
      button(scene, 724, y, 190, 68, 'Missions', o.onMissions, QUIET),
    ]);
  } else {
    card.add([
      button(scene, 400, y, 190, 68, 'Retry', o.onRetry, { size: 24 }),
      button(scene, 624, y, 190, 68, 'Missions', o.onMissions, QUIET),
    ]);
  }
  return card;
}

export function closerCard(
  scene: Phaser.Scene,
  flight: Flight,
  samples: Sample[],
  onBack: () => void,
): Phaser.GameObjects.Container {
  const safe = flight.mission.safeSpeed;
  const topSpeed = Math.ceil(Math.max(...samples.map((p) => Math.abs(p.v)), safe * 2));
  const seconds = Math.max(samples[samples.length - 1].t, 0.1);
  const words = closerWords(flight, topSpeed, seconds);

  const card = scene.add.container(0, 0);
  const line = (x: number, y: number, s: string, size: number, color: string = HEX.ink, bold = false) => {
    const t = txt(scene, x, y, s, size, color, bold).setOrigin(0, 0.5);
    card.add(t);
    return t;
  };
  const x = 152;
  const h = words.paper ? 656 : 460;
  const top = (H - h) / 2;
  card.add([panel(scene, 112, top, 800, h, 1), txt(scene, W / 2, top + 40, words.title, 34)]);
  card.add(speedGraph(scene, top + 102, samples, safe, topSpeed, seconds, words.graph));

  line(x, top + 360, words.fuel, 24);
  words.sums.forEach((sum, i) => line(x, top + 398 + i * 32, sum, 20));

  // Paper bridge: one question to do off-screen.
  const { paper } = words;
  if (paper) {
    const y = top + (words.sums.length > 0 ? 472 : 428);
    line(x, y, 'Try it on paper', 20, HEX.fuel, true);
    line(x, y + 18, paper.q, 20).setOrigin(0, 0).setWordWrapWidth(720);
    // The answer takes the button's place.
    const answer = line(x, y + 96, paper.a, 20, HEX.good, true).setVisible(false);
    const reveal = button(scene, x + 80, y + 96, 160, 44, 'Show answer', () => {
      answer.setVisible(true);
      reveal.setVisible(false);
    }, { ...QUIET, size: 18, radius: 12 });
    card.add(reveal);
  }

  card.add(button(scene, 800, top + h - 50, 160, 60, 'Back', onBack, { size: 24 }));
  return card;
}

/** Speed against time, with engine-on stretches shaded. */
function speedGraph(
  scene: Phaser.Scene,
  y: number,
  samples: Sample[],
  safe: number,
  topSpeed: number,
  seconds: number,
  words: ReturnType<typeof closerWords>['graph'],
): Phaser.GameObjects.GameObject[] {
  const x = 220;
  const w = 600;
  const h = 196;
  const X = (t: number) => x + (t / seconds) * w;
  const Y = (v: number) => y + h - (Math.abs(v) / topSpeed) * h;

  const g = scene.add.graphics();
  g.fillStyle(C.slot, 1).fillRect(x, y, w, h);
  g.fillStyle(C.fuel, 0.35);
  let from: number | null = null;
  samples.forEach((p, i) => {
    if (p.burning && from === null) from = p.t;
    const last = i === samples.length - 1;
    if (from !== null && (!p.burning || last)) {
      g.fillRect(X(from), y, X(p.t) - X(from), h);
      from = null;
    }
  });
  // Safe-speed line, dashed.
  g.lineStyle(3, C.good, 0.9);
  for (let dx = 0; dx < w; dx += 15) g.lineBetween(x + dx, Y(safe), x + dx + 8, Y(safe));
  g.lineStyle(4, 0xffffff, 1);
  g.beginPath();
  samples.forEach((p, i) => (i === 0 ? g.moveTo(X(p.t), Y(p.v)) : g.lineTo(X(p.t), Y(p.v))));
  g.strokePath();
  g.lineStyle(2, C.hullDark, 1).strokeRect(x, y, w, h);
  // What the shading means.
  g.fillStyle(C.slot, 1).fillRect(x + w - 108, y - 31, 22, 18);
  g.fillStyle(C.fuel, 0.35).fillRect(x + w - 108, y - 31, 22, 18);

  const label = (lx: number, ly: number, s: string, size: number, originX: number, color: string = HEX.dim) =>
    txt(scene, lx, ly, s, size, color, false).setOrigin(originX, 0.5);
  return [
    g,
    label(x, y - 22, words.title, 20, 0, HEX.ink),
    label(x + w, y - 22, words.engine, 18, 1),
    label(x + w + 10, Y(safe), words.safe, 18, 0, HEX.good),
    label(x - 10, y + 10, words.top, 18, 1),
    label(x - 10, y + h - 10, words.bottom, 18, 1),
    label(x, y + h + 18, words.start, 18, 0),
    label(x + w, y + h + 18, words.end, 18, 1),
  ];
}
