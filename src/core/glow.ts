import type * as Phaser from 'phaser';

/**
 * The help a game gives after a second miss on one thing: the right answer glows.
 * Only types come from Phaser, so that the rule can be tested without it.
 */

/** The name of the light, inside what it lights. */
export const GLOW = 'glow';

/** Never after a first miss: the child gets a go at thinking it out again. */
export const glowsAfter = (misses: number): boolean => misses >= 2;

/**
 * Lights up a container from behind and lets it breathe, so that no colour is needed to see it.
 * `w` and `h` are the size of what is lit, centred on the container. Returns what puts the
 * light out and gives the container its own size back.
 */
export function glow(scene: Phaser.Scene, target: Phaser.GameObjects.Container, w: number, h: number): () => void {
  const light = scene.add.graphics().setName(GLOW);
  const box = (pad: number) => [-w / 2 - pad, -h / 2 - pad, w + 2 * pad, h + 2 * pad, 10 + pad] as const;
  // Layers that add up towards the middle read as light; the crisp edge shows on a dim screen.
  for (const [pad, alpha] of [[20, 0.18], [14, 0.28], [8, 0.4]]) light.fillStyle(0xffffff, alpha).fillRoundedRect(...box(pad));
  light.lineStyle(3, 0xffffff, 0.95).strokeRoundedRect(...box(8));
  target.addAt(light, 0);
  const breath = { duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' };
  const tweens = [
    scene.tweens.add({ targets: target, scale: 1.08, ...breath }),
    scene.tweens.add({ targets: light, alpha: 0.6, ...breath }),
  ];
  return () => {
    tweens.forEach((t) => t.remove());
    light.destroy();
    target.setScale(1);
  };
}
