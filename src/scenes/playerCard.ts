import * as Phaser from 'phaser';
import { drawAvatar } from '../core/avatars';
import { BADGES, badgeLine, earnedBadges, howLine } from '../core/badges';
import type { Profile } from '../core/profiles';
import { sfx } from '../core/sfx';
import { rankFor, totalStars, type StarMap } from '../core/stars';
import { C, H, HEX, W, badgePatch, button, drawStar, panel, txt } from '../core/ui';
import { say } from '../core/voice';

const CARD = { x: 82, y: 34, w: 860, h: 700 };
const SASH = { y: 208, h: 402, cloth: 0x211a45, hem: 0x3d3178, thread: 0xa99be8 };
/** Two rows of badges, in as many columns as that takes: they stand closer and smaller when there are more. */
const COLUMNS = Math.ceil(BADGES.length / 2);
const PITCH = Math.min(168, 846 / COLUMNS);
const PATCH = Math.min(120, PITCH - 18);

/**
 * The player's own card, over the hub: character, rank, stars and the sash of badges.
 * Nobody else's badges are ever shown beside them. A badge says itself when tapped,
 * because the youngest players do not read.
 */
export function openPlayerCard(
  scene: Phaser.Scene,
  profile: Profile,
  stars: StarMap,
  onSwitch: () => void,
  onClose: () => void,
): void {
  const card = scene.add.container(0, 0).setDepth(80);
  const close = () => {
    sfx.tap();
    card.destroy();
    onClose();
  };
  // The shade and the card catch every tap, so the hub's tiles under them stay quiet.
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, C.skyDeep, 0.8).setInteractive();
  const openedAt = scene.time.now;
  shade.on('pointerup', () => {
    // The second tap of a double tap on the badge lands here, and should not undo the first.
    if (scene.time.now - openedAt > 400) close();
  });
  const face = scene.add.zone(CARD.x, CARD.y, CARD.w, CARD.h).setOrigin(0).setInteractive();
  card.add([shade, panel(scene, CARD.x, CARD.y, CARD.w, CARD.h, 1), face]);

  const total = totalStars(stars);
  const rank = rankFor(total);
  const g = scene.add.graphics();
  drawAvatar(g, 176, 124, 136, profile.avatar);
  drawStar(g, 284, 128, 14, true);
  g.fillStyle(C.panelEdge, 1).fillRoundedRect(270, 156, 280, 14, 7);
  g.fillStyle(C.fuelLight, 1).fillRoundedRect(270, 156, Math.max(14, 280 * rank.progress), 14, 7);
  const tag = txt(scene, 270, 82, profile.tag, 42).setOrigin(0, 0.5);
  tag.setScale(Math.min(1, 300 / tag.width));
  const line = txt(scene, 308, 128, `${total}   ${rank.name}`, 26, HEX.fuel, false).setOrigin(0, 0.5);
  // A long rank name stops short of "Switch player".
  line.setScale(Math.min(1, 272 / line.width));
  card.add([g, tag, line]);

  const swap = button(scene, 726, 148, 276, 72, '', onSwitch, { fill: C.panelEdge, edge: C.sky });
  swap.add([twoPlayers(scene, -92), txt(scene, 34, 0, 'Switch player', 25)]);
  card.add([swap, closeButton(scene, close)]);

  card.add(sash(scene));
  const words = txt(scene, W / 2, 672, '', 28, HEX.fuel);
  card.add(words);
  const earned = earnedBadges(stars);
  BADGES.forEach((badge, i) => {
    const has = earned.includes(badge);
    const x = W / 2 + ((i % COLUMNS) - (COLUMNS - 1) / 2) * PITCH;
    const patch = badgePatch(scene, x, 296 + Math.floor(i / COLUMNS) * 190, PATCH, badge, has);
    const name = txt(scene, 0, 82, badge.name, 20, has ? HEX.ink : HEX.dim, has);
    // A long name does not run into its neighbour's.
    name.setScale(Math.min(1, (PITCH - 8) / name.width));
    patch.add(name);
    patch.setSize(PITCH - 4, 176);
    // The name under the patch answers to a finger too.
    patch.setInteractive(new Phaser.Geom.Rectangle(0, 14, PITCH - 4, 176), Phaser.Geom.Rectangle.Contains);
    patch.on('pointerup', () => {
      const lines = has ? [badgeLine(badge)] : [badgeLine(badge), howLine(badge)];
      words.setText(lines.map((l) => l.text).join(' '));
      say(...lines);
      scene.tweens.add({ targets: patch, scale: { from: 1.1, to: 1 }, duration: 250, ease: 'Back.easeOut' });
    });
    card.add(patch);
  });
}

/** One band of cloth across the whole card, hemmed and stitched along both edges. */
function sash(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const x = CARD.x + 1;
  const w = CARD.w - 2;
  g.fillStyle(SASH.cloth, 1).fillRect(x, SASH.y, w, SASH.h);
  for (const edge of [SASH.y, SASH.y + SASH.h - 14]) {
    g.fillStyle(SASH.hem, 1).fillRect(x, edge, w, 14);
    g.fillStyle(SASH.thread, 1);
    for (let dx = 8; dx < w - 12; dx += 22) g.fillRect(x + dx, edge + 5.5, 12, 3);
  }
  return g;
}

/** Two players side by side: "Switch player" for those who do not read. */
function twoPlayers(scene: Phaser.Scene, x: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const person = (px: number, color: number) => {
    g.fillStyle(color, 1).fillCircle(px, -11, 10);
    g.fillRoundedRect(px - 15, 2, 30, 20, { tl: 13, tr: 13, bl: 3, br: 3 });
  };
  person(x - 17, C.fuelLight);
  person(x + 17, C.freshLight);
  return g;
}

function closeButton(scene: Phaser.Scene, onClose: () => void): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(C.accent, 1).fillCircle(0, 0, 30);
  g.lineStyle(7, 0xffffff, 1);
  g.lineBetween(-11, -11, 11, 11);
  g.lineBetween(-11, 11, 11, -11);
  const c = scene.add.container(898, 78, [g]);
  c.setSize(68, 68);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerup', onClose);
  return c;
}
