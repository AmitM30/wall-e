import { sfx } from '../../core/sfx';
import { HEX } from '../../core/ui';
import { say } from '../../core/voice';
import { BLOCK as S } from '../../scenes/BootScene';
import { twoTanks } from './tank';
import type { BondItem } from './items';
import { countLines, roundLines, sumLines } from './lines';
import type { Play, Stage } from './play';
import { GAP, ROCKET_X, TANK_BOTTOM, blocksLong } from './rocket';

/**
 * A filling round: some blocks are in the tank, and the right stack fills the rest. Of two
 * tanks the left one is full, so the rocket stands as "10 + 6 = 16" before the drag.
 */
export function fillPlay({ scene, rocket }: Stage, item: BondItem): Play {
  /** Where block `k` of a stack of `n` lies, from its middle. */
  const localY = (n: number, k: number) => blocksLong(n) / 2 - S / 2 - k * (S + GAP);

  return {
    standing: twoTanks(item.target) ? `10 + ${item.have - 10} = ${item.have}` : undefined,

    stackArt: (n) => ({
      parts: Array.from({ length: n }, (_, k) => scene.add.image(0, localY(n, k), 'block-fresh')),
      width: S,
      height: blocksLong(n),
    }),

    arrive(first, ready) {
      ready();
      say(...roundLines(item, first));
    },

    count: {
      places: Array.from({ length: item.need }, (_, i) => item.have + i),
      color: HEX.fuel,
      lines: countLines(item.need),
    },

    drop(stack) {
      const n = stack.n;
      // Break the stack into loose blocks that fly to the tank one by one.
      const flyers = Array.from({ length: n }, (_, k) =>
        scene.add.image(stack.c.x, stack.c.y + localY(n, k), 'block-fresh').setDepth(25),
      );
      stack.c.setVisible(false);
      const fits = Math.min(n, item.need);
      flyers.forEach((f, k) => {
        const dest =
          k < fits
            ? { x: ROCKET_X + rocket.slots[item.have + k].x, y: rocket.slots[item.have + k].y }
            : { x: ROCKET_X + rocket.width / 2 + 52, y: TANK_BOTTOM - S / 2 - (k - fits) * (S + GAP) };
        scene.tweens.add({
          targets: f,
          x: dest.x,
          y: dest.y,
          duration: 260,
          delay: k * 110,
          ease: 'Cubic.easeOut',
          onComplete: () => (k < fits ? sfx.snap(item.have + k) : sfx.boing()),
        });
      });

      return {
        ms: 260 + n * 110 + 160,
        sentence: `${item.have} + ${n} = ${item.have + n}`,
        lines: sumLines(item, n),
        missColor: n > item.need ? HEX.bad : HEX.fuel,
        react: () => {
          if (n < item.need) sfx.boing();
        },
        undo: () => {
          const ms = 420 + n * 60 + 80;
          stack.c.setPosition(stack.homeX, stack.homeY);
          flyers.forEach((f, k) => {
            scene.tweens.add({
              targets: f,
              x: stack.homeX,
              y: stack.homeY + localY(n, k),
              duration: 420,
              delay: (n - 1 - k) * 60,
              ease: 'Bounce.easeOut',
            });
          });
          scene.time.delayedCall(ms, () => flyers.forEach((f) => f.destroy()));
          return ms;
        },
        done: () => {
          // The new blocks now belong to the rocket, so they lift off with it.
          flyers.forEach((f, k) => {
            const slot = rocket.slots[item.have + k];
            f.setPosition(slot.x, slot.y);
            rocket.body.add(f);
          });
        },
      };
    },
  };
}
