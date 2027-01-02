import { sfx } from '../../core/sfx';
import { C, HEX, txt } from '../../core/ui';
import { say } from '../../core/voice';
import { BLOCK as S } from '../../scenes/BootScene';
import type { RoundItem } from './items';
import { countGoneLines, heavyLines, takeLines } from './lines';
import type { Play, Stage } from './play';
import { BODY_BOTTOM, GAP, GROUND_Y, ROCKET_X, blocksLong } from './rocket';

/**
 * A take-away round: the tank is full and the rocket too heavy to lift off. A sign says how
 * many blocks may stay, and the crate of the right size takes the others out.
 */

const MINUS = '\u2212';
/** How far a crate reaches round its places. */
const RIM = 8;
const WOOD = 0x9a6b3f;
const WOOD_LIGHT = 0xd9a86c;
/** Where a crate stands while it is loaded: clear of the fin, on the ground. */
const LOAD_X = ROCKET_X + 196;
const LOAD_BOTTOM = GROUND_Y - RIM - 2;
/** From one block leaving the tank to the next. */
const HOP_EVERY = 190;
const HOP_MS = 320;

export function takePlay({ scene, rocket, keep }: Stage, item: RoundItem): Play {
  const full = item.target;
  const stay = full - item.need;
  const localY = (n: number, k: number) => blocksLong(n) / 2 - S / 2 - k * (S + GAP);

  // The sign stands on the tip of the nose, like the load plate of a lift: a block, and how many.
  // The nose stays bare under it, or the rocket would not look like one.
  const plate = scene.add.graphics();
  plate.fillStyle(C.hullDark, 1).fillRect(-4, 40, 8, 18);
  plate.fillStyle(0xffffff, 1).fillRoundedRect(-66, -44, 132, 88, 16);
  plate.lineStyle(9, C.accent, 1).strokeRoundedRect(-66, -44, 132, 88, 16);
  const sign = scene.add.container(0, rocket.top - 144, [
    plate,
    scene.add.image(-28, 0, 'block-fuel').setScale(0.75),
    txt(scene, 28, 0, String(stay), 64, HEX.dark),
  ]);
  sign.setName('sign');
  rocket.body.add(sign);

  /** It strains to lift off, and drops back: too heavy. */
  const strain = (then?: () => void) => {
    const smoke = scene.add.particles(ROCKET_X, BODY_BOTTOM + 24, 'spark', {
      speedY: { min: 40, max: 120 },
      speedX: { min: -150, max: 150 },
      lifespan: 400,
      scale: { start: 2, end: 0 },
      tint: [0xffd27a, 0xff7a59, 0xaeb6c9],
      quantity: 3,
      frequency: 25,
    });
    smoke.setDepth(9);
    keep(smoke);
    scene.tweens.add({
      targets: rocket.body,
      y: -22,
      duration: 380,
      ease: 'Sine.easeOut',
      onComplete: () => {
        smoke.stop();
        scene.tweens.add({
          targets: rocket.body,
          y: 0,
          duration: 300,
          ease: 'Bounce.easeOut',
          onComplete: () => {
            sfx.boing();
            scene.cameras.main.shake(160, 0.006);
            then?.();
          },
        });
      },
    });
  };

  return {
    stackArt(n) {
      const width = S + 2 * RIM;
      const height = blocksLong(n) + 2 * RIM;
      const g = scene.add.graphics();
      g.fillStyle(WOOD, 1).fillRoundedRect(-width / 2, -height / 2, width, height, 8);
      g.lineStyle(3, WOOD_LIGHT, 1).strokeRoundedRect(-width / 2, -height / 2, width, height, 8);
      // One empty place for each block it takes.
      for (let k = 0; k < n; k++) {
        const y = localY(n, k) - S / 2;
        g.fillStyle(C.slot, 1).fillRect(-S / 2, y, S, S);
        g.lineStyle(2, WOOD_LIGHT, 1).strokeRect(-S / 2 + 1, y + 1, S - 2, S - 2);
      }
      return { parts: [g], width, height };
    },

    arrive(first, ready) {
      say(...heavyLines(item, first));
      scene.tweens.add({ targets: sign, scale: 1.25, duration: 260, delay: 700, yoyo: true, ease: 'Sine.easeInOut' });
      strain(ready);
    },

    // From the top of the tank down.
    count: {
      places: Array.from({ length: item.need }, (_, i) => full - 1 - i),
      color: HEX.ink,
      lines: countGoneLines(item.need),
    },

    drop(stack) {
      const n = stack.n;
      const loadY = LOAD_BOTTOM - blocksLong(n) / 2;
      scene.tweens.add({ targets: stack.c, x: LOAD_X, y: loadY, duration: 200, ease: 'Cubic.easeOut' });
      // One by one from the top of the tank into the crate, each in an arc.
      const hoppers = Array.from({ length: n }, (_, k) => {
        const slot = rocket.slots[full - 1 - k];
        const from = { x: ROCKET_X + slot.x, y: slot.y };
        const to = { x: LOAD_X, y: loadY + localY(n, k) };
        const block = scene.add.image(from.x, from.y, 'block-fuel').setDepth(45).setVisible(false);
        keep(block);
        const hop = (a: typeof from, b: typeof from, delay: number, landed: () => void) =>
          scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: HOP_MS,
            delay,
            onStart: () => {
              block.setVisible(true);
              rocket.blocks[full - 1 - k].setTexture('slot');
            },
            onUpdate: (t) => {
              const p = t.getValue() ?? 0;
              block.setPosition(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p - 90 * Math.sin(Math.PI * p));
            },
            onComplete: landed,
          });
        hop(from, to, 200 + k * HOP_EVERY, () => sfx.snap(k));
        return { block, back: (delay: number) => hop(to, from, delay, () => {
          rocket.blocks[full - 1 - k].setTexture('block-fuel');
          block.destroy();
        }) };
      });

      return {
        ms: 200 + (n - 1) * HOP_EVERY + HOP_MS + 200,
        sentence: `${full} ${MINUS} ${n} = ${full - n}`,
        lines: takeLines(item, n),
        missColor: n > item.need ? HEX.bad : HEX.fuel,
        react: () => {
          // Too little was taken: it still cannot lift off.
          if (n < item.need) strain();
        },
        undo: () => {
          // The last one out is the first back, so the tank fills from the bottom.
          hoppers.forEach((h, k) => h.back((n - 1 - k) * 90));
          const ms = (n - 1) * 90 + HOP_MS + 120;
          scene.tweens.add({ targets: stack.c, x: stack.homeX, y: stack.homeY, duration: 280, delay: ms - 280 });
          return ms;
        },
        done: () => {
          // The crate takes its blocks away.
          scene.tweens.add({
            targets: [stack.c, ...hoppers.map((h) => h.block)],
            x: '+=760',
            duration: 900,
            delay: 400,
            ease: 'Cubic.easeIn',
          });
        },
      };
    },
  };
}
