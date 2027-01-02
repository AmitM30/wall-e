import * as Phaser from 'phaser';
import { drawAvatar } from '../core/avatars';
import { MAX_PROFILES, listProfiles, setActive, type Profile } from '../core/profiles';
import { sfx, unlockAudio } from '../core/sfx';
import { getStars, rankFor, totalStars } from '../core/stars';
import { C, H, HEX, W, starfield, txt } from '../core/ui';
import { VERSION } from '../core/version';
import { openProfileForm } from '../parent/profileForm';

/** "Who is playing?" The first screen, and the way to switch player. */
export class ProfileScene extends Phaser.Scene {
  constructor() {
    super('Profile');
  }

  create(): void {
    starfield(this, 110, H);
    txt(this, W / 2, 130, 'Who is playing?', 46);
    txt(this, W / 2, H - 36, VERSION, 16, HEX.dim, false);
    void this.build();
  }

  private async build(): Promise<void> {
    const profiles = await listProfiles();
    if (profiles.length === 0) {
      // First launch: making a player is step one.
      void this.newPlayer(false);
      return;
    }
    const slots = profiles.length + (profiles.length < MAX_PROFILES ? 1 : 0);
    const gap = Math.min(200, (W - 120) / slots);
    const x0 = W / 2 - ((slots - 1) * gap) / 2;
    for (let i = 0; i < profiles.length; i++) {
      await this.card(profiles[i], x0 + i * gap, 360, gap - 8);
    }
    if (profiles.length < MAX_PROFILES) this.addCard(x0 + profiles.length * gap, 360);
  }

  private async card(p: Profile, x: number, y: number, room: number): Promise<void> {
    const total = totalStars(await getStars(p.id));
    const g = this.add.graphics();
    drawAvatar(g, 0, 0, 140, p.avatar);
    const c = this.add.container(x, y, [g]);
    c.setSize(150, 150);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => {
      c.setScale(0.95);
      unlockAudio();
      sfx.tap();
    });
    c.on('pointerout', () => c.setScale(1));
    c.on('pointerup', () => {
      setActive(p);
      this.scene.start('Hub');
    });
    txt(this, x, y + 104, p.tag, 28);
    // Two lines: with six players there is no room for a long rank name and the stars side by side.
    const rank = txt(this, x, y + 136, rankFor(total).name, 20, HEX.dim, false);
    rank.setScale(Math.min(1, room / rank.width));
    txt(this, x, y + 164, `\u2605 ${total}`, 20, HEX.dim, false);
  }

  private addCard(x: number, y: number): void {
    const g = this.add.graphics();
    g.lineStyle(4, C.panelEdge, 1).strokeRoundedRect(-70, -70, 140, 140, 25);
    g.fillStyle(C.panelEdge, 1).fillRect(-26, -4, 52, 8);
    g.fillRect(-4, -26, 8, 52);
    const c = this.add.container(x, y, [g]);
    c.setSize(150, 150);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerup', () => {
      sfx.tap();
      void this.newPlayer(true);
    });
    txt(this, x, y + 104, 'New player', 24, HEX.dim, false);
  }

  private async newPlayer(canCancel: boolean): Promise<void> {
    // As with the parent page on the hub: taps on the form must not reach the cards under it.
    this.input.enabled = false;
    const made = await openProfileForm(canCancel);
    if (made) {
      setActive(made);
      this.scene.start('Hub');
    } else {
      this.scene.restart();
    }
  }
}
