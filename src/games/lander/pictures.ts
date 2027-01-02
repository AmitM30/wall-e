import type * as Phaser from 'phaser';
import { pathLayout } from '../../core/pathLayout';
import { C, W } from '../../core/ui';
import { MISSIONS } from './missions';
import type { Stage } from './stages';

/**
 * The Lander's own drawings that are not the flight: the five stages on the mission path.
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

/** An arrow from (x, y), `length` pixels up (or down, when negative). */
export function arrow(g: Phaser.GameObjects.Graphics, x: number, y: number, length: number, color: number, width = 6): void {
  const dir = length < 0 ? 1 : -1;
  const head = Math.min(16, Math.abs(length));
  const end = y - length;
  g.lineStyle(width, color, 1).lineBetween(x, y, x, end - dir * head);
  g.fillStyle(color, 1).fillTriangle(x - width * 2, end - dir * head, x + width * 2, end - dir * head, x, end);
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
