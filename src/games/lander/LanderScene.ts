import * as Phaser from 'phaser';
import { badgeNews, newBadges } from '../../core/badges';
import { gameById } from '../../core/catalog';
import { levelPath } from '../../core/levelPath';
import { currentProfile } from '../../core/profiles';
import { recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { awardStars, buildingByName, buildingsOpened, familyStars, getStars, rankFor, type StarMap } from '../../core/stars';
import { syncNow } from '../../core/sync';
import { getTreats } from '../../core/treats';
import { C, H, HEX, W, button, drawStar, homeButton, panel, starfield, txt } from '../../core/ui';
import { hush, say } from '../../core/voice';
import { closerCard, endCard, type Sample } from './endCards';
import { MISSIONS, missionByKey, missionKey } from './missions';
import { LEVER, drawLever, leverAt, onLever } from './lever';
import { NEWTONS_PER_PX, PAIR, arrow, dropPicture, forcePair, matchPicture, stageArt, stageBreaks } from './pictures';
import {
  DT,
  KEY_RATE,
  ceilingOf,
  fuelUsedFrac,
  gentleSpeed,
  initialState,
  isStuck,
  judge,
  leverByKey,
  leverLevel,
  matchLevel,
  overBudget,
  speedLook,
  speedStar,
  starsForFlight,
  step,
  tankStar,
  weight,
  type LanderState,
  type Mission,
  type SpeedLook,
  type TankStar,
} from './physics';
import { shownAt, type Shown } from './stages';
import { briefWords, endWords, flightWords, readings, type Flight, type News } from './words';
import { worldOf } from './worlds';

/**
 * Lunar Lander (ages 10-12).
 *
 * Core verb: hold to fire the engine. Thrust fights weight, and the fuel
 * tank is a fraction that only goes down. The HUD shows nothing but what the
 * player steers by, and a mission shows only the ideas it has taught (stages.ts).
 * All its words are in words.ts, and the cards after a flight in endCards.ts.
 */

const GAME = 'lander';
/** Landings per mission since the game was opened: its paper questions take turns. */
const landings = new Map<number, number>();
const ENTRY = gameById(GAME);
const GROUND_Y = 660;
const LX = W / 2;
/** From the ground to the top of the sky. Less with a lever, to leave room for the push arrow above. */
const flightPx = (m: Mission): number => (m.lever ? 420 : 500);
const GAUGE = { x: 926, y: 170, w: 44, h: 320 };

/** The speed bar moves with the lander, left of it and of its arrows. */
const SPEED_BAR = { x: LX - 150, w: 26, h: 150 };
/**
 * The bar is full at this many times the safe speed. Less with a lever, where the speed
 * changes little by little and has to be seen to.
 */
const barFull = (m: Mission): number => (m.lever ? 3 : 5);

/** Too fast, safe, and gentle in the gold of the stars. */
const LOOK: Record<SpeedLook, { fill: number; text: string }> = {
  fast: { fill: C.bad, text: HEX.bad },
  safe: { fill: C.good, text: HEX.good },
  gentle: { fill: C.fuelLight, text: HEX.fuel },
};

type Phase = 'select' | 'brief' | 'flying' | 'landing' | 'debrief';

/** The mark for "safe", around its own middle. */
function drawTick(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
  g.lineStyle(4, C.good, 1).beginPath();
  g.moveTo(-10, 0).lineTo(-3, 7).lineTo(9, -7);
  return g.strokePath();
}

export class LanderScene extends Phaser.Scene {
  private phase: Phase = 'select';
  /** Moves the picture on a brief card, with the time since it came up. */
  private cardMoves: ((ms: number) => void) | null = null;
  private cardMs = 0;
  private mission!: Mission;
  private s!: LanderState;
  private acc = 0;
  private wantBurn = false;
  /** Where the lever is, 0 to 1, whether it has been touched yet, and the finger that holds it. */
  private leverPos = 0;
  private leverTouched = false;
  private leverFinger: number | null = null;
  /** A key has brought the lever to the match, and has to be let go first. */
  private keyStopped = false;
  private leverG!: Phaser.GameObjects.Graphics;
  private keys: Phaser.Input.Keyboard.Key[] = [];
  /** Whether the push is matching the pull now, which is lit and hummed. */
  private matched = false;
  /** How far the light of the match has come up, 0 to 1. */
  private glow = 0;
  /** Whether this flight has hung high up, which the end card may have to explain. */
  private hung = false;
  private scalePx = 1;
  private childId = '';
  private stars: StarMap = {};
  private sessionStart = 0;
  private hasBurned = false;

  private world: Phaser.GameObjects.GameObject[] = [];
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private lander!: Phaser.GameObjects.Container;
  private flame!: Phaser.GameObjects.Graphics;
  private arrows!: Phaser.GameObjects.Graphics;
  private gauge!: Phaser.GameObjects.Graphics;
  private speedBar!: Phaser.GameObjects.Container;
  private speedFill!: Phaser.GameObjects.Graphics;
  /** The star for a gentle speed, beside the bar or beside the number. */
  private speedStar!: Phaser.GameObjects.Graphics;
  /** The bar's tick, beside the "safe" line of the missions with numbers. */
  private safeTick!: Phaser.GameObjects.Graphics;
  /** What the flight shows of the star targets now. */
  private targets: { speed: SpeedLook; tank: TankStar } = { speed: 'gentle', tank: 'none' };
  /** Everything to read in flight. A card hides it. */
  private hud!: Phaser.GameObjects.Container;
  private shown!: Shown;
  private ghostG!: Phaser.GameObjects.Graphics;
  private tHeight!: Phaser.GameObjects.Text;
  private tSpeed!: Phaser.GameObjects.Text;
  private tNet!: Phaser.GameObjects.Text;
  private tFuel!: Phaser.GameObjects.Text;
  private tPush!: Phaser.GameObjects.Text;
  private tPull!: Phaser.GameObjects.Text;
  private tHint!: Phaser.GameObjects.Text;

  private samples: Sample[] = [];
  private trace: number[] = [];
  private ghost: { missionId: number; trace: number[] } | null = null;
  private nextSampleAt = 0;

  constructor() {
    super('Lander');
  }

  create(): void {
    this.childId = currentProfile().id;
    this.phase = 'select';
    this.world = [];
    this.overlay = [];
    this.ghost = null;
    this.wantBurn = false;
    this.sessionStart = Date.now();

    starfield(this, 110, GROUND_Y);
    homeButton(this, () => this.goHome());

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      unlockAudio();
      if (this.phase !== 'flying' || over.length > 0) return;
      if (!this.mission.lever) this.wantBurn = true;
      else if (onLever(p.x, p.y)) {
        this.leverFinger = p.id;
        this.moveLever(leverAt(p.y));
      }
    });
    // Only a press that began on the lever, during the flight, moves it.
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id === this.leverFinger && p.isDown && this.phase === 'flying') this.moveLever(leverAt(p.y));
    });
    const release = (p: Phaser.Input.Pointer) => {
      this.wantBurn = false;
      if (p.id === this.leverFinger) this.leverFinger = null;
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    const kb = this.input.keyboard;
    if (kb) {
      const fire = (down: boolean) => () => {
        if (this.phase === 'flying') this.wantBurn = down;
      };
      kb.on('keydown-SPACE', fire(true));
      kb.on('keyup-SPACE', fire(false));
      kb.on('keydown-UP', fire(true));
      kb.on('keyup-UP', fire(false));
      this.keys = [kb.addKey('UP'), kb.addKey('DOWN')];
      kb.on('keydown-R', () => {
        if (this.phase === 'debrief') this.startBrief(this.mission, true);
      });
    }
    // A game that is put away stands still, and must not go on roaring. Back again, the next frame sounds as before.
    const away = () => this.quiet();
    this.game.events.on(Phaser.Core.Events.HIDDEN, away);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, away);
      this.quiet();
    });

    void getStars(this.childId).then((stars) => {
      this.stars = stars;
      this.showSelect();
    });
  }

  // ------------------------------------------------------------- overlays

  private clearOverlay(): void {
    // The debrief may still be naming badges when the player moves on.
    hush();
    this.overlay.forEach((o) => o.destroy());
    this.overlay = [];
    this.cardMoves = null;
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T, depth = 70): T {
    (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(depth);
    this.overlay.push(o);
    return o;
  }

  /** Before a card: nothing of the flight is cut off behind it, and the rest is dimmed. The home button stays above, and works. */
  private clearStage(): void {
    this.clearOverlay();
    this.hud.setVisible(false);
    this.lander.setVisible(false);
    this.ghostG.clear();
    this.keep(this.add.rectangle(W / 2, H / 2, W, H, C.skyDeep, 0.8), 45);
  }

  private starsOn(m: Mission): number {
    return this.stars[missionKey(m)] ?? 0;
  }

  private showSelect(): void {
    this.phase = 'select';
    this.clearWorld();
    this.clearOverlay();
    const path = levelPath(this, ENTRY, this.stars, (i) => this.startBrief(missionByKey(ENTRY.levels[i].key), false), stageBreaks);
    stageArt(this, path);
    this.keep(path);
  }

  private startBrief(m: Mission, retry: boolean): void {
    this.setupMission(m);
    // Fast retry: no card, straight back into the seat.
    if (retry) return this.fly();
    this.phase = 'brief';
    this.clearStage();
    const words = briefWords(m);
    const h = words.worlds.length > 0 || m.lever ? 590 : words.facts.length > 0 ? 440 : 350;
    const top = (H - h) / 2;
    const write = (y: number, s: string, size: number, color: string, bold = false) =>
      this.keep(txt(this, W / 2, top + y, s, size, color, bold).setWordWrapWidth(660).setAlign('center'), 71);
    this.keep(panel(this, 142, top, 740, h, 1));
    write(54, words.title, 24, HEX.dim);
    const picture =
      words.worlds.length > 0
        ? dropPicture(this, top + 90, words.worlds, m.body)
        : m.lever
          ? matchPicture(this, top + 84, matchLevel(m), weight(m), m.v0 < -m.safeSpeed)
          : null;
    if (picture) {
      this.keep(picture.art, 72);
      this.cardMoves = picture.move;
      this.cardMs = 0;
      picture.move(0);
      write(m.lever ? 400 : 436, words.goal, 26, HEX.ink, true);
      write(456, words.hint, 20, HEX.fuel);
    } else {
      write(118, words.goal, this.shown.numbers ? 26 : 32, HEX.ink, true);
      write(184, words.hint, 24, HEX.ink);
      words.facts.forEach((fact, i) => write(248 + i * 36, fact, 21, HEX.fuel));
    }
    this.keep(button(this, W / 2, top + h - 68, 240, 72, 'Launch', () => this.fly()), 72);
  }

  private fly(): void {
    this.clearOverlay();
    this.hud.setVisible(true);
    this.lander.setVisible(true);
    this.phase = 'flying';
  }

  // ---------------------------------------------------------------- world

  private clearWorld(): void {
    this.world.forEach((o) => o.destroy());
    this.world = [];
  }

  private own<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.world.push(o);
    return o;
  }

  private setupMission(m: Mission): void {
    this.quiet();
    this.clearWorld();
    this.mission = m;
    this.shown = shownAt(m.stage);
    this.s = initialState(m);
    this.acc = 0;
    this.wantBurn = false;
    this.hasBurned = false;
    this.leverPos = 0;
    this.leverTouched = false;
    this.leverFinger = null;
    this.keyStopped = false;
    this.matched = false;
    this.glow = 0;
    this.hung = false;
    this.samples = [{ t: 0, v: m.v0, burning: false }];
    this.trace = [m.h0];
    this.nextSampleAt = 0.1;
    this.scalePx = flightPx(m) / ceilingOf(m);

    const world = worldOf(m.body);
    // Each world has its own sky, over the stars where there is air, and its own ground.
    if (world.sky !== null) this.own(this.add.rectangle(W / 2, GROUND_Y / 2, W, GROUND_Y, world.sky));
    const ground = this.own(this.add.graphics());
    ground.fillStyle(world.ground, 1).fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ground.fillStyle(world.groundDark, 1);
    ground.fillEllipse(180, GROUND_Y + 50, 110, 30);
    ground.fillEllipse(820, GROUND_Y + 64, 150, 36);
    ground.fillStyle(C.fresh, 1).fillRect(LX - 70, GROUND_Y - 6, 140, 8);

    this.ghostG = this.own(this.add.graphics());
    this.drawHud(m);

    // The lander: feet at local y = 0.
    const g = this.add.graphics();
    g.lineStyle(5, C.hullDark, 1);
    g.lineBetween(-22, -24, -38, -3);
    g.lineBetween(22, -24, 38, -3);
    g.lineBetween(-46, -2, -30, -2);
    g.lineBetween(30, -2, 46, -2);
    g.fillStyle(C.hullDark, 1).fillRect(-10, -24, 20, 9);
    g.fillStyle(C.hull, 1).fillRoundedRect(-30, -64, 60, 42, 10);
    g.fillStyle(0x6cc3ff, 1).fillCircle(0, -44, 10);
    if (m.mass > 1000) {
      g.fillStyle(C.fuelDark, 1).fillRect(-22, -88, 44, 24);
      g.fillStyle(C.fuel, 1).fillRect(-19, -85, 38, 18);
    }
    this.flame = this.add.graphics();
    this.flame.fillStyle(C.fuel, 1).fillTriangle(-9, -15, 9, -15, 0, 26);
    this.flame.fillStyle(0xffffff, 0.9).fillTriangle(-4, -15, 4, -15, 0, 4);
    this.flame.setVisible(false);
    this.lander = this.own(this.add.container(LX, 0, [this.flame, g]));
    this.lander.setDepth(20);

    this.render();
  }

  /** Only what the pilot steers by, and as much of it as the mission's stage has taught. */
  private drawHud(m: Mission): void {
    const words = flightWords(m);
    const hud = this.own(this.add.container(0, 0));
    this.hud = hud;
    const put = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      hud.add(o);
      return o;
    };
    const label = (x: number, y: number, s: string, size = 18, color: string = HEX.dim) =>
      put(txt(this, x, y, s, size, color, false));

    label(98, 36, words.mission).setOrigin(0, 0.5);
    put(txt(this, 98, 62, words.name, 22).setOrigin(0, 0.5));
    this.tHint = label(W / 2, GROUND_Y + 60, words.controls, 22, HEX.ink);

    if (this.shown.numbers) {
      put(panel(this, 24, 120, 240, 214, 0.8));
      label(44, 148, words.height).setOrigin(0, 0.5);
      label(44, 234, words.speed).setOrigin(0, 0.5);
      const safe = label(44, 310, words.safe).setOrigin(0, 0.5);
      this.safeTick = put(drawTick(this.add.graphics())).setPosition(safe.x + safe.width + 18, safe.y);
    }
    this.tHeight = put(txt(this, 44, 186, '', 40).setOrigin(0, 0.5));
    this.tSpeed = put(txt(this, 44, 272, '', 40).setOrigin(0, 0.5));
    this.tNet = label(24, 368, '', 20).setOrigin(0, 0.5);
    this.speedBar = put(this.makeSpeedBar(m, words.speed)).setVisible(!this.shown.numbers);
    if (this.shown.numbers) this.speedStar = put(this.add.graphics());

    label(GAUGE.x + GAUGE.w / 2, GAUGE.y - 26, words.fuel, 18, HEX.ink);
    this.gauge = put(this.add.graphics());
    this.tFuel = put(txt(this, GAUGE.x + GAUGE.w / 2, GAUGE.y + GAUGE.h + 30, '', 30, HEX.fuel));
    label(GAUGE.x + GAUGE.w / 2, GAUGE.y + GAUGE.h + 62, words.left);
    if (m.fuelLimit !== undefined) {
      const y = GAUGE.y + GAUGE.h * m.fuelLimit;
      const mark = put(this.add.graphics());
      mark.lineStyle(3, C.bad, 1).lineBetween(GAUGE.x - 14, y, GAUGE.x + GAUGE.w + 6, y);
      label(GAUGE.x - 20, y, words.keep, 18, HEX.bad).setOrigin(1, 0.5);
    }

    if (m.lever) this.leverG = put(this.add.graphics());
    this.arrows = put(this.add.graphics());
    // With a lever the two arrows stand side by side, and both names are to the right of them.
    this.tPush = label(0, 0, words.push, 18, HEX.good).setOrigin(m.lever ? 0 : 1, 0.5);
    this.tPull = label(0, 0, words.pull, 18, '#ffb39f').setOrigin(0, 0.5);
  }

  /**
   * Speed as a colour and a length, for missions that have no numbers yet.
   * So that it does not depend on the colour, each target has a line across its top
   * and a mark beside it: a tick for the safe part, a star for the gentle part.
   */
  private makeSpeedBar(m: Mission, name: string): Phaser.GameObjects.Container {
    const { x, w, h } = SPEED_BAR;
    const safe = h / barFull(m);
    const gentle = (safe * gentleSpeed(m)) / m.safeSpeed;
    const back = this.add.graphics();
    back.fillStyle(C.slot, 1).fillRect(-w / 2, -h, w, h);
    back.fillStyle(C.freshDark, 1).fillRect(-w / 2, -safe, w, safe);
    back.fillStyle(C.fuelDark, 1).fillRect(-w / 2, -gentle, w, gentle);
    this.speedFill = this.add.graphics();
    const front = this.add.graphics();
    front.lineStyle(3, C.hull, 1).strokeRect(-w / 2, -h, w, h);
    front.lineBetween(-w / 2 - 8, -safe, w / 2 + 8, -safe);
    const tick = drawTick(this.add.graphics()).setPosition(-w / 2 - 18, -safe / 2);
    // A dark line under the gold one, so that it shows on the green fill too.
    front.lineStyle(2, C.skyDeep, 1).lineBetween(-w / 2, -gentle + 2, w / 2, -gentle + 2);
    front.lineStyle(2, C.fuelLight, 1).lineBetween(-w / 2, -gentle, w / 2 + 8, -gentle);
    const parts: Phaser.GameObjects.GameObject[] = [back, this.speedFill, front, tick, txt(this, 0, -h - 16, name, 18, HEX.ink, false)];
    if (!this.shown.numbers) {
      this.speedStar = this.add.graphics().setPosition(w / 2 + 19, -gentle / 2);
      parts.push(this.speedStar);
    }
    return this.add.container(x, 0, parts);
  }

  // ----------------------------------------------------------------- loop

  update(_time: number, delta: number): void {
    if (this.phase === 'brief') this.cardMoves?.((this.cardMs += delta));
    if (this.phase !== 'flying') return;
    this.acc += Math.min(delta, 100) / 1000;
    const wasBurning = this.s.burning;
    const m = this.mission;
    if (m.lever) {
      const [up, down] = this.keys;
      const push = (up?.isDown ? 1 : 0) - (down?.isDown ? 1 : 0);
      if (push === 0) this.keyStopped = false;
      else if (!this.keyStopped) {
        const to = leverByKey(m, this.leverPos, (push * KEY_RATE * Math.min(delta, 100)) / 1000);
        this.keyStopped = to.stop;
        this.moveLever(to.at);
      }
      // The lander waits for the lever: nothing falls while the child is still finding it.
      if (!this.leverTouched) {
        this.acc = 0;
        this.render();
        return;
      }
    }
    while (this.acc >= DT && !this.s.landed) {
      // Asked at every step, so that a finger, or a pilot in a test, is heard at once.
      this.s = step(this.s, m.lever ? leverLevel(m, this.leverPos) : this.wantBurn ? 1 : 0, m);
      this.acc -= DT;
      this.hung ||= isStuck(this.s);
      if (this.s.t >= this.nextSampleAt) {
        this.samples.push({ t: this.s.t, v: this.s.v, burning: this.s.burning });
        this.trace.push(this.s.h);
        this.nextSampleAt += 0.1;
      }
    }
    if (this.s.burning) sfx.thrustOn(this.s.level);
    if (this.s.burning && !wasBurning && !this.hasBurned) {
      this.hasBurned = true;
      this.tweens.add({ targets: this.tHint, alpha: 0, duration: 400 });
    }
    if (!this.s.burning && wasBurning) sfx.thrustOff();
    // Matched, but hanging high up, is not landing: the light and the hum go.
    const matched = Boolean(m.lever) && this.s.burning && this.s.level === matchLevel(m) && !isStuck(this.s);
    if (matched && !this.matched) sfx.humOn();
    if (!matched && this.matched) sfx.humOff();
    this.matched = matched;
    this.glow = Math.max(0, Math.min(1, this.glow + (matched ? delta : -delta) / 400));
    this.render();
    if (this.s.landed) this.touchdown();
  }

  private moveLever(to: number): void {
    this.leverPos = Math.max(0, Math.min(1, to));
    this.leverTouched = true;
  }

  /** The engine and the hum, both off. */
  private quiet(): void {
    sfx.thrustOff();
    sfx.humOff();
    this.matched = false;
  }

  private render(): void {
    const m = this.mission;
    const s = this.s;
    const y = GROUND_Y - s.h * this.scalePx;
    this.lander.y = y;
    this.flame.setVisible(s.burning);
    if (s.burning) this.flame.setScale(1, (0.8 + Math.random() * 0.5) * (0.4 + 0.6 * s.level));

    const now = readings(m, s);
    const speed = Math.abs(s.v);
    const used = fuelUsedFrac(m, s);
    this.targets = { speed: speedLook(m, speed), tank: tankStar(m, this.starsOn(m), used) };
    const look = LOOK[this.targets.speed];
    this.tHeight.setText(now.height);
    this.tSpeed.setText(now.speed).setColor(look.text);
    const stuck = Boolean(m.lever) && isStuck(s);
    this.speedStar.clear();
    const [sx, sy, sr] = this.shown.numbers ? [228, this.tSpeed.y, 14] : [0, 0, 10];
    // No star for hanging still: it is not a way of touching down.
    drawStar(this.speedStar, sx, sy, sr, speedStar(m, speed, used) && !stuck, C.hullDark);
    if (this.shown.numbers) this.safeTick.setVisible(this.targets.speed !== 'fast');
    this.tNet.setText(now.net);
    const { w, h } = SPEED_BAR;
    const filled = h * Math.min(1, speed / (m.safeSpeed * barFull(m)));
    this.speedFill.clear().fillStyle(look.fill, 1).fillRect(-w / 2, -filled, w, filled);
    // Level with the lander, but never off the top of the screen.
    this.speedBar.y = Math.max(y, h + 34);

    // Force arrows, to scale: the pull always, the push only while the engine burns.
    const cy = y - 42;
    const a = this.arrows;
    a.clear();
    if (m.lever) {
      // The handle sits where the level is: close to the pull it clicks into place.
      // Before the first touch the lever asks to be moved. Hanging, it asks to be moved down.
      const bob = this.leverTouched && !stuck ? null : 5 + 5 * Math.sin(this.time.now / 180);
      this.leverG.clear();
      drawLever(this.leverG, LEVER, leverLevel(m, this.leverPos), bob, 1, stuck);
      const pull = weight(m) / NEWTONS_PER_PX;
      const push = (s.level * m.thrust) / NEWTONS_PER_PX;
      const beat = stuck ? 0.5 + 0.5 * Math.sin(this.time.now / 220) : null;
      forcePair(a, LX, cy, pull, push, this.glow * (0.4 + 0.12 * Math.sin(this.time.now / 160)), beat);
      this.tPull.setPosition(LX + PAIR.to + 12, cy + pull / 2);
      this.tPush.setVisible(s.burning).setPosition(LX + PAIR.to + 12, cy - Math.max(12, push / 2));
      this.drawFuel(m, used, now.fuel);
      return;
    }
    if (this.shown.pull) {
      const len = weight(m) / NEWTONS_PER_PX;
      // Earth's pull is long: near the ground it starts higher, so that its tip stays on the screen.
      const from = Math.min(cy, H - 10 - len);
      arrow(a, LX + 70, from, -len, C.weight);
      this.tPull.setPosition(LX + 90, from + len / 2);
    }
    const pushing = this.shown.push && s.burning;
    this.tPush.setVisible(pushing);
    if (pushing) {
      const len = m.thrust / NEWTONS_PER_PX;
      arrow(a, LX - 70, cy, len, C.thrust);
      this.tPush.setPosition(LX - 90, cy - len / 2);
    }

    this.drawFuel(m, used, now.fuel);
  }

  /** The fuel gauge, and the ghost of the try before. */
  private drawFuel(m: Mission, used: number, fraction: string): void {
    const s = this.s;
    // Fuel gauge, marked in eighths where the mission is about a fraction.
    const left = s.fuel / m.tank;
    const gq = this.gauge;
    gq.clear();
    gq.fillStyle(C.slot, 1).fillRect(GAUGE.x, GAUGE.y, GAUGE.w, GAUGE.h);
    gq.fillStyle(overBudget(m, used) ? C.bad : C.fuel, 1).fillRect(GAUGE.x, GAUGE.y + GAUGE.h * (1 - left), GAUGE.w, GAUGE.h * left);
    gq.lineStyle(2, C.hull, 0.7);
    for (let i = 1; i < 8 && m.fuelLimit !== undefined; i++) {
      const ty = GAUGE.y + (GAUGE.h * i) / 8;
      gq.lineBetween(GAUGE.x, ty, GAUGE.x + (i % 2 === 0 ? 20 : 12), ty);
    }
    gq.lineStyle(3, C.hull, 1).strokeRect(GAUGE.x, GAUGE.y, GAUGE.w, GAUGE.h);
    // The third star, where the fuel has to stay above. It sits on a dark disc to show against the fuel.
    if (this.targets.tank !== 'none') {
      const x = GAUGE.x + GAUGE.w / 2;
      const y = GAUGE.y + GAUGE.h * m.par;
      gq.fillStyle(C.slot, 1).fillCircle(x, y, 16);
      drawStar(gq, x, y, 13, this.targets.tank === 'lit', C.hullDark);
    }
    this.tFuel.setText(fraction);

    // Ghost of the previous try on this mission, at the same moment in time.
    this.ghostG.clear();
    if (this.ghost && this.ghost.missionId === m.id && this.phase === 'flying') {
      const i = Math.min(Math.floor(s.t / 0.1), this.ghost.trace.length - 1);
      const gy = GROUND_Y - this.ghost.trace[i] * this.scalePx;
      this.ghostG.lineStyle(3, 0xffffff, 0.28).strokeRoundedRect(LX - 30, gy - 64, 60, 42, 10);
      this.ghostG.lineBetween(LX - 38, gy - 3, LX - 22, gy - 24);
      this.ghostG.lineBetween(LX + 38, gy - 3, LX + 22, gy - 24);
    }
  }

  // ------------------------------------------------------------ touchdown

  private touchdown(): void {
    this.phase = 'landing';
    this.wantBurn = false;
    this.leverFinger = null;
    this.quiet();
    const m = this.mission;
    const speed = Math.abs(this.s.v);
    const used = fuelUsedFrac(m, this.s);
    const outcome = judge(m, speed, used);
    this.samples.push({ t: this.s.t, v: this.s.v, burning: false });
    this.trace.push(0);
    this.ghost = { missionId: m.id, trace: [...this.trace] };
    this.flame.setVisible(false);
    this.arrows.clear();
    this.tPush.setVisible(false);
    this.tPull.setVisible(false);

    const stars = starsForFlight(m, outcome, speed, used);
    const turn = landings.get(m.id) ?? 0;
    if (outcome === 'landed') landings.set(m.id, turn + 1);
    const flight: Flight = { mission: m, outcome, speed, used, stars, turn, hung: this.hung };
    const news = this.award(m, stars);
    const logged = recordAttempt({
      childId: this.childId,
      skillId: m.skillId,
      itemKey: `lander:m${m.id}`,
      difficulty: m.difficulty,
      correct: outcome === 'landed',
      firstTry: true,
      responseMs: this.s.t * 1000,
      gameId: GAME,
    });
    void Promise.all([news, logged]).then(syncNow);

    if (outcome === 'crash') {
      sfx.crash();
      this.cameras.main.shake(500, 0.012);
      this.lander.setVisible(false);
      const bits = this.own(
        this.add.particles(LX, GROUND_Y - 20, 'spark', {
          speed: { min: 120, max: 420 },
          angle: { min: 200, max: 340 },
          gravityY: 500,
          lifespan: 1100,
          scale: { start: 1.8, end: 0.4 },
          tint: [C.hull, C.hullDark, C.fuel, C.accent],
          emitting: false,
        }),
      );
      bits.explode(40);
    } else {
      sfx.touchdown();
      if (outcome === 'landed') sfx.chime();
      const dust = this.own(
        this.add.particles(LX, GROUND_Y - 4, 'spark', {
          speedX: { min: -160, max: 160 },
          speedY: { min: -60, max: -10 },
          lifespan: 700,
          scale: { start: 1.2, end: 0 },
          tint: 0xc9cde0,
          emitting: false,
        }),
      );
      dust.explode(24);
    }
    this.time.delayedCall(outcome === 'crash' ? 1000 : 700, () => {
      void news.then((n) => this.showEnd(flight, n, true));
    });
  }

  /** Bank the stars; report new badges, and a new rank or a new building, if any. */
  private async award(m: Mission, earned: number): Promise<News> {
    if (earned === 0) return { badges: [], rankUp: null, opened: null, treat: false };
    const familyBefore = await familyStars();
    const award = await awardStars(this.childId, missionKey(m), earned);
    this.stars = award.map;
    const badges = newBadges(award.before, award.map);
    const before = rankFor(award.total - award.gained);
    const after = rankFor(award.total);
    const [opened] = buildingsOpened(familyBefore, familyBefore + award.gained);
    const id = opened ? buildingByName(opened)?.id : undefined;
    return {
      badges,
      rankUp: after.index > before.index ? after.name : null,
      opened: opened ?? null,
      treat: Boolean(id && (await getTreats())[id]?.text),
    };
  }

  /** The end card. `fresh` the first time, and not when it comes back from "Look closer". */
  private showEnd(flight: Flight, news: News, fresh: boolean): void {
    this.phase = 'debrief';
    this.clearStage();
    const m = flight.mission;
    const next = flight.outcome === 'landed' ? MISSIONS[MISSIONS.indexOf(m) + 1] : undefined;
    this.keep(
      endCard(this, {
        flight,
        words: endWords(flight, news, Date.now() - this.sessionStart > 15 * 60 * 1000),
        badges: news.badges,
        fresh,
        onRetry: () => this.startBrief(m, true),
        onNext: next ? () => this.startBrief(next, false) : null,
        onMissions: () => this.showSelect(),
        onCloser: () => this.showCloser(flight, news),
      }),
    );
    if (fresh && news.badges.length > 0) say(...badgeNews(news.badges));
  }

  private showCloser(flight: Flight, news: News): void {
    this.clearStage();
    this.keep(closerCard(this, flight, this.samples, () => this.showEnd(flight, news, false)));
  }

  private goHome(): void {
    hush();
    this.quiet();
    this.scene.start('Hub');
  }
}
