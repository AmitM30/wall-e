import type * as Phaser from 'phaser';
import { isLevelOpen, nextLevel, type GameEntry } from './catalog';
import { nameRoom, pathLayout } from './pathLayout';
import { sfx } from './sfx';
import type { StarMap } from './stars';
import { C, HEX, W, starRow, txt } from './ui';

/**
 * A game's level path: its title, and a stop for every level with the stars earned there.
 * Pictures, not words: a child finds the next level without reading. A tap on an open stop
 * takes the path away and hands over the level's place in the catalogue.
 * `breaks` splits it into groups: the stops at these places stand apart, with no line to the one before.
 */
export function levelPath(
  scene: Phaser.Scene,
  game: GameEntry,
  stars: StarMap,
  onPick: (index: number) => void,
  breaks: number[] = [],
): Phaser.GameObjects.Container {
  const layout = pathLayout(game.levels.length, W, breaks);
  const { stops, r, starR, starsY, nameY, nameSize } = layout;
  const line = scene.add.graphics();
  line.lineStyle(6, C.panelEdge, 1);
  stops.slice(1).forEach((to, i) => {
    if (!breaks.includes(i + 1)) line.lineBetween(stops[i].x, stops[i].y, to.x, to.y);
  });
  const path = scene.add.container(0, 0, [txt(scene, W / 2, 110, game.title, 44), line]).setName('path');

  const next = nextLevel(game, stars);
  game.levels.forEach((level, i) => {
    const { x, y } = stops[i];
    const open = isLevelOpen(game, stars, i);
    const earned = stars[level.key] ?? 0;
    const g = scene.add.graphics();
    g.fillStyle(open ? C.sky : C.panel, 1).fillCircle(0, 0, r);
    g.lineStyle(6, earned >= game.unlockStars ? C.good : open ? C.fresh : C.panelEdge, 1).strokeCircle(0, 0, r);
    const num = txt(scene, 0, -2, String(i + 1), Math.round(r * 0.9), open ? HEX.ink : HEX.dim);
    const stop = scene.add.container(x, y, [g, num]).setName(`stop-${i + 1}`);
    stop.setSize(2 * r + 8, 2 * r + 8);
    const name = txt(scene, x, y + nameY, level.name, nameSize, open ? HEX.ink : HEX.dim, false);
    name.setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(nameRoom(layout, i, breaks));
    path.add([stop, starRow(scene, x, y + starsY, earned, starR), name]);
    if (open) {
      stop.setInteractive({ useHandCursor: true });
      stop.on('pointerup', () => {
        sfx.tap();
        // Also the breath of another stop: it would go on for ever on a path that is gone.
        scene.tweens.killTweensOf(path.list);
        path.destroy();
        onPick(i);
      });
    }
    // A slow breath on the level to play next: an invitation, and nothing starts by itself.
    if (i === next) {
      scene.tweens.add({ targets: stop, scale: 1.1, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  });
  return path;
}
