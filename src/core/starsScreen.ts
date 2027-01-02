import * as Phaser from 'phaser';
import { GAME_TOMORROW, endLines, type LevelEnd } from './endLines';
import { sfx } from './sfx';
import { placeOf } from './stars';
import { C, H, HEX, W, badgePatch, button, drawStar, txt } from './ui';
import { say } from './voice';

/**
 * The end of a level: a shade over the game, then the stars, what they brought, and a tick.
 * A level ends on purpose: nothing starts by itself.
 */
export function starsScreen(scene: Phaser.Scene, ending: Promise<LevelEnd>, onDone: () => void): void {
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, C.skyDeep, 0).setDepth(60);
  scene.tweens.add({ targets: shade, fillAlpha: 0.85, duration: 600 });
  void ending.then((end) => {
    const { stars, badges, rankUp, opened, treat, newGame } = end;
    sfx.fanfare();
    // New badges take the middle of the screen, so the stars move up for them.
    const up = badges.length > 0 ? 126 : 0;
    for (let i = 0; i < 3; i++) {
      const g = scene.add.graphics().setDepth(61);
      drawStar(g, 0, 0, 70, i < stars);
      g.setPosition(W / 2 + (i - 1) * 170, (i === 1 ? 230 : 260) - up).setScale(0);
      scene.tweens.add({ targets: g, scale: 1, duration: 450, delay: 300 + i * 260, ease: 'Back.easeOut' });
      if (i < stars) scene.time.delayedCall(300 + i * 260, () => sfx.snap(i * 2));
    }
    let y = 400;
    if (badges.length > 0) {
      badges.forEach((badge, i) => {
        const x = W / 2 + (i - (badges.length - 1) / 2) * 260;
        const patch = badgePatch(scene, x, 280, 116, badge, true).setDepth(61).setScale(0);
        patch.add(txt(scene, 0, 80, badge.name, 28));
        scene.tweens.add({ targets: patch, scale: 1, duration: 450, delay: 1100 + i * 260, ease: 'Back.easeOut' });
        scene.time.delayedCall(1100 + i * 260, () => sfx.snap(6 + i * 2));
      });
      y = 412;
    }
    if (rankUp) {
      txt(scene, W / 2, y, `New rank: ${rankUp}`, 38, HEX.good).setDepth(61);
      y += 56;
    }
    if (opened) {
      txt(scene, W / 2, y, `New in ${placeOf(opened.id).called}: ${opened.name}`, 32, HEX.fuel).setDepth(61);
      if (treat) txt(scene, W / 2, y + 48, 'A family treat is waiting there!', 28, HEX.good).setDepth(61);
      y += treat ? 96 : 52;
    }
    if (newGame) txt(scene, W / 2, y, GAME_TOMORROW.text, 32, HEX.good).setDepth(61);
    // The tick moves down when there is much to say.
    const tickY = newGame ? Math.max(610, y + 84) : 610;
    say(...endLines(end));
    const done = button(scene, W / 2, tickY, 220, 96, '\u2713', onDone, { size: 64 });
    done.setDepth(62).setAlpha(0);
    scene.tweens.add({ targets: done, alpha: 1, duration: 400, delay: 1300 });
  });
}
