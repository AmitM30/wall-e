import * as Phaser from 'phaser';
import { gameById } from '../../core/catalog';
import type { LevelEnd } from '../../core/endLines';
import { glow, glowsAfter } from '../../core/glow';
import { bankStars } from '../../core/levelEnd';
import { levelPath } from '../../core/levelPath';
import { currentProfile } from '../../core/profiles';
import { getSkillState, recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { getStars } from '../../core/stars';
import { starsScreen } from '../../core/starsScreen';
import { syncNow } from '../../core/sync';
import { C, HEX, W, homeButton, starfield, txt } from '../../core/ui';
import { hush, say, type Line } from '../../core/voice';
import { starsForLaunches } from '../make10/levels';
import {
  BLOCK,
  CUBE_H,
  CUBE_W,
  ROAD_TOP,
  SPACING,
  STACK_BASE,
  buildBlock,
  buildFlag,
  buildGap,
  buildRover,
  buildStack,
  cellHeight,
  drawGround,
  drawShelf,
  drawSky,
  placeX,
} from './art';
import { PATTERN_LEVELS, TURNS, makeTurn, turnGroups, wholeRoad, type Group, type PatternLevel, type Turn } from './levels';
import { askLines, lookLines, number, speechMs, stackLines } from './lines';
import { playNote, playSour } from './notes';
import { period, step, type Cell } from './pattern';

/**
 * Pattern Path (ages 4-7).
 *
 * Core verb: drag the block that belongs into the gap in the road. The road can only be
 * finished by working out what repeats, or how the stacks grow. Each kind of block has a
 * note, so the road plays as a little tune, and a wrong block is heard as a wrong note.
 * There is no fail state and no reading.
 * pattern.ts finds the part that repeats, levels.ts makes the turns, art.ts draws.
 */

const GAME = 'pattern-path';
const ENTRY = gameById(GAME);

/** One note of the tune. */
const NOTE_MS = 340;
const TRAY_X = [332, 512, 692];
/** Where a block waits in the tray, and how much bigger it is there than on the road. */
const TRAY_Y = 626;
const TRAY_SCALE = 1.45;
/** The shelf the stacks of the tray stand on. */
const TRAY_BASE = 706;
/** A piece let go this far under the road, or higher, has been put on it: a near miss counts. */
const NEAR = 70;
/** The middle one of the tray, where the ghost finger starts: it shows how to drag, not what is right. */
const FINGER_FROM = 1;
/** How tall the place of a missing stack is to a finger, and its dashed base, which says nothing of height. */
const STACK_GAP = { touch: 84, base: 14 };
/** Every skill of the game: the ghost finger is for a child who has tried none. */
const SKILL_IDS = [...new Set(Object.values(PATTERN_LEVELS).flatMap((l) => l.items.map((i) => i.skillId)))];

/** `ready` is the only time the child can drag. */
type Phase = 'select' | 'arriving' | 'ready' | 'checking' | 'driving' | 'helping' | 'end';

interface Piece {
  cell: Cell;
  /** What is dragged and what glows. `art` inside it is bigger in the tray than on the road. */
  c: Phaser.GameObjects.Container;
  art: Phaser.GameObjects.Container;
  homeX: number;
  homeY: number;
  w: number;
  h: number;
  /** The number under a stack in the tray. */
  label?: Phaser.GameObjects.Text;
}

export class PatternPathScene extends Phaser.Scene {
  private childId = '';
  private avatar = 0;
  private visit = 0;
  private phase: Phase = 'select';
  private levelKey = '';
  private level!: PatternLevel;
  private groups: Group[] = [];
  private turnIndex = 0;
  private turn!: Turn;
  private tries = 0;
  private firstTryRight = 0;
  private startedAt = 0;
  /** The turns of this level, so that no road comes twice. */
  private played: Turn[] = [];
  private theta = 0;
  private firstEver = false;

  /** The road's blocks or stacks; the gap's place holds the gap. */
  private cells: Phaser.GameObjects.Container[] = [];
  private pieces: Piece[] = [];
  private dragging: { piece: Piece; pointerId: number } | null = null;
  private turnObjects: Phaser.GameObjects.GameObject[] = [];
  private ground!: Phaser.GameObjects.Graphics;
  private rover!: Phaser.GameObjects.Container;
  private flag!: ReturnType<typeof buildFlag>;
  private pips: Phaser.GameObjects.Graphics[] = [];
  /** Goes up to stop a tune that is playing. */
  private tune = 0;
  private dimRight: (() => void) | null = null;
  /** Whether the right piece is to glow whenever nothing is in hand. */
  private helpDue = false;
  private finger: Phaser.GameObjects.Arc | null = null;
  /** The wait before the finger shows. */
  private hint: Phaser.Time.TimerEvent | null = null;
  /** Settles when the last question has been said. */
  private asked: Promise<void> = Promise.resolve();
  /** The stars of the finished level, banked as soon as the last turn is won. */
  private ending: Promise<LevelEnd> | null = null;

  constructor() {
    super('PatternPath');
  }

  create(): void {
    const profile = currentProfile();
    this.childId = profile.id;
    this.avatar = profile.avatar;
    this.phase = 'select';
    this.turnIndex = 0;
    this.firstTryRight = 0;
    this.played = [];
    this.cells = [];
    this.pieces = [];
    this.turnObjects = [];
    this.pips = [];
    this.dragging = null;
    this.dimRight = null;
    this.helpDue = false;
    this.finger = null;
    this.hint = null;
    this.ending = null;

    starfield(this, 90);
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
    this.level = PATTERN_LEVELS[this.levelKey];
    this.groups = turnGroups(this.level);
    this.phase = 'arriving';

    drawSky(this);
    this.ground = this.add.graphics().setDepth(1);
    this.rover = buildRover(this, this.avatar).setDepth(20).setPosition(-80, ROAD_TOP);
    this.rover.setSize(100, 100).setInteractive(new Phaser.Geom.Rectangle(0, 0, 100, 100), Phaser.Geom.Rectangle.Contains);
    // A container is hit around its middle, and the rover stands on its wheels.
    this.rover.input!.hitArea.setTo(0, -44, 100, 100);
    this.rover.on('pointerdown', () => this.askAgain());
    this.flag = buildFlag(this);
    this.flag.c.setDepth(5).setSize(90, 110).setInteractive(new Phaser.Geom.Rectangle(25, -40, 90, 110), Phaser.Geom.Rectangle.Contains);
    this.flag.c.on('pointerdown', () => this.waveFlag());

    for (let i = 0; i < TURNS; i++) {
      const g = this.add.graphics({ x: W / 2 + (i - (TURNS - 1) / 2) * 46, y: 42 });
      this.pips.push(g);
      this.drawPip(i, false);
    }

    this.input.on('dragstart', this.onDragStart, this);
    this.input.on('drag', this.onDrag, this);
    this.input.on('dragend', this.onDragEnd, this);

    const skillId = this.level.items[0].skillId;
    const visit = this.visit;
    void Promise.all(SKILL_IDS.map((id) => getSkillState(this.childId, id))).then((states) => {
      if (visit !== this.visit || !this.scene.isActive()) return;
      this.theta = states[SKILL_IDS.indexOf(skillId)].theta;
      this.firstEver = states.every((s) => s.attempts === 0);
      this.nextTurn();
    });
  }

  private get stacks(): boolean {
    return typeof this.turn.answer === 'number';
  }

  private get length(): number {
    return this.turn.road.length;
  }

  /** Where the rover's wheels are on place `i` of the road. */
  private wheelsY(i: number): number {
    if (!this.stacks) return ROAD_TOP;
    return STACK_BASE - cellHeight(wholeRoad(this.turn.item, this.turn.kinds)[i]);
  }

  private get baseY(): number {
    return this.stacks ? STACK_BASE : ROAD_TOP;
  }

  // ----------------------------------------------------------------- turn

  private nextTurn(): void {
    this.phase = 'arriving';
    this.tune += 1;
    this.noHelp();
    this.turnObjects.forEach((o) => o.destroy());
    this.turnObjects = [];
    this.cells = [];
    this.pieces = [];
    this.tries = 0;
    this.turn = makeTurn(this.level, this.groups[this.turnIndex], this.theta, this.played, this.turnIndex === 0);
    this.played.push(this.turn);

    drawGround(this.ground.clear(), this.length, this.stacks);
    const shelf = this.keep(this.add.graphics().setDepth(2));
    drawShelf(shelf, this.stacks ? TRAY_BASE : 692);
    this.turn.road.forEach((cell, i) => this.buildPlace(cell, i));

    this.flag.c.setPosition(placeX(this.length - 1, this.length) + 96, this.baseY);
    this.tweens.killTweensOf(this.rover);
    this.rover.setPosition(-80, this.baseY).setAngle(0);
    this.tweens.add({ targets: this.rover, x: placeX(0, this.length) - 92, duration: 500, ease: 'Cubic.easeOut' });

    // The road comes, plays its tune, and then the tray and the question.
    this.time.delayedCall(750, () =>
      this.playRoad(this.length, () => {
        this.buildTray();
        this.phase = 'ready';
        this.startedAt = this.time.now;
        this.ask(this.turnIndex === 0);
      }),
    );
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.turnObjects.push(o);
    return o;
  }

  /** One place of the road: a block or a stack, or the gap. It pops in, and sounds when touched. */
  private buildPlace(cell: Cell | null, i: number): void {
    const x = placeX(i, this.length);
    const h = cell === null ? (this.stacks ? STACK_GAP.touch : BLOCK) : cellHeight(cell);
    const y = this.stacks ? STACK_BASE - h / 2 : ROAD_TOP + BLOCK / 2;
    let c: Phaser.GameObjects.Container;
    if (cell === null) c = this.stacks ? buildGap(this, CUBE_W, STACK_GAP.base, (h - STACK_GAP.base) / 2) : buildGap(this, BLOCK, BLOCK);
    else if (typeof cell === 'number') c = buildStack(this, cell);
    else c = buildBlock(this, cell);
    this.keep(c.setPosition(x, y).setDepth(4).setName(`place-${i}`));
    this.cells.push(c);
    c.setSize(SPACING, Math.max(h, 84)).setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => this.touchPlace(i));
    c.setScale(0);
    this.tweens.add({ targets: c, scale: 1, duration: 260, delay: i * 45, ease: 'Back.easeOut' });
    if (this.stacks && cell !== null) {
      this.keep(txt(this, x, STACK_BASE + 26, String(cell), 30).setDepth(4).setName(`count-${i}`));
    }
  }

  private buildTray(): void {
    this.turn.options.forEach((cell, i) => {
      const x = TRAY_X[i];
      const stack = typeof cell === 'number';
      const art = stack ? buildStack(this, cell) : buildBlock(this, cell).setScale(TRAY_SCALE);
      const w = stack ? 130 : BLOCK * TRAY_SCALE;
      const h = stack ? Math.max(96, cellHeight(cell)) : BLOCK * TRAY_SCALE;
      const y = stack ? TRAY_BASE - cellHeight(cell) / 2 : TRAY_Y;
      const c = this.keep(this.add.container(x, y, [art])).setDepth(30).setName(`piece-${i}`);
      c.setSize(Math.max(w, 126), h).setInteractive({ draggable: true, useHandCursor: true });
      const piece: Piece = { cell, c, art, homeX: x, homeY: y, w: stack ? CUBE_W : w, h: stack ? cellHeight(cell) : h };
      c.setData('piece', piece);
      this.pieces.push(piece);
      c.setScale(0);
      this.tweens.add({ targets: c, scale: 1, duration: 300, delay: i * 110, ease: 'Back.easeOut' });
      if (stack) piece.label = this.keep(txt(this, x, TRAY_BASE + 40, String(cell), 36).setDepth(3));
    });
  }

  /** What is asked now, which is also on the screen as the gap. */
  private question(first: boolean): Line[] {
    return askLines(this.turn.item.gap === this.length - 1, first);
  }

  /** The question, aloud. The ghost finger waits until it has been said. */
  private ask(first: boolean): void {
    this.dropFinger();
    this.asked = this.heard(this.question(first));
    this.fingerHint();
  }

  /** Says these lines. Settles when they have been said, or when that has taken too long. */
  private heard(lines: Line[]): Promise<void> {
    const late = new Promise<void>((done) => this.time.delayedCall(speechMs(lines) * 1.5, done));
    return Promise.race([say(...lines), late]);
  }

  /** Plays the road from its left end, block by block, as far as `upTo`. The gap is a rest. */
  private playRoad(upTo: number, done?: () => void, each?: (i: number) => void): void {
    const mine = ++this.tune;
    const play = (i: number) => {
      if (mine !== this.tune) return;
      if (i >= upTo) {
        done?.();
        return;
      }
      const cell = this.turn.road[i];
      this.bounce(this.cells[i]);
      if (cell !== null) playNote(cell);
      each?.(i);
      this.time.delayedCall(NOTE_MS, () => play(i + 1));
    };
    play(0);
  }

  private bounce(c: Phaser.GameObjects.Container): void {
    this.tweens.killTweensOf(c);
    c.setScale(1);
    this.tweens.add({ targets: c, scaleX: 1.1, scaleY: 1.16, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
  }

  /** A tap on the rover: the tune and the question again. The tray can be used meanwhile. */
  private askAgain(): void {
    unlockAudio();
    if (this.phase !== 'ready' || this.dragging) return;
    sfx.tap();
    // Upright first: a tap in the middle of the last nod would otherwise leave it leaning.
    this.tweens.killTweensOf(this.rover);
    this.rover.setAngle(0).setY(this.baseY);
    this.tweens.add({ targets: this.rover, angle: -8, duration: 90, yoyo: true });
    this.ask(false);
    this.playRoad(this.length);
  }

  private touchPlace(i: number): void {
    unlockAudio();
    if (this.phase !== 'ready' || this.dragging) return;
    const cell = this.turn.road[i];
    this.tune += 1;
    this.bounce(this.cells[i]);
    if (cell === null) this.ask(false);
    else playNote(cell);
  }

  private waveFlag(): void {
    unlockAudio();
    sfx.pick();
    this.tweens.killTweensOf(this.flag.cloth);
    this.flag.cloth.setScale(1);
    this.tweens.add({ targets: this.flag.cloth, scaleX: 0.5, duration: 140, yoyo: true, repeat: 2 });
  }

  // ------------------------------------------------------------------ drag

  private onDragStart(p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const piece = obj.getData('piece') as Piece | undefined;
    // One at a time: a second finger would leave the first piece hanging in the air.
    if (!piece || this.phase !== 'ready' || this.dragging) return;
    unlockAudio();
    this.dragging = { piece, pointerId: p.id };
    this.tune += 1;
    this.putOutLight();
    this.dropFinger();
    // It may still be on its way home, which would pull it out of the child's hand.
    this.tweens.killTweensOf(piece.c);
    piece.c.setDepth(40).setScale(1.06);
    playNote(piece.cell);
  }

  private onDrag(p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject, x: number, y: number): void {
    const held = this.dragging;
    if (!held || obj !== held.piece.c || p.id !== held.pointerId) return;
    held.piece.c.setPosition(x, y);
    this.cells[this.turn.item.gap].setScale(this.onRoad(held.piece) ? 1.15 : 1);
  }

  private onDragEnd(p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const held = this.dragging;
    if (!held || obj !== held.piece.c || p.id !== held.pointerId) return;
    this.dragging = null;
    const { piece } = held;
    piece.c.setDepth(30).setScale(1);
    this.cells[this.turn.item.gap].setScale(1);
    // A touch the system takes away costs nothing, like a piece let go short of the road.
    if (!p.wasCanceled && this.onRoad(piece)) {
      this.evaluate(piece);
      return;
    }
    this.sendHome(piece);
    // A tap only plays its note: the gap shows where a block goes.
    if (!p.wasCanceled) this.bounce(this.cells[this.turn.item.gap]);
    if (this.helpDue) this.lightRight();
    // The child has only touched something: the finger comes back if it is still wanted.
    this.fingerHint();
  }

  /** Whether a piece has been brought to the road, or nearly. */
  private onRoad(piece: Piece): boolean {
    return piece.c.y < (this.stacks ? STACK_BASE : ROAD_TOP + BLOCK) + NEAR;
  }

  private sendHome(piece: Piece, done?: () => void): void {
    this.tweens.add({ targets: piece.c, x: piece.homeX, y: piece.homeY, duration: 260, ease: 'Cubic.easeOut', onComplete: done });
  }

  // -------------------------------------------------------------- evaluate

  private evaluate(piece: Piece): void {
    this.phase = 'checking';
    this.noHelp();
    this.dropFinger();
    this.tries += 1;
    const { item, answer } = this.turn;
    const correct = piece.cell === answer;
    const firstTry = this.tries === 1;
    void recordAttempt({
      childId: this.childId,
      skillId: item.skillId,
      itemKey: item.key,
      difficulty: item.difficulty,
      correct,
      firstTry,
      responseMs: this.time.now - this.startedAt,
      gameId: GAME,
    }).then((r) => (this.theta = r.state.theta));
    if (correct) {
      if (firstTry) this.firstTryRight += 1;
      // Saved first, then celebrated: a child who taps home now keeps the stars.
      if (this.turnIndex === TURNS - 1) this.ending = this.award();
    }

    const gap = this.cells[item.gap];
    const y = this.stacks ? STACK_BASE - cellHeight(piece.cell) / 2 : ROAD_TOP + BLOCK / 2;
    piece.c.setDepth(6);
    this.tweens.add({ targets: piece.art, scale: 1, duration: 200 });
    this.tweens.add({
      targets: piece.c,
      x: gap.x,
      y,
      duration: 200,
      ease: 'Quad.easeIn',
      onComplete: () => {
        sfx.snap(correct ? 4 : 0);
        this.tweens.add({ targets: piece.c, scaleX: 1.15, scaleY: 0.85, duration: 90, yoyo: true });
        gap.setVisible(false);
        this.time.delayedCall(350, () => (correct ? this.drive(piece) : this.readAloud(piece)));
      },
    });
  }

  /** The road is whole: it plays, and the rover drives across the lit blocks to the flag. */
  private drive(piece: Piece): void {
    this.phase = 'driving';
    const { gap } = this.turn.item;
    const done = this.pieces.flatMap((p) => [...(p === piece ? [] : [p.c]), ...(p.label ? [p.label] : [])]);
    this.tweens.add({ targets: done, alpha: 0, duration: 250 });
    // The piece is now a place of the road.
    this.turn.road[gap] = piece.cell;
    this.cells[gap] = piece.c;
    piece.c.disableInteractive();
    if (this.stacks) {
      this.keep(txt(this, piece.c.x, STACK_BASE + 26, String(piece.cell), 30, HEX.good).setDepth(4).setName(`count-${gap}`));
    }
    const hop = (x: number, y: number, ms: number) => {
      this.tweens.add({ targets: this.rover, x, duration: ms, ease: 'Linear' });
      const up = Math.min(this.rover.y, y) - 16;
      this.tweens.add({
        targets: this.rover,
        y: up,
        duration: ms / 2,
        ease: 'Quad.easeOut',
        onComplete: () => this.tweens.add({ targets: this.rover, y, duration: ms / 2, ease: 'Quad.easeIn' }),
      });
    };
    this.playRoad(
      this.length,
      () => {
        hop(placeX(this.length - 1, this.length) + 60, this.baseY, 420);
        this.time.delayedCall(440, () => this.arrived());
      },
      (i) => {
        this.light(i);
        hop(placeX(i, this.length), this.wheelsY(i), NOTE_MS - 40);
      },
    );
  }

  /** A soft light over a place that has been read. */
  private light(i: number): void {
    const c = this.cells[i];
    const h = this.stacks ? cellHeight(this.turn.road[i]!) : BLOCK;
    const w = this.stacks ? CUBE_W : BLOCK;
    const y = this.stacks ? STACK_BASE - h / 2 : ROAD_TOP + BLOCK / 2;
    const g = this.keep(this.add.graphics({ x: c.x, y }).setDepth(7));
    g.fillStyle(0xffffff, 0.5).fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    this.tweens.add({ targets: g, alpha: 0.18, duration: 450 });
  }

  private arrived(): void {
    sfx.chime();
    this.waveFlag();
    const burst = this.keep(
      this.add
        .particles(this.flag.c.x, this.baseY - 90, 'spark', {
          speed: { min: 120, max: 320 },
          gravityY: 500,
          lifespan: 800,
          scale: { start: 1.5, end: 0.2 },
          tint: [C.fuelLight, C.good, C.accent, C.hull],
          emitting: false,
        })
        .setDepth(25),
    );
    burst.explode(30);
    this.tweens.add({ targets: this.rover, y: this.baseY - 26, duration: 180, yoyo: true, repeat: 1 });
    this.drawPip(this.turnIndex, true);
    this.time.delayedCall(1100, () => {
      this.turnIndex += 1;
      if (this.turnIndex < TURNS) this.nextTurn();
      else this.finish();
    });
  }

  /**
   * A wrong piece: the rover reads the road aloud. At the gap the note is off, and the road plays
   * on to its end, so that it is heard as a break in the pattern. Then the piece goes home.
   */
  private readAloud(piece: Piece): void {
    const { gap } = this.turn.item;
    const goHome = () => {
      this.tweens.killTweensOf(piece.c);
      piece.c.setAngle(0).setDepth(30);
      this.cells[gap].setVisible(true);
      this.tweens.add({ targets: piece.art, scale: this.stacks ? 1 : TRAY_SCALE, duration: 260 });
      this.sendHome(piece, () => this.handBack());
    };
    // Long enough for the shake to end, also when the gap is the last place.
    this.playRoad(
      this.length,
      () => this.time.delayedCall(400, goHome),
      (i) => {
        this.tweens.add({ targets: this.rover, y: this.baseY - 8, duration: 100, yoyo: true });
        if (i !== gap) return;
        playSour(piece.cell);
        this.tweens.add({ targets: piece.c, angle: { from: -9, to: 9 }, duration: 70, yoyo: true, repeat: 4, onComplete: () => piece.c.setAngle(0) });
      },
    );
  }

  // ------------------------------------------------------------------ help

  /** The tray is the child's again. After the second miss the road is first taken apart. */
  private handBack(): void {
    if (this.tries === 2) {
      this.teach();
      return;
    }
    this.phase = 'ready';
    if (glowsAfter(this.tries)) this.helpIsDue();
  }

  /** Says these lines, and goes on when they are said, or when that has taken too long. */
  private sayThen(lines: Line[], then: () => void): void {
    const { visit, turn } = this;
    void this.heard(lines).then(() => {
      if (visit === this.visit && this.scene.isActive() && this.turn === turn) then();
    });
  }

  /**
   * The part that repeats is framed, once for each time it comes, with its notes. Stacks are
   * counted one by one. Then the right piece glows.
   */
  private teach(): void {
    this.phase = 'helping';
    const done = () => {
      this.phase = 'ready';
      this.helpIsDue();
    };
    const road = this.turn.road;
    if (this.stacks) {
      const known = road.flatMap((cell, i) => (typeof cell === 'number' ? [{ cell, i }] : []));
      const count = (k: number) => {
        if (k >= known.length) {
          done();
          return;
        }
        const { cell, i } = known[k];
        this.frame(i, i + 1, k);
        this.bounce(this.cells[i]);
        playNote(cell);
        say(number(cell));
        this.time.delayedCall(900, () => count(k + 1));
      };
      this.sayThen(stackLines(step(road)), () => count(0));
      return;
    }
    const part = period(road);
    const frames = (k: number) => {
      const from = k * part;
      if (from >= road.length) {
        done();
        return;
      }
      const to = Math.min(from + part, road.length);
      this.frame(from, to, k);
      for (let i = from; i < to; i++) {
        this.time.delayedCall((i - from) * NOTE_MS, () => {
          const cell = road[i];
          this.bounce(this.cells[i]);
          if (cell !== null) playNote(cell);
        });
      }
      this.time.delayedCall(part * NOTE_MS + 300, () => frames(k + 1));
    };
    this.sayThen(lookLines(), () => frames(0));
  }

  /** A frame round the places from `from` up to `to`, and a bracket under them. */
  private frame(from: number, to: number, k: number): void {
    const x = placeX(from, this.length) - SPACING / 2 + 2;
    const w = (to - from) * SPACING - 4;
    const tall = Math.max(...this.turn.road.slice(from, to).map((cell) => (cell === null ? 3 * CUBE_H : cellHeight(cell))));
    const top = this.stacks ? STACK_BASE - tall - 5 : ROAD_TOP - 5;
    const bottom = this.stacks ? STACK_BASE + 46 : ROAD_TOP + BLOCK + 5;
    const colour = k % 2 === 0 ? 0xffffff : C.good;
    const g = this.keep(this.add.graphics().setDepth(8).setName('frame'));
    g.lineStyle(5, colour, 1).strokeRoundedRect(x, top, w, bottom - top, 10);
    if (!this.stacks) {
      g.lineStyle(8, colour, 1).beginPath();
      g.moveTo(x + 6, bottom + 8).lineTo(x + 6, bottom + 22).lineTo(x + w - 6, bottom + 22).lineTo(x + w - 6, bottom + 8).strokePath();
    }
    g.setAlpha(0);
    this.tweens.add({ targets: g, alpha: 1, duration: 200 });
  }

  private helpIsDue(): void {
    this.helpDue = true;
    if (!this.dragging) this.lightRight();
  }

  private lightRight(): void {
    this.putOutLight();
    const right = this.pieces.find((p) => p.cell === this.turn.answer)!;
    this.dimRight = glow(this, right.c, right.w, right.h);
  }

  private putOutLight(): void {
    this.dimRight?.();
    this.dimRight = null;
  }

  private noHelp(): void {
    this.helpDue = false;
    this.putOutLight();
  }

  /**
   * The first turn of a child who has tried none of the game: a ghost finger shows how to drag,
   * once the question has been said and nobody has moved.
   */
  private fingerHint(): void {
    if (!this.firstEver || this.turnIndex > 0) return;
    const { turn, asked } = this;
    this.hint?.remove();
    const still = new Promise<void>((done) => (this.hint = this.time.delayedCall(4500, done)));
    void Promise.all([still, asked]).then(() => {
      if (!this.scene.isActive() || this.turn !== turn || this.asked !== asked) return;
      if (this.phase !== 'ready' || this.tries > 0 || this.dragging || this.finger) return;
      const from = this.pieces[FINGER_FROM];
      const gap = this.cells[turn.item.gap];
      this.finger = this.keep(this.add.circle(from.homeX, from.homeY, 28, 0xffffff, 0.6).setDepth(45).setName('finger'));
      this.tweens.add({
        targets: this.finger,
        x: gap.x,
        y: gap.y,
        duration: 1100,
        ease: 'Sine.easeInOut',
        repeat: 2,
        repeatDelay: 500,
        onComplete: () => this.dropFinger(),
      });
    });
  }

  private dropFinger(): void {
    if (this.finger) this.tweens.killTweensOf(this.finger);
    this.finger?.destroy();
    this.finger = null;
  }

  /** Six small blocks along the top, one for each road. */
  private drawPip(i: number, done: boolean): void {
    const g = this.pips[i];
    g.clear();
    if (done) {
      g.fillStyle(C.fuelDark, 1).fillRoundedRect(-14, -14, 28, 28, 5);
      g.fillStyle(C.fuelLight, 1).fillRoundedRect(-11, -11, 22, 20, 4);
      this.tweens.add({ targets: g, scale: { from: 1.8, to: 1 }, duration: 300, ease: 'Back.easeOut' });
    } else {
      g.lineStyle(3, C.slotEdge, 1).strokeRoundedRect(-14, -14, 28, 28, 5);
    }
  }

  // ---------------------------------------------------------------- finish

  private async award(): Promise<LevelEnd> {
    const end = await bankStars(this.childId, this.levelKey, starsForLaunches(this.firstTryRight, TURNS));
    void syncNow();
    return end;
  }

  /** The level ends on purpose: stars, a few spoken lines, then back to the level path. */
  private finish(): void {
    this.phase = 'end';
    starsScreen(this, this.ending!, () => this.toPath());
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

  /** For the tests: which piece of the tray is the right one. */
  rightPiece(): number {
    return this.turn.options.indexOf(this.turn.answer);
  }
}
