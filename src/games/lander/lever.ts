import type * as Phaser from 'phaser';
import { C } from '../../core/ui';

/** The engine's lever: a big upright handle that a finger moves, and that stays where it is left. */
export interface LeverPlace {
  x: number;
  /** Where the middle of the handle is with the engine full on, and off. */
  top: number;
  bottom: number;
}

export const LEVER: LeverPlace = { x: 104, top: 250, bottom: 610 };
const HANDLE = { w: 112, h: 62 };
/** A finger finds the lever this far around it. */
const REACH = { x: 90, y: 60 };

export const onLever = (x: number, y: number): boolean =>
  Math.abs(x - LEVER.x) <= REACH.x && y >= LEVER.top - REACH.y && y <= LEVER.bottom + REACH.y;

/** The level, 0 to 1, of a finger at this height. */
export const leverAt = (y: number): number => Math.max(0, Math.min(1, (LEVER.bottom - y) / (LEVER.bottom - LEVER.top)));

/**
 * Draws the lever at `level`. `scale` is its size beside the one in play, for a picture of it.
 * `hint` is how far the two little arrows that say "move me" have bobbed, or null to leave them out.
 * With `downOnly` only the lower arrow shows: push less.
 */
export function drawLever(
  g: Phaser.GameObjects.Graphics,
  at: LeverPlace,
  level: number,
  hint: number | null,
  scale = 1,
  downOnly = false,
): void {
  const { x, top, bottom } = at;
  const y = bottom - level * (bottom - top);
  const w = HANDLE.w * scale;
  const h = HANDLE.h * scale;
  const slot = 22 * scale;
  g.fillStyle(C.slot, 1).fillRoundedRect(x - slot / 2, top - h / 2, slot, bottom - top + h, slot / 2);
  g.lineStyle(2, C.slotEdge, 1).strokeRoundedRect(x - slot / 2, top - h / 2, slot, bottom - top + h, slot / 2);
  g.fillStyle(C.thrust, 1).fillRect(x - slot / 4, y, slot / 2, bottom - y);
  g.fillStyle(C.freshDark, 1).fillRoundedRect(x - w / 2, y - h / 2 + 6 * scale, w, h, 16 * scale);
  g.fillStyle(C.fresh, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 16 * scale);
  g.fillStyle(C.freshDark, 1);
  for (const dy of [-12, 0, 12]) g.fillRoundedRect(x - w * 0.28, y + (dy - 2.5) * scale, w * 0.56, 5 * scale, 2);
  if (hint === null) return;
  const above = y - h / 2 - 16 * scale - hint;
  const below = y + h / 2 + 22 * scale + hint;
  g.fillStyle(0xffffff, 0.9);
  if (level < 0.95 && !downOnly) g.fillTriangle(x - 20 * scale, above, x + 20 * scale, above, x, above - 20 * scale);
  if (level > 0.05) g.fillTriangle(x - 20 * scale, below, x + 20 * scale, below, x, below + 20 * scale);
}
