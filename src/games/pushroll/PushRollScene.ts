import * as Phaser from 'phaser';
import { gameById } from '../../core/catalog';
import type { LevelEnd } from '../../core/endLines';
import { bankStars } from '../../core/levelEnd';
import { levelPath } from '../../core/levelPath';
import { currentProfile } from '../../core/profiles';
import { getSkillState, recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { getStars } from '../../core/stars';
import { starsScreen } from '../../core/starsScreen';
import { syncNow } from '../../core/sync';
import { C, HEX, W, drawStar, fingerAt, homeButton, txt } from '../../core/ui';
import { hush, say } from '../../core/voice';
import {
  CART_SCALE,
  GROUND_Y,
  POST_PX,
  START_X,
  buildBale,
  buildCart,
  buildPad,
  cartPose,
  clickDot,
  drawMark,
  drawPusher,
  drawStartPlace,
  drawTrack,
  glint,
  horizon,
  plateX,
  pullAxis,
  screenX,
  sky,
  type CartArt,
  type PadArt,
} from './art';
import {
  PUSHROLL_LEVELS,
  isRated,
  levelStars,
  nextClicks,
  onPad,
  padStars,
  pickPads,
  solvingClicks,
  type Pad,
  type PushRollLevel,
} from './levels';
import { START_LINES } from './lines';
import { CLICKS, DT, groundAt, groundSpans, release, step, type Cart } from './physics';

/**
 * Push and Roll (ages 7-10).
 *
 * Core verb: pull the cart back, or up the ramp, and let go, so that it stops on the pad.
 * The pull is the push: twice as long goes twice as far. There is no fail state. A cart that
 * misses rolls back by itself and leaves a ghost where it stopped, to do better than.
 * The physics is in physics.ts, the levels in levels.ts and the drawing in art.ts.
 */

const GAME = 'push-roll';
const ENTRY = gameById(GAME);
/** A press here takes hold of the cart: the whole left side of the track. */
const GRIP = { right: 350, top: 220 };
/** A finger that has moved less than this along the pull has not pulled. */
const SLACK = 12;
/** How far behind the middle of the cart its back wheels are. */
const BACK_WHEEL = 19 * CART_SCALE;

type Phase = 'select' | 'arriving' | 'ready' | 'rolling' | 'stopped' | 'landed' | 'end';

interface Grab {
  pointerId: number;
  /** Where the finger came down, and where it is now. */
  x: number;
  y: number;
  toX: number;
  toY: number;
  /** Whether it has gone along the pull. Until then, another finger may take its place. */
  moved: boolean;
}

export class PushRollScene extends Phaser.Scene {
  private childId = '';
  private avatar = 0;
  private visit = 0;
  private phase: Phase = 'select';
  private levelKey = '';
  private level!: PushRollLevel;
  private pads: Pad[] = [];
  private padIndex = 0;
  private tries = 0;
  private padScores: number[] = [];
  private clicks = 0;
  private grab: Grab | null = null;
  private cart!: Cart;
  private acc = 0;
  private readyAt = 0;
  /** The pull of the last try on this pad, marked beside the dots. 0 before the first. */
  private lastClicks = 0;
  private firstEver = false;

  private art!: CartArt;
  private pad: PadArt | null = null;
  private track: Phaser.GameObjects.Container | null = null;
  private bale!: Phaser.GameObjects.Container;
  private pusher!: Phaser.GameObjects.Graphics;
  private mark!: Phaser.GameObjects.Graphics;
  /** One particle emitter for each colour of grit, made when first needed. */
  private grit = new Map<number, Phaser.GameObjects.Particles.ParticleEmitter>();
  private dots!: Phaser.GameObjects.Graphics;
  private trail!: Phaser.GameObjects.Graphics;
  private pips!: Phaser.GameObjects.Graphics;
  private ghost: Phaser.GameObjects.Container | null = null;
  private cue!: Phaser.GameObjects.Container;
  private finger: Phaser.GameObjects.Arc | null = null;

  constructor() {
    super('PushRoll');
  }

  private get ramp(): boolean {
    return this.level.start === 'ramp';
  }

  create(): void {
    const profile = currentProfile();
    this.childId = profile.id;
    this.avatar = profile.avatar;
    this.phase = 'select';
    this.padIndex = 0;
    this.padScores = [];
    this.grab = null;
    this.pad = null;
    this.track = null;
    this.ghost = null;
    this.finger = null;
    this.grit.clear();

    sky(this);
    homeButton(this, () => this.goHome());
    this.input.once('pointerdown', unlockAudio);
    // A hidden game rolls silently. The next frame brings the sound back.
    this.game.events.on(Phaser.Core.Events.HIDDEN, sfx.rollOff);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, sfx.rollOff);
      sfx.rollOff();
    });

    // Two fingers on a button start the scene twice in one frame: only the newest may draw the path.
    const visit = ++this.visit;
    void getStars(this.childId).then((stars) => {
      if (visit !== this.visit || !this.scene.isActive()) return;
      levelPath(this, ENTRY, stars, (index) => this.startLevel(index));
    });
  }

  // ---------------------------------------------------------------- level

  private startLevel(index: number): void {
    this.levelKey = ENTRY.levels[index].key;
    this.level = PUSHROLL_LEVELS[this.levelKey];
    this.pads = pickPads(this.level);
    this.phase = 'arriving';

    horizon(this);
    drawStartPlace(this.add.graphics().setDepth(3), this.ramp);
    this.dots = this.add.graphics().setDepth(4);
    this.pusher = this.add.graphics().setDepth(5);
    this.mark = drawMark(this.add.graphics()).setDepth(11).setVisible(false).setName('mark');
    this.trail = this.add.graphics().setDepth(6);
    this.bale = buildBale(this).setDepth(12);
    this.pips = this.add.graphics().setDepth(40);
    this.buildCue();

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    void getSkillState(this.childId, this.level.skillId).then((s) => (this.firstEver = s.attempts === 0));
    say(START_LINES[this.levelKey]);
    this.startPad();
  }

  /** The next pad: new ground if it has any, the pad drops in, and the cart is ready at the start. */
  private startPad(): void {
    const pad = this.pads[this.padIndex];
    this.phase = 'arriving';
    this.grab = null;
    this.mark.setVisible(false);
    this.tries = 0;
    this.clicks = 0;
    this.lastClicks = 0;
    this.trail.clear();
    this.ghost?.destroy();
    this.ghost = null;

    const old = this.track;
    this.track = drawTrack(this, pad.track.zones, this.level.metres);
    if (old) {
      this.track.setAlpha(0);
      this.tweens.add({ targets: this.track, alpha: 1, duration: 350, onComplete: () => old.destroy() });
      this.track.setDepth(2.5);
    }

    this.pad?.c.destroy();
    this.pad = buildPad(this, pad.distance);
    this.pad.c.setDepth(8).setY(GROUND_Y - 500);
    this.tweens.add({ targets: this.pad.c, y: GROUND_Y, duration: 550, ease: 'Bounce.easeOut' });
    this.time.delayedCall(360, () => sfx.thud());

    this.art?.c.destroy();
    this.art = buildCart(this, this.avatar, pad.mass > 1);
    this.art.c.setDepth(10);
    this.art.crates.forEach((crate, i) => {
      const y = crate.y;
      crate.y -= 260;
      this.tweens.add({ targets: crate, y, duration: 420, delay: 250 + i * 180, ease: 'Quad.easeIn', onComplete: () => sfx.thud() });
    });
    this.cart = release(0, pad.mass);
    this.place();
    this.drawDots();
    this.drawPips();
    this.time.delayedCall(700, () => this.ready());
  }

  private ready(): void {
    this.phase = 'ready';
    this.readyAt = this.time.now;
    this.cue.setVisible(true);
    // A finger that came down while the cart was rolling back takes hold now.
    if (this.grab) this.takeHold();
    else if (this.firstEver && this.padIndex === 0 && this.tries === 0) this.fingerHint();
  }

  // ------------------------------------------------------------------ pull

  private onDown(p: Phaser.Input.Pointer): void {
    unlockAudio();
    const { x, y } = fingerAt(p);
    // Also while the cart rolls back: the press is kept for when it is there.
    if ((this.phase !== 'ready' && this.phase !== 'stopped') || x > GRIP.right || y < GRIP.top) return;
    // A finger that is pulling keeps the cart. One that only rests, such as a thumb on the edge, gives way.
    if (this.grab?.moved) return;
    this.grab = { pointerId: p.id, x, y, toX: x, toY: y, moved: false };
    if (this.phase === 'ready') this.takeHold();
  }

  private takeHold(): void {
    this.dropFinger();
    sfx.pick();
    this.art.c.setScale(CART_SCALE * 1.06);
    this.pull();
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const grab = this.grab;
    if (!grab || p.id !== grab.pointerId) return;
    const { x, y } = fingerAt(p);
    grab.toX = x;
    grab.toY = y;
    grab.moved ||= this.along(x, y) - this.along(grab.x, grab.y) > SLACK;
    if (this.phase === 'ready') this.pull();
  }

  /** How far along the pull a point is, from where the cart waits. */
  private along(x: number, y: number): number {
    const axis = pullAxis(this.ramp);
    return (x - START_X) * axis.x + (y - (GROUND_Y - 20)) * axis.y;
  }

  private pull(): void {
    const grab = this.grab!;
    if (!grab.moved) return;
    // Taken hold of at the cart or ahead of it, the pull is how far the finger then goes. Taken
    // hold of behind it, the cart comes to the finger.
    const pulled = this.along(grab.toX, grab.toY) - Math.min(0, this.along(grab.x, grab.y));
    this.setClicks(nextClicks(this.clicks, pulled / pullAxis(this.ramp).click));
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const grab = this.grab;
    if (!grab || p.id !== grab.pointerId) return;
    this.grab = null;
    if (this.phase !== 'ready') return;
    this.art.c.setScale(CART_SCALE);
    // The system took the touch away: nobody let go, so nothing is launched.
    if (p.wasCanceled) this.rest();
    else if (this.clicks > 0) this.letGo();
  }

  /** The cart at the start line, not pulled. */
  private rest(): void {
    this.clicks = 0;
    this.cart = release(0, this.cart.mass);
    this.place();
    this.drawDots();
    this.cue.setVisible(this.phase === 'ready');
  }

  private setClicks(clicks: number): void {
    if (clicks === this.clicks) return;
    this.clicks = clicks;
    sfx.snap(clicks);
    this.cart = release(clicks, this.cart.mass);
    this.place();
    this.drawDots();
    this.cue.setVisible(clicks === 0);
  }

  private letGo(): void {
    this.phase = 'rolling';
    this.tries += 1;
    this.acc = 0;
    this.lastClicks = this.clicks;
    this.trail.clear();
    this.mark.setVisible(false);
    this.cue.setVisible(false);
    this.cart = release(this.clicks, this.cart.mass);
    if (this.ramp) {
      sfx.pick();
    } else {
      sfx.puff();
      this.puff(plateX(screenX(this.cart.x)));
    }
    // The rider is pressed back by the start, less with a heavy load.
    if (this.art.rider) this.tweens.add({ targets: this.art.rider, angle: -16 / this.cart.mass, duration: 140, yoyo: true, hold: 120 });
  }

  // ------------------------------------------------------------------ roll

  update(_time: number, delta: number): void {
    if (this.phase !== 'rolling') return;
    this.acc += Math.min(delta, 100) / 1000;
    const from = this.cart.x;
    const track = this.pads[this.padIndex].track;
    while (this.acc >= DT && !this.cart.stopped) {
      this.cart = step(this.cart, track);
      this.acc -= DT;
    }
    this.turnWheels(this.cart.x - from);
    this.place();
    this.wheelMarks(from, this.cart.x);
    this.rollSound();
    if (this.cart.stopped) this.stop();
  }

  private turnWheels(posts: number): void {
    const turn = (posts * POST_PX) / (12 * CART_SCALE);
    this.art.wheels.forEach((w) => ((w.list[0] as Phaser.GameObjects.Graphics).rotation += turn));
  }

  /** The cart, and the pusher behind it, where the physics has them. */
  private place(): void {
    const { x, y, angle } = cartPose(this.cart.x, this.ramp);
    this.art.c.setPosition(x, y).setRotation(angle);
    if (this.ramp) this.pusher.clear();
    else drawPusher(this.pusher, x);
  }

  /** Each ground has its own sound. */
  private rollSound(): void {
    const { x, v, stopped } = this.cart;
    if (!stopped && x >= 0) sfx.roll(groundAt(this.pads[this.padIndex].track, x), v / 7);
  }

  /** What the back wheels leave, each ground its own mark, from where that ground starts. */
  private wheelMarks(from: number, to: number): void {
    const back = BACK_WHEEL / POST_PX;
    for (const span of groundSpans(this.pads[this.padIndex].track, Math.max(0, from - back), to - back)) {
      const left = screenX(span.from);
      const w = screenX(span.to) - left;
      if (span.ground === 'sand') {
        // Two ruts, and grains thrown up.
        this.trail.fillStyle(0x8a6230, 1).fillRect(left, GROUND_Y + 2, w + 1, 4);
        this.trail.fillStyle(0x8a6230, 0.8).fillRect(left, GROUND_Y + 11, w + 1, 4);
        this.spray(left + w - 8, 0xe8c478, 2);
      } else if (span.ground === 'grass') {
        this.trail.fillStyle(0x236339, 0.8).fillRect(left, GROUND_Y + 5, w + 1, 3);
        if (Math.random() < 0.35) this.spray(left + w - 8, 0x9be36b, 1);
      } else {
        this.trail.fillStyle(0xffffff, 0.9).fillRect(left, GROUND_Y + 2, w + 1, 2);
        if (Math.random() < 0.18) glint(this.trail, left + w - 12, GROUND_Y - 4 - Math.random() * 12, 7);
      }
    }
  }

  private spray(x: number, tint: number, count: number): void {
    let bits = this.grit.get(tint);
    if (!bits) {
      bits = this.add
        .particles(0, 0, 'spark', {
          speedX: { min: -130, max: -30 },
          speedY: { min: -150, max: -50 },
          gravityY: 600,
          lifespan: 420,
          scale: { start: 0.8, end: 0.2 },
          tint,
          emitting: false,
        })
        .setDepth(11);
      this.grit.set(tint, bits);
    }
    bits.explode(count, x, GROUND_Y - 2);
  }

  /** The air that leaves the pusher as it is let go: a few round clouds that swell and fade. */
  private puff(plate: number): void {
    const x = (13 + plate) / 2;
    for (const [dx, dy, r] of [
      [-6, -26, 11],
      [16, -40, 9],
      [-22, -8, 9],
      [6, -54, 7],
      [-14, -44, 6],
    ]) {
      const cloud = this.add.circle(x, GROUND_Y - 26, r, 0xdff2ff, 0.85).setDepth(11).setName('puff');
      this.tweens.add({
        targets: cloud,
        x: x + dx * 2,
        y: GROUND_Y - 26 + dy,
        scale: 2,
        alpha: 0,
        duration: 500,
        ease: 'Quad.easeOut',
        onComplete: () => cloud.destroy(),
      });
    }
  }

  // ---------------------------------------------------------------- landing

  private stop(): void {
    sfx.rollOff();
    const pad = this.pads[this.padIndex];
    const landed = onPad(pad, this.cart.x);
    void recordAttempt({
      childId: this.childId,
      skillId: this.level.skillId,
      itemKey: this.levelKey,
      difficulty: this.level.difficulty,
      correct: landed,
      firstTry: isRated(this.tries, landed),
      responseMs: this.time.now - this.readyAt,
      gameId: GAME,
    });
    // The cart rocks as it comes to rest.
    this.tweens.add({ targets: this.art.body, angle: 7, duration: 90, yoyo: true, ease: 'Sine.easeOut' });
    if (this.cart.bale) {
      sfx.thud();
      this.tweens.add({ targets: this.bale, scaleX: 0.7, scaleY: 1.12, duration: 110, yoyo: true });
      this.spray(screenX(this.cart.x) + 40, 0xf2c96b, 14);
    }
    this.mark.setPosition(screenX(this.cart.x), GROUND_Y).setVisible(true);
    if (landed) this.landed();
    else this.missed();
  }

  private landed(): void {
    this.phase = 'landed';
    const stars = padStars(this.tries);
    this.padScores.push(stars);
    this.pad!.light();
    sfx.chime();
    const x = screenX(this.cart.x);
    const burst = this.add
      .particles(x, GROUND_Y - 40, 'spark', {
        speed: { min: 140, max: 380 },
        angle: { min: 200, max: 340 },
        gravityY: 600,
        lifespan: 900,
        scale: { start: 1.6, end: 0.2 },
        tint: [C.fuelLight, C.good, C.accent, C.hull],
        emitting: false,
      })
      .setDepth(20);
    burst.explode(36);
    if (this.art.rider) {
      this.tweens.add({ targets: this.art.rider, y: this.art.rider.y - 22, duration: 220, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
    }
    const won: Phaser.GameObjects.Graphics[] = [];
    for (let i = 0; i < 3; i++) {
      const g = this.add.graphics({ x: Phaser.Math.Clamp(x, 100, W - 100) + (i - 1) * 62, y: 318 - (i === 1 ? 14 : 0) });
      drawStar(g, 0, 0, 27, i < stars);
      g.setDepth(21).setScale(0);
      this.tweens.add({ targets: g, scale: 1, duration: 320, delay: 120 + i * 170, ease: 'Back.easeOut' });
      if (i < stars) this.time.delayedCall(120 + i * 170, () => sfx.snap(4 + i * 2));
      won.push(g);
    }
    this.drawPips();
    // Saved the moment the last pad is reached: the home button may be tapped while its stars still show.
    const ending = this.padScores.length === this.pads.length ? this.award() : null;
    this.time.delayedCall(1800, () => {
      burst.destroy();
      won.forEach((g) => g.destroy());
      this.padIndex += 1;
      if (ending) this.finish(ending);
      else this.startPad();
    });
  }

  /** Too weak or too strong: the ghost marks the spot, and the cart rolls back by itself. */
  private missed(): void {
    this.phase = 'stopped';
    this.time.delayedCall(650, () => {
      const from = this.cart.x;
      this.mark.setVisible(false);
      this.leaveGhost(from);
      const way = { x: from };
      this.tweens.add({
        targets: way,
        x: 0,
        duration: 450 + from * 35,
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          this.turnWheels(way.x - this.cart.x);
          this.cart = { ...this.cart, x: way.x };
          this.place();
        },
        onComplete: () => {
          this.rest();
          this.ready();
        },
      });
    });
  }

  /** Only the last try's mark stays. */
  private leaveGhost(x: number): void {
    this.ghost?.destroy();
    const pad = this.pads[this.padIndex];
    const cart = buildCart(this, this.avatar, pad.mass > 1);
    cart.c.setPosition(0, 0).setAlpha(0.38);
    const parts: Phaser.GameObjects.GameObject[] = [cart.c];
    parts.push(drawMark(this.add.graphics()));
    if (this.level.metres) {
      const tag = this.add.graphics();
      tag.fillStyle(C.hull, 1).fillRoundedRect(-40, -122, 80, 34, 10);
      parts.push(tag, txt(this, 0, -105, `${Number(x.toFixed(1))} m`, 22, HEX.dark));
    }
    this.ghost = this.add.container(screenX(x), GROUND_Y, parts).setDepth(9).setName('ghost');
  }

  // ------------------------------------------------------------------ help

  /** A dot for each click of the pull: lit as far as it is pulled, and a ring on the last one let go. */
  private drawDots(): void {
    const g = this.dots.clear();
    for (let i = 1; i <= CLICKS; i++) {
      const { x, y } = clickDot(i, this.ramp);
      g.fillStyle(i <= this.clicks ? C.fuelLight : C.slot, 1).fillCircle(x, y, 5.5);
      g.lineStyle(2, i <= this.clicks ? C.fuel : C.slotEdge, 1).strokeCircle(x, y, 5.5);
      if (i === this.lastClicks) g.lineStyle(3, 0xffffff, 0.95).strokeCircle(x, y, 9);
    }
  }

  /** Chevrons that run backwards from the cart: take it and pull it this way. */
  private buildCue(): void {
    const axis = pullAxis(this.ramp);
    const angle = Math.atan2(axis.y, axis.x);
    const from = this.ramp ? { x: START_X - 52, y: GROUND_Y - 112 } : { x: START_X - 30, y: GROUND_Y - 106 };
    const arrows = [0, 1, 2].map((i) => {
      const g = this.add.graphics({ x: from.x + axis.x * i * 34, y: from.y + axis.y * i * 34 }).setRotation(angle);
      g.lineStyle(8, C.fuelLight, 1).beginPath().moveTo(-7, -14).lineTo(9, 0).lineTo(-7, 14).strokePath();
      this.tweens.add({ targets: g, alpha: { from: 0.15, to: 1 }, duration: 420, delay: i * 180, yoyo: true, repeat: -1 });
      return g;
    });
    this.cue = this.add.container(0, 0, arrows).setDepth(15).setVisible(false);
  }

  /** The first time ever: a ghost finger shows the pull, once nobody has moved. */
  private fingerHint(): void {
    this.time.delayedCall(2500, () => {
      if (this.phase !== 'ready' || this.grab || this.tries > 0 || this.padIndex > 0) return;
      const axis = pullAxis(this.ramp);
      const start = { x: START_X, y: GROUND_Y - 30 };
      this.finger = this.add.circle(start.x, start.y, 24, 0xffffff, 0.6).setDepth(45);
      this.tweens.add({
        targets: this.finger,
        x: start.x + axis.x * axis.click * 7,
        y: start.y + axis.y * axis.click * 7,
        duration: 1100,
        ease: 'Sine.easeInOut',
        repeat: 2,
        repeatDelay: 600,
        onComplete: () => this.dropFinger(),
      });
    });
  }

  private dropFinger(): void {
    this.finger?.destroy();
    this.finger = null;
  }

  /** Three small marks for the three pads. A pad that is done shows the stars it earned. */
  private drawPips(): void {
    const g = this.pips.clear().setData('stars', [...this.padScores]);
    for (let i = 0; i < 3; i++) {
      const x = W / 2 + (i - 1) * 80;
      const done = i < this.padScores.length;
      const now = i === this.padIndex && !done;
      if (done) {
        for (let n = 0; n < 3; n++) drawStar(g, x + (n - 1) * 22, 55, 11, n < this.padScores[i]);
      } else {
        g.fillStyle(C.panel, 1).fillRoundedRect(x - 24, 44, 48, 14, 6);
        g.lineStyle(3, now ? C.fuelLight : C.panelEdge, 1).strokeRoundedRect(x - 24, 44, 48, 14, 6);
      }
      g.fillStyle(done ? C.good : now ? C.fuelLight : C.panelEdge, 1);
      g.fillRect(x - 2, 20, 4, 24).fillTriangle(x + 2, 20, x + 18, 26, x + 2, 32);
    }
  }

  // ---------------------------------------------------------------- finish

  /** The level ends on purpose: stars, a few spoken lines, then back to the level path. */
  private finish(ending: Promise<LevelEnd>): void {
    this.phase = 'end';
    this.cue.setVisible(false);
    starsScreen(this, ending, () => this.toPath());
  }

  private async award(): Promise<LevelEnd> {
    const end = await bankStars(this.childId, this.levelKey, levelStars(this.padScores));
    void syncNow();
    return end;
  }

  /** Back to the level path. A fresh scene, so that nothing of the finished level is left behind. */
  private toPath(): void {
    hush();
    this.scene.restart();
  }

  private goHome(): void {
    hush();
    this.scene.start('Hub');
  }

  /** For the tests: the pulls that land on the pad being played. */
  solutions(): number[] {
    return solvingClicks(this.pads[this.padIndex]);
  }
}
