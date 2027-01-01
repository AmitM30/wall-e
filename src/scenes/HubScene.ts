import * as Phaser from 'phaser';
import { unlockedBuildings } from '../core/base';
import { unlockAudio, sfx } from '../core/sfx';
import { BUILDINGS } from '../core/skills';
import { C, H, HEX, W, starfield, txt } from '../core/ui';
import { hush } from '../core/voice';
import { openParent } from '../parent/parent';

const GROUND_Y = 650;

/** Home screen: two games to pick from, and the Moon Base they feed. */
export class HubScene extends Phaser.Scene {
  constructor() {
    super('Hub');
  }

  create(): void {
    hush();
    starfield(this, 110, GROUND_Y);
    txt(this, W / 2, 70, 'Space-Block Academy', 46);

    this.tile(W / 2 - 230, 290, 'Make 10', 'Ages 5-6', 'Make10', (g) => this.drawRocketArt(g));
    this.tile(W / 2 + 230, 290, 'Lunar Lander', 'Ages 10-12', 'Lander', (g) => this.drawLanderArt(g));

    // Moon surface and the base that grows on it.
    const ground = this.add.graphics();
    ground.fillStyle(C.ground, 1).fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ground.fillStyle(C.groundDark, 1);
    for (const [x, w] of [
      [90, 70],
      [330, 44],
      [560, 90],
      [800, 56],
      [940, 40],
    ]) {
      ground.fillEllipse(x, GROUND_Y + 60, w, w * 0.32);
    }
    txt(this, 24, GROUND_Y - 170, 'Moon Base', 22, HEX.dim).setOrigin(0, 0.5);

    void unlockedBuildings().then((open) => this.drawBase(open));

    this.gear();
    this.input.once('pointerdown', unlockAudio);
  }

  private tile(
    x: number,
    y: number,
    title: string,
    sub: string,
    sceneKey: string,
    art: (g: Phaser.GameObjects.Graphics) => void,
  ): void {
    const w = 400;
    const h = 330;
    const g = this.add.graphics();
    g.fillStyle(C.panelEdge, 1).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 28);
    g.fillStyle(C.panel, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 28);
    const artG = this.add.graphics();
    art(artG);
    const t = txt(this, 0, 96, title, 38);
    const s = txt(this, 0, 136, sub, 22, HEX.dim, false);
    const c = this.add.container(x, y, [g, artG, t, s]);
    c.setSize(w, h);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => {
      c.setScale(0.97);
      unlockAudio();
      sfx.tap();
    });
    c.on('pointerout', () => c.setScale(1));
    c.on('pointerup', () => {
      c.setScale(1);
      this.scene.start(sceneKey);
    });
    this.tweens.add({ targets: artG, y: -6, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private drawRocketArt(g: Phaser.GameObjects.Graphics): void {
    const y = -50;
    g.fillStyle(C.accent, 1).fillTriangle(-34, y - 40, 0, y - 96, 34, y - 40);
    g.fillStyle(C.accentDark, 1).fillTriangle(-34, y + 70, -62, y + 86, -34, y + 30);
    g.fillStyle(C.accentDark, 1).fillTriangle(34, y + 70, 62, y + 86, 34, y + 30);
    g.fillStyle(C.hull, 1).fillRoundedRect(-34, y - 40, 68, 116, 8);
    g.fillStyle(C.slot, 1).fillRect(-24, y - 28, 48, 92);
    // Six of ten slots filled: the game in one picture.
    for (let i = 0; i < 10; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = -22 + col * 23;
      const by = y + 46 - row * 18;
      g.fillStyle(i < 6 ? C.fuel : C.slot, 1).fillRect(bx, by, 21, 16);
      if (i >= 6) g.lineStyle(2, C.slotEdge, 1).strokeRect(bx + 1, by + 1, 19, 14);
    }
  }

  private drawLanderArt(g: Phaser.GameObjects.Graphics): void {
    const y = -60;
    g.lineStyle(5, C.hullDark, 1);
    g.lineBetween(-26, y + 20, -48, y + 56);
    g.lineBetween(26, y + 20, 48, y + 56);
    g.lineBetween(-58, y + 56, -38, y + 56);
    g.lineBetween(38, y + 56, 58, y + 56);
    g.fillStyle(C.hull, 1).fillRoundedRect(-40, y - 30, 80, 54, 12);
    g.fillStyle(0x6cc3ff, 1).fillCircle(0, y - 6, 14);
    g.fillStyle(C.hullDark, 1).fillRect(-12, y + 24, 24, 10);
    g.fillStyle(C.fuel, 1).fillTriangle(-10, y + 34, 10, y + 34, 0, y + 64);
    // Thrust up, weight down.
    g.lineStyle(5, C.thrust, 1).lineBetween(-76, y + 30, -76, y - 28);
    g.fillStyle(C.thrust, 1).fillTriangle(-86, y - 26, -66, y - 26, -76, y - 44);
    g.lineStyle(5, C.weight, 1).lineBetween(76, y - 28, 76, y + 30);
    g.fillStyle(C.weight, 1).fillTriangle(66, y + 28, 86, y + 28, 76, y + 46);
  }

  private drawBase(open: Set<string>): void {
    const gap = W / (BUILDINGS.length + 1);
    BUILDINGS.forEach((b, i) => {
      const x = gap * (i + 1);
      const on = open.has(b.id);
      const g = this.add.graphics();
      this.drawBuilding(g, x, GROUND_Y, b.id, on);
      txt(this, x, GROUND_Y + 40, b.name, 20, on ? HEX.ink : HEX.dim, on);
      if (on) {
        g.setAlpha(0);
        this.tweens.add({ targets: g, alpha: 1, duration: 500, delay: i * 120 });
      }
    });
  }

  /** Simple block buildings. Locked ones are dashed outlines waiting to be earned. */
  private drawBuilding(g: Phaser.GameObjects.Graphics, x: number, gy: number, id: string, on: boolean): void {
    if (!on) {
      g.lineStyle(3, C.panelEdge, 1);
      g.strokeRoundedRect(x - 44, gy - 84, 88, 84, 10);
      g.fillStyle(C.panelEdge, 1);
      g.fillRoundedRect(x - 14, gy - 50, 28, 24, 5);
      g.lineStyle(5, C.panelEdge, 1);
      g.beginPath();
      g.arc(x, gy - 50, 10, Math.PI, 0, false);
      g.strokePath();
      return;
    }
    const block = (bx: number, by: number, w: number, h: number, color: number) =>
      g.fillStyle(color, 1).fillRect(x + bx, gy + by, w, h);
    switch (id) {
      case 'rocket-pad':
        block(-50, -12, 100, 12, C.hullDark);
        block(-14, -76, 28, 64, C.hull);
        g.fillStyle(C.accent, 1).fillTriangle(x - 14, gy - 76, x, gy - 104, x + 14, gy - 76);
        block(-8, -62, 16, 16, C.fuel);
        break;
      case 'fuel-depot':
        block(-46, -70, 40, 70, C.fuel);
        block(6, -54, 40, 54, C.fuelDark);
        block(-46, -70, 40, 10, C.fuelLight);
        block(6, -54, 40, 10, C.fuel);
        break;
      case 'landing-dock':
        block(-52, -16, 104, 16, C.fresh);
        block(-52, -16, 104, 5, C.freshLight);
        block(-40, -56, 8, 40, C.hullDark);
        block(-44, -66, 16, 10, C.bad);
        break;
      case 'mars-hangar':
        g.fillStyle(C.accentDark, 1).fillRoundedRect(x - 50, gy - 76, 100, 76, { tl: 40, tr: 40, bl: 0, br: 0 });
        block(-26, -44, 52, 44, C.slot);
        break;
      default:
        block(-46, -36, 44, 36, C.fresh);
        block(2, -36, 44, 36, C.fuel);
        block(-22, -72, 44, 36, C.accent);
        break;
    }
  }

  private gear(): void {
    const g = this.add.graphics();
    g.fillStyle(C.panel, 0.9).fillCircle(0, 0, 26);
    g.lineStyle(2, C.panelEdge, 1).strokeCircle(0, 0, 26);
    g.fillStyle(0xffffff, 0.8);
    for (const dy of [-8, 0, 8]) g.fillRect(-11, dy - 1.5, 22, 3);
    const c = this.add.container(W - 44, 44, [g]);
    c.setSize(56, 56);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerup', () => openParent(() => this.scene.restart()));
  }
}
