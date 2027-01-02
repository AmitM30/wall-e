import * as Phaser from 'phaser';
import { drawAvatar } from '../core/avatars';
import { CATALOG, fitsAge, gameStars, type GameEntry } from '../core/catalog';
import { clearActive, loadActive, type Profile } from '../core/profiles';
import { unlockAudio, sfx } from '../core/sfx';
import { PLACES, familyStars, getStars, hubPlace, nextBuildingAt, placeAt, rankFor, totalStars, type StarMap } from '../core/stars';
import { PLACE_SEEN, store } from '../core/store';
import { syncNow } from '../core/sync';
import { getTreats, readyPlaces, treatState, type Treats } from '../core/treats';
import { C, H, HEX, W, button, drawStar, panel, starfield, txt } from '../core/ui';
import { hush } from '../core/voice';
import { openParent } from '../parent/parent';
import { drawBuilding } from './buildings';
import { openPlayerCard } from './playerCard';

const GROUND_Y = 650;
const TILE_W = 312;
/** One tile for each game, in a row: drawn smaller once they no longer fit at full size. */
const TILE_GAP = 18;
const TILE_SCALE = Math.min(1, (W - 24 - (CATALOG.length - 1) * TILE_GAP) / (CATALOG.length * TILE_W));
const tileX = (i: number) => W / 2 + (i - (CATALOG.length - 1) / 2) * (TILE_W * TILE_SCALE + TILE_GAP);

/** The ground of each place, its craters or deck plates, and the colour of a locked building's name on it. */
const GROUNDS: Record<string, { top: number; mark: number; dim: string }> = {
  'moon-base': { top: C.ground, mark: C.groundDark, dim: HEX.dim },
  'mars-camp': { top: 0x7a3b2a, mark: 0x5c2a1e, dim: '#e8bfae' },
  'ring-station': { top: 0x23515c, mark: 0x17383f, dim: '#a9cdd4' },
};

/**
 * Home screen: who is playing and their rank, every game with the ones for
 * this player's age marked, and the place the whole family is building.
 */
export class HubScene extends Phaser.Scene {
  private visit = 0;
  /** True while the hub is being redrawn after a sync; that visit does not sync again. */
  private redrawing = false;
  /** True while a card is open over the hub. A redraw would close it in the child's face, so it waits. */
  private cardOpen = false;
  private redrawDue = false;
  /** The place on show, which a redraw keeps, or null on a new visit. */
  private onShow: number | null = null;
  /** True while the arrow on from a just completed place pulses. */
  private pulsing = false;
  /** Everything drawn of the place on show. */
  private strip: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Hub');
  }

  create(): void {
    hush();
    this.cardOpen = false;
    this.redrawDue = false;
    this.strip = null;
    // A redraw after a sync leaves the child where they were looking.
    if (!this.redrawing) {
      this.onShow = null;
      this.pulsing = false;
    }
    starfield(this, 110, GROUND_Y);
    this.gear();
    this.input.once('pointerdown', unlockAudio);
    void this.build();
  }

  private async build(): Promise<void> {
    // A game may have gone on as a player who was joined into another.
    await store.foldJoined();
    const profile = await loadActive();
    if (!profile) {
      this.scene.start('Profile');
      return;
    }
    const stars = await getStars(profile.id);
    this.badge(profile, stars);

    CATALOG.forEach((game, i) => this.tile(tileX(i), 300, game, profile, stars));

    const family = await familyStars();
    const treats = await getTreats();
    const place = hubPlace(placeAt(family), await store.get<number | null>(PLACE_SEEN, null), this.onShow);
    await store.set(PLACE_SEEN, place.seen);
    this.pulsing ||= place.justDone;
    this.drawPlace(family, treats, place.show);
    void this.sync();
  }

  /** Fetch what was earned on other devices, and redraw once if that changed anything. */
  private async sync(): Promise<void> {
    const visit = ++this.visit;
    if (this.redrawing) {
      this.redrawing = false;
      return;
    }
    const changed = await syncNow();
    if (!changed || visit !== this.visit || !this.scene.isActive()) return;
    // On the scene's own clock, so a game tapped in this very frame wins.
    this.time.delayedCall(0, () => {
      // The parent page is open on top, maybe only since this very frame: closing it redraws the
      // hub anyway. A redraw now would let its taps through to the games underneath.
      if (!this.input.enabled) return;
      if (this.cardOpen) this.redrawDue = true;
      else this.redraw();
    });
  }

  private redraw(): void {
    this.redrawing = true;
    this.scene.restart();
  }

  private cardClosed(): void {
    hush();
    this.cardOpen = false;
    if (this.redrawDue) this.redraw();
  }

  /** Top-left badge: character, tag, rank and the bar to the next rank. Tap for the player's card. */
  private badge(profile: Profile, stars: StarMap): void {
    const total = totalStars(stars);
    const rank = rankFor(total);
    const g = this.add.graphics();
    g.fillStyle(C.panel, 0.9).fillRoundedRect(0, 0, 300, 92, 20);
    g.lineStyle(2, C.panelEdge, 1).strokeRoundedRect(0, 0, 300, 92, 20);
    drawAvatar(g, 46, 46, 64, profile.avatar);
    g.fillStyle(C.slot, 1).fillRoundedRect(90, 68, 190, 10, 5);
    g.fillStyle(C.fuelLight, 1).fillRoundedRect(90, 68, Math.max(10, 190 * rank.progress), 10, 5);
    drawStar(g, 100, 48, 9, true);
    const tag = txt(this, 90, 24, profile.tag, 24).setOrigin(0, 0.5);
    const line = txt(this, 116, 48, `${total}   ${rank.name}`, 18, HEX.fuel, false).setOrigin(0, 0.5);
    // A long rank name stays inside the badge.
    line.setScale(Math.min(1, 172 / line.width));
    const c = this.add.container(16, 16, [g, tag, line]);
    c.setSize(300, 92);
    // Containers hit-test around their centre, so shift the box to match.
    c.setInteractive(new Phaser.Geom.Rectangle(150, 46, 300, 92), Phaser.Geom.Rectangle.Contains);
    c.on('pointerup', () => {
      sfx.tap();
      this.cardOpen = true;
      const switchPlayer = () => {
        clearActive();
        this.scene.start('Profile');
      };
      openPlayerCard(this, profile, stars, switchPlayer, () => this.cardClosed());
    });
  }

  private tile(x: number, y: number, game: GameEntry, profile: Profile, stars: StarMap): void {
    const w = TILE_W;
    const h = 330;
    const fit = fitsAge(game, profile.age);
    const g = this.add.graphics();
    g.fillStyle(fit ? C.freshDark : C.panelEdge, 1).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 28);
    g.fillStyle(C.panel, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 28);
    if (fit) g.lineStyle(4, C.fresh, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 28);
    const artG = this.add.graphics();
    if (game.id === 'make10') this.drawRocketArt(artG);
    else if (game.id === 'moon-hopper') this.drawHopArt(artG);
    else if (game.id === 'push-roll') this.drawCartArt(artG);
    else this.drawLanderArt(artG);
    const t = txt(this, 0, 92, game.title, 34);
    const earned = gameStars(game, stars);
    const sg = this.add.graphics();
    drawStar(sg, -52, 134, 11, true);
    const s = txt(this, -34, 134, `${earned} / ${game.levels.length * 3}`, 22, HEX.fuel, false).setOrigin(0, 0.5);
    const ages = txt(this, w / 2 - 24, -h / 2 + 30, `Ages ${game.minAge}-${game.maxAge}`, 18, HEX.dim, false).setOrigin(1, 0.5);
    const parts: Phaser.GameObjects.GameObject[] = [g, artG, t, sg, s, ages];
    if (fit) {
      const pill = this.add.graphics();
      pill.fillStyle(C.fresh, 1).fillRoundedRect(-w / 2 + 18, -h / 2 + 14, 104, 32, 16);
      parts.push(pill, txt(this, -w / 2 + 70, -h / 2 + 30, 'For you', 18, HEX.dark));
    }
    const c = this.add.container(x, y, parts);
    c.setSize(w, h).setScale(TILE_SCALE).setName(`game-${game.id}`);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => {
      c.setScale(0.97 * TILE_SCALE);
      unlockAudio();
      sfx.tap();
    });
    c.on('pointerout', () => c.setScale(TILE_SCALE));
    c.on('pointerup', () => {
      c.setScale(TILE_SCALE);
      this.scene.start(game.scene);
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

  private drawHopArt(g: Phaser.GameObjects.Graphics): void {
    // A road of numbered tiles, and an astronaut at the top of a hop.
    g.fillStyle(C.ground, 1).fillRect(-122, 22, 244, 10);
    for (let i = 0; i < 5; i++) {
      g.fillStyle(i === 3 ? C.fuelLight : C.hull, 1).fillRoundedRect(-120 + i * 49, -8, 44, 34, 7);
      // Dots for the number of each tile: one to five.
      g.fillStyle(C.slot, 1);
      for (let d = 0; d <= i; d++) g.fillCircle(-98 + i * 49 + (d - i / 2) * 8, 9, 3);
    }
    for (let k = 1; k < 10; k++) {
      const t = k / 10;
      g.fillStyle(0xffffff, 0.8).fillCircle(-98 + 98 * t, -14 - 200 * t * (1 - t), 3);
    }
    g.fillStyle(C.accentDark, 1).fillRect(-12, -26, 10, 8).fillRect(4, -26, 10, 8);
    g.fillStyle(C.hull, 1).fillRoundedRect(-14, -52, 30, 28, 9);
    g.fillStyle(C.accent, 1).fillRect(-14, -34, 30, 5);
    g.fillStyle(C.hull, 1).fillCircle(1, -66, 19);
    g.fillStyle(C.slot, 1).fillRoundedRect(-9, -74, 24, 15, 7);
  }

  private drawCartArt(g: Phaser.GameObjects.Graphics): void {
    // A cart rolling down to its pad.
    g.fillStyle(C.panelEdge, 1).fillTriangle(-118, -70, -118, 12, -8, 12);
    g.fillStyle(C.ground, 1).fillRect(-122, 12, 244, 12);
    g.fillStyle(C.hull, 1).fillRoundedRect(56, 6, 60, 8, 4);
    g.fillStyle(C.fuelLight, 1).fillRect(83, -62, 5, 68);
    g.fillStyle(C.good, 1).fillTriangle(88, -62, 118, -50, 88, -38);
    g.fillStyle(C.accent, 1).fillRoundedRect(-36, -42, 72, 34, 8);
    g.fillStyle(C.accentDark, 1).fillRect(-36, -18, 72, 10);
    g.fillStyle(C.hull, 1).fillCircle(2, -56, 17);
    g.fillStyle(C.slot, 1).fillRoundedRect(-6, -63, 22, 13, 6);
    for (const x of [-20, 20]) {
      g.fillStyle(C.skyDeep, 1).fillCircle(x, -1, 13);
      g.fillStyle(C.hullDark, 1).fillCircle(x, -1, 5);
    }
    g.fillStyle(C.freshLight, 0.8).fillRect(-92, -34, 40, 5).fillRect(-78, -18, 28, 5);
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

  /** The strip along the bottom: one place, and the arrows to the others the family has reached. */
  private drawPlace(family: number, treats: Treats, index: number): void {
    if (this.strip) {
      for (const o of this.strip.list) this.tweens.killTweensOf(o);
      this.strip.destroy();
    }
    this.onShow = index;
    const strip = (this.strip = this.add.container(0, 0));
    const put = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      strip.add(o);
      return o;
    };
    const place = PLACES[index];
    const colours = GROUNDS[place.id];
    const building = placeAt(family);

    if (place.id === 'ring-station') {
      // The station's own ring, faint, behind everything: where this is, without a word.
      const ring = put(this.add.graphics());
      ring.lineStyle(22, C.hull, 0.1).strokeEllipse(W / 2, GROUND_Y, W - 60, 270, 64);
      ring.lineStyle(3, C.hull, 0.25).strokeEllipse(W / 2, GROUND_Y, W - 38, 292, 64);
    }

    const ground = put(this.add.graphics());
    ground.fillStyle(colours.top, 1).fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ground.fillStyle(colours.mark, 1);
    if (place.id === 'ring-station') {
      // Deck plates in orbit, not craters.
      ground.fillRect(0, GROUND_Y + 62, W, 6);
      for (let x = 85; x < W; x += 171) ground.fillRect(x, GROUND_Y, 5, H - GROUND_Y);
    } else {
      for (const [x, w] of [
        [90, 70],
        [330, 44],
        [560, 90],
        [800, 56],
        [940, 40],
      ]) {
        ground.fillEllipse(x, GROUND_Y + 60, w, w * 0.32);
      }
    }

    // What the next building costs is said where it will stand, and nowhere else.
    const next = index === building ? nextBuildingAt(family) : null;
    put(txt(this, 24, GROUND_Y - 170, place.name, 22, HEX.dim).setOrigin(0, 0.5));
    const stars = next === null ? `Family stars: ${family}` : `Family stars: ${family}   next building at ${next}`;
    put(txt(this, W - 24, GROUND_Y - 170, stars, 20, HEX.dim, false).setOrigin(1, 0.5));

    const gap = W / (place.buildings.length + 1);
    place.buildings.forEach((b, i) => {
      const x = gap * (i + 1);
      const on = family >= b.stars;
      const g = put(this.add.graphics());
      drawBuilding(g, x, GROUND_Y, b.id, on);
      put(txt(this, x, GROUND_Y + 40, b.name, 20, on ? HEX.ink : colours.dim, on));
      const state = treatState(treats[b.id], b.stars, family);
      if (state === 'wrapped') this.drawGift(put(this.add.graphics()), x - 40, GROUND_Y - 110, 22);
      if (state === 'ready') put(this.readyGift(x, GROUND_Y - 150, b.name, treats[b.id].text));
      if (state === 'given') {
        const tick = put(this.add.graphics());
        tick.fillStyle(C.good, 1).fillCircle(x + 44, GROUND_Y - 96, 13);
        put(txt(this, x + 44, GROUND_Y - 96, '\u2713', 18, HEX.dark));
      }
      if (on) {
        g.setAlpha(0);
        this.tweens.add({ targets: g, alpha: 1, duration: 500, delay: i * 120 });
      } else {
        // What it costs, in the one number the family shares.
        const sg = put(this.add.graphics());
        drawStar(sg, x - 14, GROUND_Y - 108, 9, false);
        put(txt(this, x + 2, GROUND_Y - 108, String(b.stars), 18, HEX.dim, false).setOrigin(0, 0.5));
      }
    });

    const to = (other: number) => {
      sfx.tap();
      this.pulsing = false;
      this.drawPlace(family, treats, other);
    };
    const ready = readyPlaces(treats, family);
    if (index > 0) {
      const gift = ready.some((i) => i < index);
      put(this.arrow(40, -1, gift, () => to(index - 1))).setName('place-back');
    }
    if (index < building) {
      const gift = ready.some((i) => i > index);
      const next = put(this.arrow(W - 40, 1, gift, () => to(index + 1))).setName('place-next');
      if (this.pulsing) {
        this.tweens.add({ targets: next, scale: 1.16, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
  }

  /** A round button at the edge of the strip, pointing the way it leads, with a gift if one waits that way. */
  private arrow(x: number, way: 1 | -1, gift: boolean, onTap: () => void): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    g.fillStyle(C.panel, 0.95).fillCircle(0, 0, 30);
    g.lineStyle(3, C.panelEdge, 1).strokeCircle(0, 0, 30);
    g.fillStyle(0xffffff, 1).fillTriangle(-9 * way, -15, -9 * way, 15, 14 * way, 0);
    const c = this.add.container(x, GROUND_Y - 44, [g]);
    if (gift) {
      const present = this.add.graphics().setName('arrow-gift');
      this.drawGift(present, 14 * way, -30, 28);
      c.add(present);
    }
    c.setSize(76, 96);
    c.setInteractive({ useHandCursor: true });
    // Only a press that began here counts, as with button() in ui.ts.
    let pressedBy: Phaser.Input.Pointer | null = null;
    c.on('pointerdown', (p: Phaser.Input.Pointer) => (pressedBy = p));
    c.on('pointerout', (p: Phaser.Input.Pointer) => {
      if (p === pressedBy) pressedBy = null;
    });
    c.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p !== pressedBy) return;
      pressedBy = null;
      onTap();
    });
    return c;
  }

  /** A wrapped present: box, ribbon and bow. */
  private drawGift(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number): void {
    g.fillStyle(0xff8fb8, 1).fillRect(x - s / 2, y - s / 2, s, s);
    g.fillStyle(0xe56a98, 1).fillRect(x - s / 2, y - s / 2, s, s * 0.28);
    g.fillStyle(C.fuelLight, 1).fillRect(x - s * 0.1, y - s / 2, s * 0.2, s);
    g.fillRect(x - s / 2, y - s * 0.1, s, s * 0.2);
    g.fillTriangle(x, y - s / 2, x - s * 0.34, y - s * 0.84, x - s * 0.06, y - s * 0.5);
    g.fillTriangle(x, y - s / 2, x + s * 0.34, y - s * 0.84, x + s * 0.06, y - s * 0.5);
  }

  /** An earned treat: a bouncing gift the family opens together. */
  private readyGift(x: number, y: number, building: string, treat: string): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    this.drawGift(g, 0, 0, 48);
    const c = this.add.container(x, y, [g]);
    c.setSize(84, 96);
    c.setInteractive({ useHandCursor: true });
    c.setDepth(5);
    this.tweens.add({ targets: c, y: y - 12, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.on('pointerup', () => {
      sfx.chime();
      this.treatCard(building, treat);
    });
    return c;
  }

  private treatCard(building: string, treat: string): void {
    this.cardOpen = true;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const shade = this.add.rectangle(W / 2, H / 2, W, H, C.skyDeep, 0.8).setDepth(80).setInteractive();
    const card = panel(this, 192, 204, 640, 370, 1).setDepth(81);
    const gift = this.add.graphics().setDepth(82);
    this.drawGift(gift, W / 2, 278, 56);
    parts.push(shade, card, gift);
    parts.push(txt(this, W / 2, 338, `Family treat: ${building}`, 24, HEX.dim, false).setDepth(82));
    parts.push(txt(this, W / 2, 392, treat, 40, HEX.fuel).setDepth(82).setWordWrapWidth(580).setAlign('center'));
    parts.push(txt(this, W / 2, 450, 'Show this to a grown-up', 22, HEX.dim, false).setDepth(82));
    const shut = () => {
      parts.forEach((p) => p.destroy());
      this.cardClosed();
    };
    const close = button(this, W / 2, 522, 160, 60, '\u2713', shut, { size: 36 });
    close.setDepth(83);
    parts.push(close);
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
    c.on('pointerup', () => {
      // Phaser hears taps anywhere on the page, so without this the tiles under
      // the parent page would answer too. Restarting turns input back on.
      this.input.enabled = false;
      openParent(() => this.scene.restart());
    });
  }
}
