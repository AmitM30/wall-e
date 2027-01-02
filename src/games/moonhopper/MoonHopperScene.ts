import * as Phaser from 'phaser';
import { gameById } from '../../core/catalog';
import { countAloud } from '../../core/countAloud';
import type { LevelEnd } from '../../core/endLines';
import { glow, glowsAfter } from '../../core/glow';
import { bankStars, starsForTurns } from '../../core/levelEnd';
import { levelPath } from '../../core/levelPath';
import { currentProfile } from '../../core/profiles';
import { getSkillState, recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { getStars } from '../../core/stars';
import { starsScreen } from '../../core/starsScreen';
import { syncNow } from '../../core/sync';
import { C, HEX, W, homeButton, txt } from '../../core/ui';
import { hush, say, sayThrough } from '../../core/voice';
import { ASTRONAUT_H, astronaut, drawMark, hopNumber, moon, roadBed, sign, tile, type Astronaut, type Tile } from './art';
import { COUNT, number, sentenceLine, taskLines } from './lines';
import { LEVELS, TURNS, dustTiles, isFirstTry, nextQuestion, turnPlan, type Level, type Question, type Slot } from './questions';
import { TILE_BOTTOM, TILE_TOP, makeRoad, pressedTile, slidTile, tileX, type Road } from './road';

/**
 * Moon Hopper (ages 4-7).
 *
 * Core verb: touch a tile of the number line, and the astronaut hops there one tile at a
 * time, in slow Moon hops. There is no jump button and no timing: choosing the number is all
 * there is. A wrong tile is hopped to as well, and hopped back from.
 * What is asked is in questions.ts, the road's sizes in road.ts and the drawing in art.ts.
 */

const GAME = 'moon-hopper';
const ENTRY = gameById(GAME);

/** Where the astronaut's boots are on the road. */
const FEET = TILE_TOP + 6;
/** One hop, slow as on the Moon. A long way is gone faster, but never faster than can be counted. */
const HOP_MS = 600;
const FAST_MS = 420;
const LONG_WAY_MS = 5600;
const PAUSE_MS = 110;
/** About how long a number takes to say, until one has been heard, and the most the hops slow down for one. */
const NUMBER_MS = 650;
const SLOWEST_MS = 2500;
const AFTER_NUMBER_MS = 60;
/** A miss is not a long wait: further than this and the astronaut floats, and does not hop. */
const COUNTED_OUT = 6;
const COUNTED_BACK = 4;
/** On the road to 20 the number under a finger is shown large, up here. */
const PEEK_Y = 270;
/** The sign stands beside the helmet. */
const SIGN = { dx: 118, y: TILE_TOP - 118 };

type Phase = 'select' | 'setting' | 'ready' | 'hopping' | 'help' | 'end';

interface Press {
  /** The tile the finger means; null while it is off the road. */
  tile: number | null;
  /** It began on the astronaut or the sign, and has not reached the road. */
  asking: boolean;
  /** It began there, and has moved away. */
  left?: boolean;
}

export class MoonHopperScene extends Phaser.Scene {
  private childId = '';
  private avatar = 0;
  private visit = 0;
  phase: Phase = 'select';
  private levelKey = '';
  private level!: Level;
  road!: Road;
  private tiles: Tile[] = [];
  private astro!: Astronaut;
  /** The tile the astronaut is on. */
  at = 0;
  private plan: Slot[] = [];
  private asked: Question[] = [];
  question!: Question;
  tries = 0;
  private firstTryRight = 0;
  private turnsWon = 0;
  private startedAt = 0;
  private theta = 0;
  private isNew = false;
  /** The fingers that are down on the road or on the astronaut, by pointer. */
  private presses = new Map<number, Press>();
  /** Taps on the tile the astronaut is on, this turn. */
  private ownTaps = 0;
  /** The way has been shown this turn for the own tile: a right tile after it is no first try. */
  private shown = false;
  /** How long this device takes to say a number: the hops keep to it. */
  private numberMs = NUMBER_MS;
  /** The large number over the road to 20. */
  private peek: Phaser.GameObjects.Text | null = null;
  private dust: number[] = [];
  /** Puts out the light on the right tile, while it shines. */
  private dimTile: (() => void) | null = null;
  /** Whether the right tile is to glow whenever no finger is on the road. */
  private helpDue = false;
  private arcs!: Phaser.GameObjects.Graphics;
  private counts: Phaser.GameObjects.Text[] = [];
  private board: Phaser.GameObjects.Container | null = null;
  private eq!: Phaser.GameObjects.Text;
  private marks: Phaser.GameObjects.Graphics[] = [];
  private finger: Phaser.GameObjects.Arc | null = null;
  /** The wait before the finger shows itself. */
  private fingerWait: Phaser.Time.TimerEvent | null = null;
  /** The stars of the level, saved as the last turn is won. */
  private ending: Promise<LevelEnd> | null = null;

  constructor() {
    super('MoonHopper');
  }

  create(): void {
    const profile = currentProfile();
    this.childId = profile.id;
    this.avatar = profile.avatar;
    this.phase = 'select';
    this.tiles = [];
    this.plan = [];
    this.asked = [];
    this.tries = 0;
    this.firstTryRight = 0;
    this.turnsWon = 0;
    this.presses.clear();
    this.numberMs = NUMBER_MS;
    this.peek = null;
    this.dimTile = null;
    this.helpDue = false;
    this.counts = [];
    this.board = null;
    this.marks = [];
    this.finger = null;
    this.fingerWait = null;
    this.ending = null;

    moon(this);
    homeButton(this, () => this.goHome());
    this.input.once('pointerdown', unlockAudio);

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
    this.level = LEVELS[this.levelKey];
    this.road = makeRoad(this.level.last);
    this.phase = 'setting';
    this.at = 0;

    roadBed(this);
    this.tiles = Array.from({ length: this.road.last + 1 }, (_, n) => {
      const t = tile(this, n, tileX(this.road, n), this.road.tileW);
      t.c.setDepth(3);
      return t;
    });
    this.arcs = this.add.graphics().setDepth(5);
    this.astro = astronaut(this, tileX(this.road, 0), FEET, this.avatar);
    this.astro.c.setDepth(10);
    this.eq = txt(this, W / 2, 138, '', 76).setDepth(30);
    if (this.road.last > 10) {
      this.peek = txt(this, 0, PEEK_Y, '', 120, HEX.fuel).setStroke(HEX.dark, 12).setDepth(31).setVisible(false).setName('peek');
    }
    for (let i = 0; i < TURNS; i++) {
      const g = this.add.graphics({ x: W / 2 + (i - (TURNS - 1) / 2) * 46, y: 44 });
      drawMark(g, false);
      this.marks.push(g.setName(`mark-${i + 1}`).setData('done', false));
    }

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    const visit = this.visit;
    void getSkillState(this.childId, this.level.skillId).then((s) => {
      if (visit !== this.visit || !this.scene.isActive()) return;
      this.theta = s.theta;
      this.isNew = s.attempts === 0;
      this.plan = turnPlan(this.levelKey, this.isNew);
      this.nextTurn();
    });
  }

  // ---------------------------------------------------------------- turns

  /** Clears the last turn away, asks the next thing, and takes the astronaut to where it starts. */
  private nextTurn(): void {
    this.phase = 'setting';
    this.clearTrail();
    this.tiles.forEach((t) => t.dust(false));
    this.board?.destroy();
    this.board = null;

    const slot = this.plan[this.asked.length];
    const q = nextQuestion(this.levelKey, slot, this.asked, this.at, this.theta, this.isNew);
    this.asked.push(q);
    this.question = q;
    this.tries = 0;
    this.ownTaps = 0;
    this.shown = false;
    this.eq.setText(q.hops ? `${q.from} ${q.kind === 'on' ? '+' : '\u2212'} ${q.hops} = ?` : '').setColor(HEX.ink);

    const present = () => {
      this.dust = this.levelKey === 'moon-hopper:2' ? dustTiles(q, this.at) : [];
      this.dust.forEach((n) => this.settle(n));
      this.board = sign(this, q).setDepth(8).setScale(0);
      this.placeSign();
      this.tweens.add({ targets: this.board, scale: 1, duration: 320, ease: 'Back.easeOut' });
      this.ready();
      say(...taskLines(q));
      this.fingerHint();
    };
    // Counting starts from a given tile: the astronaut floats there, without a count.
    if (q.hops && this.at !== q.from) this.float(q.from, present);
    else present();
  }

  private ready(): void {
    this.phase = 'ready';
    this.startedAt = this.time.now;
  }

  private placeSign(): void {
    if (!this.board) return;
    // Beside the head, on the side that has room.
    const x = this.astro.c.x + (this.astro.c.x > W - 240 ? -SIGN.dx : SIGN.dx);
    this.board.setPosition(x, SIGN.y);
  }

  // ---------------------------------------------------------------- touch

  private onDown(p: Phaser.Input.Pointer): void {
    unlockAudio();
    if (this.phase !== 'ready') return;
    // The astronaut first: their hands and boots reach down to the road.
    if (this.touchesAsker(p.worldX, p.worldY)) {
      this.presses.set(p.id, { tile: null, asking: true });
      return;
    }
    const onRoad = pressedTile(this.road, p.worldX, p.worldY);
    if (onRoad === null) return;
    // Each finger is its own: neither a resting thumb nor a palm blocks the one that lifts.
    this.presses.set(p.id, { tile: onRoad, asking: false });
    this.pressRoad(onRoad);
  }

  private pressRoad(n: number): void {
    this.dropFinger();
    this.putOutLight();
    this.choose(n);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const press = this.presses.get(p.id);
    if (!press || !p.isDown) return;
    if (press.asking) {
      // A drag from the astronaut to a tile is a press on that tile.
      if (this.touchesAsker(p.worldX, p.worldY)) return;
      press.left = true;
      const onto = pressedTile(this.road, p.worldX, p.worldY);
      if (onto === null || this.phase !== 'ready') return;
      press.asking = false;
      press.tile = onto;
      this.pressRoad(onto);
      return;
    }
    const to = slidTile(this.road, press.tile, p.worldX, p.worldY);
    if (to === press.tile) return;
    press.tile = to;
    this.choose(to);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const press = this.presses.get(p.id);
    if (!press) return;
    this.presses.delete(p.id);
    this.choose(null);
    // A touch that the system took away, or one that slid off the road, costs nothing.
    if (this.phase !== 'ready') return;
    if (p.wasCanceled) this.helpAgain();
    else if (press.asking && !press.left) this.again();
    else if (press.tile === null) this.helpAgain();
    else if (press.tile === this.at) this.ownTile();
    else this.hopTo(press.tile);
  }

  /** A child who counts the tile they stand on taps it for "1 more": the second time, the way is counted. */
  private ownTile(): void {
    this.ownTaps += 1;
    if (this.ownTaps !== 2 || this.helpDue) {
      this.again();
      return;
    }
    this.noHelp();
    this.presses.clear();
    this.choose(null);
    this.shown = true;
    this.countHelp();
  }

  /** Lights the tile a finger means, and on the road to 20 shows its number above the finger. */
  private choose(n: number | null): void {
    this.tiles.forEach((t) => t.mark(t.n === n));
    this.peek?.setVisible(n !== null);
    if (n === null) return;
    this.peek?.setText(String(n)).setX(Phaser.Math.Clamp(tileX(this.road, n), 80, W - 80));
    sfx.tap();
  }

  private touchesAsker(x: number, y: number): boolean {
    const onAstronaut = Math.abs(x - this.astro.c.x) < 55 && y > FEET - ASTRONAUT_H - 20 && y < TILE_TOP;
    const onSign = this.board !== null && Math.abs(x - this.board.x) < 85 && Math.abs(y - this.board.y) < 65;
    return onAstronaut || onSign;
  }

  /** The astronaut says the task again. */
  private again(): void {
    say(...taskLines(this.question));
    this.tweens.add({ targets: this.astro.body, scaleY: 1.08, scaleX: 0.94, duration: 130, yoyo: true });
    if (this.board) this.tweens.add({ targets: this.board, scale: { from: 1.14, to: 1 }, duration: 260 });
    this.helpAgain();
  }

  // ------------------------------------------------------------------ hops

  /** One slow arc from tile to tile, with dust where it lands. */
  private hop(to: number, ms: number, landed: () => void): void {
    const from = this.at;
    const x0 = tileX(this.road, from);
    const x1 = tileX(this.road, to);
    const rise = 70 + this.road.tileW / 2;
    this.astro.look(Math.sign(x1 - x0) * 0.6);
    this.tweens.add({ targets: this.astro.body, scaleX: 0.92, scaleY: 1.08, duration: ms * 0.3, yoyo: true });
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: ms,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        this.astro.c.setPosition(x0 + (x1 - x0) * t, FEET - 4 * rise * t * (1 - t));
      },
      onComplete: () => {
        this.astro.c.setPosition(x1, FEET);
        this.at = to;
        this.drawArc(from, to, rise);
        this.puff(x1);
        this.tweens.add({ targets: this.astro.body, scaleX: 1.14, scaleY: 0.86, duration: 90, yoyo: true });
        landed();
      },
    });
  }

  /** Where a hop went, left faintly in the air: the child sees three arcs for "3 more". */
  private drawArc(from: number, to: number, rise: number): void {
    const x0 = tileX(this.road, from);
    const x1 = tileX(this.road, to);
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      this.arcs.fillStyle(0xffffff, 0.45).fillCircle(x0 + (x1 - x0) * t, FEET - 4 * rise * t * (1 - t), 3);
    }
  }

  private puff(x: number): void {
    const bits = this.add
      .particles(x, TILE_TOP, 'spark', {
        speedX: { min: -70, max: 70 },
        speedY: { min: -55, max: -10 },
        gravityY: 60,
        lifespan: 700,
        scale: { start: 1.1, end: 0.2 },
        alpha: { start: 0.9, end: 0 },
        tint: [0xc3b6a2, 0xa89a86, 0xe9edf5],
        emitting: false,
      })
      .setDepth(11);
    bits.explode(12);
    this.time.delayedCall(800, () => bits.destroy());
  }

  /** Hops tile by tile to `target`. `count` is told of every landing, the first as 1. */
  private walk(target: number, count: (hop: number) => Promise<number>, done: () => void): void {
    const way = Math.sign(target - this.at);
    const total = Math.abs(target - this.at);
    const ms = Math.max(FAST_MS, Math.min(HOP_MS, LONG_WAY_MS / total));
    const here = this.stillHere();
    let said: Promise<void> = Promise.resolve();
    const next = (i: number) => {
      const from = this.at;
      this.hop(from + way, ms, () => {
        // The dust it kicked up falls back where it was.
        this.settle(from);
        this.tiles[this.at].dust(false);
        sfx.hop(Math.abs(this.at - (target - way * total)) - 1);
        // If the voice is behind, this number waits for the last one to be said.
        void said.then(() => {
          if (!here()) return;
          said = count(i).then((took) => {
            this.numberMs = Math.min(SLOWEST_MS, Math.max(this.numberMs, took));
          });
          // The next hop is timed to land as this number ends: a slow voice makes all of them slower.
          if (i < total) this.time.delayedCall(Math.max(PAUSE_MS, this.numberMs + AFTER_NUMBER_MS - ms), () => next(i + 1));
          else void said.then(() => here() && done());
        });
      });
    };
    next(1);
  }

  /** Lays the dust of this turn back on a tile. */
  private settle(n: number): void {
    if (this.dust.includes(n) && this.at !== n) this.tiles[n].dust(true);
  }

  /** Says no to what was started before the scene was left. */
  private stillHere(): () => boolean {
    const { visit } = this;
    return () => visit === this.visit && this.scene.isActive();
  }

  /** What is counted on landing: the tile's number, or from level 3 the hops. */
  private countLanding(hop: number): Promise<number> {
    if (this.question.hops) {
      const t = hopNumber(this, tileX(this.road, this.at), TILE_TOP - 165, hop).setDepth(9);
      this.counts.push(t);
      this.tweens.add({ targets: t, scale: { from: 1.7, to: 1 }, duration: 220, ease: 'Back.easeOut' });
      return sayThrough(number(hop));
    }
    return sayThrough(number(this.at));
  }

  /** A quiet, high glide to where the next turn starts. */
  private float(to: number, done: () => void): void {
    const x = tileX(this.road, to);
    this.astro.look(Math.sign(x - this.astro.c.x));
    this.astro.arms(true);
    sfx.float();
    this.tweens.add({ targets: this.astro.c, x, duration: 900, ease: 'Sine.easeInOut' });
    this.tweens.add({
      targets: this.astro.c,
      y: FEET - 110,
      duration: 450,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.at = to;
        this.tiles[to].dust(false);
        this.astro.c.setPosition(x, FEET);
        this.astro.arms(false);
        this.astro.look(0);
        this.puff(x);
        done();
      },
    });
  }

  /** One glide in place of many hops, saying the number it goes to on the way. */
  private glide(to: number, done: () => void): void {
    const here = this.stillHere();
    const left = this.at;
    const there = new Promise<void>((landed) =>
      this.float(to, () => {
        this.settle(left);
        landed();
      }),
    );
    void Promise.all([there, sayThrough(number(to))]).then(() => here() && done());
  }

  private clearTrail(): void {
    this.arcs.clear();
    this.counts.forEach((t) => t.destroy());
    this.counts = [];
  }

  // -------------------------------------------------------------- evaluate

  private hopTo(target: number): void {
    this.phase = 'hopping';
    this.noHelp();
    this.presses.clear();
    this.choose(null);
    hush();
    const q = this.question;
    this.tries += 1;
    const correct = target === q.answer;
    // A miss is a miss; but being shown the way and then hopping there finds nothing out.
    const firstTry = correct ? isFirstTry(this.tries, this.shown) : this.tries === 1;

    void recordAttempt({
      childId: this.childId,
      skillId: q.skillId,
      itemKey: q.key,
      difficulty: q.difficulty,
      correct,
      firstTry,
      responseMs: this.time.now - this.startedAt,
      gameId: GAME,
    }).then((r) => (this.theta = r.state.theta));
    if (correct) {
      this.turnsWon += 1;
      if (firstTry) this.firstTryRight += 1;
      // Saved as the last turn is won: a child who taps home during the hops keeps the stars.
      if (this.turnsWon === TURNS) this.ending = this.bank();
    }

    if (this.board) this.tweens.add({ targets: this.board, scale: 0, duration: 160 });
    const from = this.at;
    // From the second miss on the way is counted afterwards, so both ways are one glide.
    if (!correct && (this.tries > 1 || Math.abs(target - from) > COUNTED_OUT)) {
      this.glide(target, () => this.lookAround(from));
      return;
    }
    this.walk(
      target,
      (i) => this.countLanding(i),
      () => (correct ? this.celebrate() : this.lookAround(from)),
    );
  }

  private celebrate(): void {
    const q = this.question;
    const line = sentenceLine(q);
    this.astro.look(0);
    this.time.delayedCall(500, () => {
      this.astro.arms(true);
      this.tweens.add({ targets: this.astro.c, y: FEET - 40, duration: 260, yoyo: true, ease: 'Quad.easeOut' });
      sfx.chime();
      this.sparkle(this.astro.c.x);
      if (line) {
        this.eq.setText(this.eq.text.replace('?', String(q.answer))).setColor(HEX.good).setScale(0.6);
        this.tweens.add({ targets: this.eq, scale: 1, duration: 350, ease: 'Back.easeOut' });
      }
      const mark = this.marks[this.turnsWon - 1];
      drawMark(mark, true);
      mark.setData('done', true);
      this.tweens.add({ targets: mark, scale: { from: 2, to: 1 }, duration: 300, ease: 'Back.easeOut' });

      // On to the next once it has been said, and never held up by a voice that does not say when.
      const spoken = line ? say(line) : Promise.resolve();
      const shown = new Promise<void>((done) => this.time.delayedCall(1500, done));
      const latest = new Promise<void>((done) => this.time.delayedCall(4500, done));
      const { visit } = this;
      void Promise.all([shown, Promise.race([spoken, latest])]).then(() => {
        if (visit !== this.visit || !this.scene.isActive()) return;
        this.astro.arms(false);
        if (this.turnsWon < TURNS) this.nextTurn();
        else this.finish();
      });
    });
  }

  private sparkle(x: number): void {
    const burst = this.add
      .particles(x, TILE_TOP - 90, 'spark', {
        speed: { min: 90, max: 240 },
        gravityY: 120,
        lifespan: 900,
        scale: { start: 1.4, end: 0.1 },
        tint: [C.fuelLight, C.good, C.accent, C.hull],
        emitting: false,
      })
      .setDepth(20);
    burst.explode(26);
    this.time.delayedCall(1000, () => burst.destroy());
  }

  /** The wrong tile: the astronaut looks about, and goes back, counting if it is not far. */
  private lookAround(from: number): void {
    this.time.delayedCall(100, () => {
      sfx.boing();
      this.astro.look(-1);
      this.time.delayedCall(200, () => this.astro.look(1));
      this.time.delayedCall(400, () => this.astro.look(0));
      this.time.delayedCall(500, () => {
        this.clearTrail();
        const back = () => this.time.delayedCall(200, () => this.backAgain());
        // No number on the way back of a second miss: the count comes next.
        if (this.tries > 1) this.float(from, back);
        else if (Math.abs(this.at - from) > COUNTED_BACK) this.glide(from, back);
        else this.walk(from, (i) => this.countLanding(i), back);
      });
    });
  }

  private backAgain(): void {
    this.astro.look(0);
    this.clearTrail();
    if (this.board) this.tweens.add({ targets: this.board, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.placeSign();
    if (glowsAfter(this.tries)) this.countHelp();
    else {
      this.ready();
      say(...taskLines(this.question));
    }
  }

  // ------------------------------------------------------------------ help

  /** After a second miss the way is counted, tile by tile as it is said, and then the right tile glows. */
  private countHelp(): void {
    this.phase = 'help';
    // The sign stands aside, so that the numbers of the count are clear to see.
    this.board?.setVisible(false);
    const q = this.question;
    // The tiles to count, and the number each is counted with.
    let steps: { tile: number; say: number }[];
    if (q.hops) {
      const way = Math.sign(q.answer - q.from);
      steps = Array.from({ length: q.hops }, (_, i) => ({ tile: q.from + way * (i + 1), say: i + 1 }));
    } else {
      // From a little way below, or from the number that was named.
      const start = q.kind === 'to' ? Math.max(0, q.answer - 4) : q.from;
      const way = Math.sign(q.answer - start) || 1;
      steps = Array.from({ length: Math.abs(q.answer - start) + 1 }, (_, i) => ({ tile: start + way * i, say: start + way * i }));
    }
    const rise = 70 + this.road.tileW / 2;
    const show = (i: number) => {
      const step = steps[i];
      const t = this.tiles[step.tile];
      t.dust(false);
      if (q.hops) this.drawArc(step.tile - Math.sign(q.answer - q.from), step.tile, rise);
      this.counts.push(hopNumber(this, t.c.x, TILE_TOP - 165, step.say).setDepth(9));
      sfx.snap(i);
      this.tweens.add({ targets: t.c, y: t.c.y - 14, duration: 150, yoyo: true });
    };
    const pause = (ms: number) => new Promise<void>((done) => this.time.delayedCall(ms, () => done()));
    const here = this.stillHere();
    const { tries } = this;
    const alive = () => here() && this.question === q && this.tries === tries;
    void (async () => {
      await Promise.all([sayThrough(COUNT), pause(900)]);
      await countAloud(
        steps.map((s) => number(s.say)),
        show,
        { beat: 620, pause, alive },
      );
      if (!alive()) return;
      this.clearTrail();
      this.board?.setVisible(true);
      this.helpDue = true;
      this.ready();
      this.lightTile();
    })();
  }

  private lightTile(): void {
    const t = this.tiles[this.question.answer];
    t.c.setDepth(4);
    // Gold as well as lit: a white light alone is faint round a pale tile.
    t.mark(true);
    const dim = glow(this, t.c, t.w, t.h);
    this.dimTile = () => {
      dim();
      t.mark(false);
      t.c.setDepth(3);
    };
  }

  /** The child only touched something: the help that was due comes back. */
  private helpAgain(): void {
    if (this.helpDue && this.presses.size === 0) {
      // Lit anew: lifting the finger took the gold off the tile.
      this.putOutLight();
      this.lightTile();
    }
    this.fingerHint();
  }

  private putOutLight(): void {
    this.dimTile?.();
    this.dimTile = null;
  }

  private noHelp(): void {
    this.helpDue = false;
    this.putOutLight();
    this.dropFinger();
  }

  /** The first time ever: a ghost finger shows the touch, once nobody has moved. */
  private fingerHint(): void {
    if (!this.isNew || this.asked.length !== 1) return;
    const q = this.question;
    this.fingerWait?.remove();
    this.fingerWait = this.time.delayedCall(4500, () => {
      if (this.question !== q || this.tries > 0 || this.presses.size > 0 || this.finger || this.phase !== 'ready') return;
      const x = tileX(this.road, q.answer);
      // Low on the tile: the number has to be seen.
      const y = TILE_BOTTOM - 8;
      // It comes down on the tile itself, and presses: there is nothing to drag.
      const dot = this.add.circle(x, y, 28, C.accent, 0.75).setStrokeStyle(5, 0xffffff).setDepth(45).setName('finger').setAlpha(0);
      this.finger = dot;
      this.tweens.chain({
        targets: dot,
        loop: 2,
        loopDelay: 500,
        tweens: [
          { alpha: { from: 0, to: 1 }, scale: { from: 1.5, to: 1.1 }, duration: 450 },
          { scale: 0.75, duration: 300, ease: 'Sine.easeIn' },
          { scale: 0.75, duration: 450 },
          { alpha: 0, scale: 1.1, duration: 350 },
        ],
        onComplete: () => this.dropFinger(),
      });
    });
  }

  private dropFinger(): void {
    if (!this.finger) return;
    this.tweens.killTweensOf(this.finger);
    this.finger.destroy();
    this.finger = null;
  }

  // ---------------------------------------------------------------- finish

  private async bank(): Promise<LevelEnd> {
    const end = await bankStars(this.childId, this.levelKey, starsForTurns(this.firstTryRight, TURNS));
    void syncNow();
    return end;
  }

  /** A last great leap, and then the stars. Nothing starts by itself. */
  private finish(): void {
    this.phase = 'end';
    this.eq.setVisible(false);
    // The stars of the end come up where the marks are.
    this.marks.forEach((m) => m.setVisible(false));
    this.board?.destroy();
    this.board = null;
    this.clearTrail();
    this.astro.arms(true);
    sfx.float();
    this.tweens.add({
      targets: this.astro.c,
      y: FEET - 190,
      duration: 700,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.puff(this.astro.c.x);
        starsScreen(this, this.ending!, () => this.toPath());
      },
    });
  }

  /** Back to the level path. A fresh scene, so that nothing of the finished level is left behind. */
  private toPath(): void {
    this.visit += 1;
    hush();
    this.scene.restart();
  }

  private goHome(): void {
    this.visit += 1;
    hush();
    this.scene.start('Hub');
  }
}
