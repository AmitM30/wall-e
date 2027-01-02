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
import { C, H, HEX, button, homeButton, panel, starfield, txt } from '../../core/ui';
import { hush, say } from '../../core/voice';
import { Board, block, drawBlock, drawBoard, type Numbers } from './art';
import {
  PLOTTER_LEVELS,
  SMALL_SIZE,
  judge,
  line,
  moveWords,
  nextPlace,
  plotterStars,
  point,
  same,
  type Answer,
  type Block,
  type Cell,
  type Kind,
  type Picture,
  type PlotterLevel,
  type Step,
} from './levels';
import { START_LINES } from './lines';

/**
 * Pixel Plotter (ages 9-12).
 *
 * Core verb: read a point, across and then up, and put a block there. The blocks of a level's
 * points make a picture, which only comes out if the points are read the right way round.
 * Later: runs from point to point, points below zero, a picture twice the size, and a slide.
 * The rules are in levels.ts, the pictures in pictures.ts and the drawing in art.ts.
 */

const GAME = 'pixel-plotter';
const ENTRY = gameById(GAME);
/** The middle of the column right of the grid, which holds the card and the one line of words. */
const SIDE = 868;
const TOP = 92;
const LEFT = 108;
/** A grid is at most this wide and tall. */
const ROOM = 600;
/** A wrong block stays at least this long before a tap can send it back, and goes by itself after the second time. */
const READ_MS = 900;
const SHOW_MS = 2600;
const REVEAL_MS = 3200;
const IDLE_MS = 12000;
/** Level 4's colours to pick from. */
const TRAY_Y = 470;

/** What the line says as a level starts, and when nobody has done anything for a while. */
const HINT: Record<Kind, { start: string; idle: string }> = {
  point: { start: 'First across, then up.', idle: 'Tap the square for this point.' },
  run: { start: 'Drag from one point to the other.', idle: 'Press on the first point and drag to the other.' },
  double: { start: 'Twice as wide and twice as tall.', idle: 'Pick the colour, then fill the 4 squares.' },
  slide: { start: 'Every block moves the same way.', idle: 'Tap where the bright block goes.' },
};

type Phase = 'select' | 'ready' | 'showing' | 'reveal' | 'end';

interface Grab {
  pointerId: number;
  /** The square the finger came down on, and the one it is on now: null once it has left the grid. */
  anchor: Cell;
  at: Cell | null;
  moved: boolean;
}

export class PlotterScene extends Phaser.Scene {
  private childId = '';
  private visit = 0;
  private phase: Phase = 'select';
  private levelKey = '';
  private level!: PlotterLevel;
  private board!: Board;
  private numbers!: Numbers;
  private pictureIndex = 0;
  private picture!: Picture;
  private stepIndex = 0;
  /** Misses over the whole level, for the stars, and answers and misses on the step in hand. */
  private misses = 0;
  private tries = 0;
  private stepMisses = 0;
  private askedAt = 0;
  private lastTouch = 0;
  private filled: Block[] = [];
  private picked = '';
  private grab: Grab | null = null;
  private firstEver = false;

  /** What belongs to the picture in hand, cleared for the next one. */
  private layer!: Phaser.GameObjects.Container;
  private blocks!: Phaser.GameObjects.Container;
  private wrong: Phaser.GameObjects.Container | null = null;
  private wrongSince = 0;
  private wrongTimer: Phaser.Time.TimerEvent | null = null;
  private hover!: Phaser.GameObjects.Graphics;
  private help!: Phaser.GameObjects.Graphics;
  private helpLater: Phaser.Time.TimerEvent | null = null;
  private card!: Phaser.GameObjects.Container;
  private words!: Phaser.GameObjects.Text;
  private pips!: Phaser.GameObjects.Container;
  private tray: Phaser.GameObjects.Container[] = [];
  /** Level 4: the small grid, and the ring round the block that is asked. */
  private small!: Board;
  private smallRing: Phaser.GameObjects.Graphics | null = null;
  private ghost: Phaser.GameObjects.Arc | null = null;

  constructor() {
    super('Plotter');
  }

  create(): void {
    this.childId = currentProfile().id;
    this.phase = 'select';
    this.grab = null;
    this.wrong = null;
    this.wrongTimer = null;
    this.helpLater = null;
    this.ghost = null;
    this.smallRing = null;
    this.tray = [];

    starfield(this, 50);
    homeButton(this, () => this.goHome());
    this.input.once('pointerdown', unlockAudio);
    // A finger held while the game is hidden has not chosen anything.
    const drop = () => this.dropGrab();
    this.game.events.on(Phaser.Core.Events.HIDDEN, drop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.HIDDEN, drop));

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
    this.level = PLOTTER_LEVELS[this.levelKey];
    this.pictureIndex = 0;
    this.misses = 0;

    const { size, low, kind } = this.level;
    const side = Math.floor(ROOM / size);
    this.board = new Board(LEFT, TOP, side, size, low);
    this.numbers = drawBoard(this, this.board);
    txt(this, LEFT + this.board.width - 50, TOP + this.board.width + 50, 'across \u2192', 22, HEX.dim);
    // Right of the home button, over the top left corner.
    txt(this, LEFT + 66, TOP - 24, 'up \u2191', 22, HEX.dim);
    this.hover = this.add.graphics().setDepth(5);
    this.help = this.add.graphics().setDepth(4);
    this.tweens.add({ targets: this.help, alpha: 0.45, duration: 600, yoyo: true, repeat: -1 });
    this.pips = this.add.container(0, 0);
    this.words = txt(this, SIDE, kind === 'double' ? 590 : 440, '', 26, HEX.ink).setWordWrapWidth(272).setAlign('center');

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    this.firstEver = false;
    const visit = this.visit;
    void getSkillState(this.childId, this.level.skillId).then((s) => {
      if (visit !== this.visit || s.attempts > 0) return;
      this.firstEver = true;
      this.ghostSoon();
    });
    say(START_LINES[this.levelKey]);
    this.startPicture();
    this.words.setText(this.startHint());
  }

  private startHint(): string {
    return this.level.low < 0 ? 'Left of 0 and below 0 are negative.' : HINT[this.level.kind].start;
  }

  private startPicture(): void {
    this.picture = this.level.pictures[this.pictureIndex];
    this.stepIndex = 0;
    this.filled = [];
    this.picked = '';
    this.layer?.destroy();
    this.card?.destroy();
    this.tray = [];
    this.layer = this.add.container(0, 0).setDepth(2);
    this.blocks = this.add.container(0, 0).setDepth(3);
    this.layer.add(this.blocks);
    if (this.level.kind === 'slide') this.layer.addAt(this.add.container(0, 0).setName('old'), 0);
    if (this.level.kind === 'double') this.drawSmall();
    this.drawPips();
    this.startStep();
  }

  private get step(): Step {
    return this.picture.steps[this.stepIndex];
  }

  private startStep(): void {
    this.phase = 'ready';
    this.tries = 0;
    this.stepMisses = 0;
    this.askedAt = this.time.now;
    this.lastTouch = this.time.now;
    this.clearHelp();
    this.drawCard();
  }

  // ------------------------------------------------------------------ card

  /** What is asked, in numbers, in the column beside the grid. */
  private drawCard(): void {
    this.card?.destroy();
    const { kind } = this.level;
    const step = this.step;
    const card = (this.card = this.add.container(0, 0).setName('card'));
    const chip = (x: number, y: number, side: number) => drawBlock(this.add.graphics({ x, y }), step.colour, side);
    const row = (y: number, s: string, size: number, color: string = HEX.ink) => {
      const t = txt(this, SIDE, y, s, size, color);
      // A long point still fits the card.
      t.setScale(Math.min(1, 244 / t.width));
      return t;
    };
    if (kind === 'double') {
      card.add([panel(this, 736, 326, 264, 84), chip(776, 368, 50)]);
      card.add(txt(this, 896, 368, `Block ${point(step.small!)}`, 32));
    } else if (kind === 'run') {
      card.add([panel(this, 736, 112, 264, 228), chip(SIDE - 54, 154, 44), chip(SIDE, 154, 44), chip(SIDE + 54, 154, 44)]);
      card.add([row(216, `From ${point(step.from)}`, 40), row(280, `to ${point(step.to)}`, 40)]);
    } else if (kind === 'slide') {
      card.add([panel(this, 736, 112, 264, 228), chip(SIDE, 156, 56)]);
      card.add(row(214, `Block ${step.old!.n} at ${point(step.old!)}`, 30));
      card.add(row(276, moveWords(this.picture.move!), 36, HEX.fuel));
      this.drawOldMarks();
    } else {
      card.add([panel(this, 736, 112, 264, 228), chip(SIDE, 168, 64)]);
      card.add(row(252, point(step.from), 60));
      card.add(row(306, 'across, up', 24, HEX.dim));
    }
  }

  /** Level 5: the old picture, faint, each block with its number, and the one in hand lit. */
  private drawOldMarks(): void {
    const marks = this.layer.getByName('old') as Phaser.GameObjects.Container;
    marks.removeAll(true);
    this.picture.steps.forEach((s, i) => {
      const old = s.old!;
      const { x, y } = this.board.spot(old);
      const g = block(this, this.board, { ...old, colour: s.colour }).setAlpha(i === this.stepIndex ? 1 : 0.3);
      marks.add(g);
      if (i === this.stepIndex) {
        const ring = this.add.graphics({ x, y });
        ring.lineStyle(4, 0xffffff, 1).strokeRoundedRect(-this.board.side / 2, -this.board.side / 2, this.board.side, this.board.side, 12);
        this.tweens.add({ targets: ring, alpha: 0.3, duration: 500, yoyo: true, repeat: -1 });
        marks.add(ring);
      }
      marks.add(txt(this, x, y, String(old.n), 22, i === this.stepIndex ? HEX.dark : HEX.ink));
    });
  }

  /** Level 4: the small picture, numbered, with the block that is asked ringed, and the tray of its colours. */
  private drawSmall(): void {
    const small = new Board(778, 112, 30, SMALL_SIZE, 0);
    this.layer.add(drawBoard(this, small, 16).all);
    this.small = small;
    for (const s of this.picture.steps) this.layer.add(block(this, small, { ...s.small!, colour: s.colour }));
    this.smallRing = this.add.graphics();
    this.smallRing.lineStyle(4, 0xffffff, 1).strokeRoundedRect(-17, -17, 34, 34, 8);
    this.tweens.add({ targets: this.smallRing, alpha: 0.3, duration: 500, yoyo: true, repeat: -1 });
    this.layer.add(this.smallRing);

    const colours = [...new Set(this.picture.steps.map((s) => s.colour))].sort();
    this.tray = colours.map((colour, i) => {
      const swatch = button(this, SIDE + (i - (colours.length - 1) / 2) * 88, TRAY_Y, 76, 76, '', () => this.pick(colour), {
        fill: C.panel,
        edge: C.panelEdge,
      });
      swatch.add(drawBlock(this.add.graphics(), colour, 60));
      swatch.setData('colour', colour).setName(`colour-${colour}`);
      this.layer.add(swatch);
      return swatch;
    });
  }

  private pick(colour: string): void {
    if (this.phase === 'end' || this.phase === 'reveal') return;
    this.picked = colour;
    this.lastTouch = this.time.now;
    this.tray.forEach((swatch) => {
      const on = swatch.getData('colour') === colour;
      swatch.setScale(on ? 1.15 : 1).setAlpha(on ? 1 : 0.6);
    });
  }

  private nudgeTray(words: string): void {
    this.words.setText(words);
    // From its own place, so that one hop on top of another does not leave the tray higher.
    this.tweens.killTweensOf(this.tray);
    this.tray.forEach((swatch) => swatch.setY(TRAY_Y));
    this.tweens.add({ targets: this.tray, y: TRAY_Y - 10, duration: 130, yoyo: true, repeat: 2 });
  }

  // ------------------------------------------------------------------ fingers

  /** Where a finger is, on the game's own 1024 by 768. */
  private fingerAt(p: Phaser.Input.Pointer): { x: number; y: number } {
    return { x: p.worldX, y: p.worldY };
  }

  /** The square under a finger, holding on to the one it is on. */
  private squareAt(p: Phaser.Input.Pointer, current: Cell | null): Cell | null {
    const { x, y } = this.fingerAt(p);
    const { col, row } = this.board.places(x, y);
    const { low, size } = this.board;
    const held = current && { x: current.x - low, y: current.y - low };
    const place = nextPlace(size, held, col, row);
    return place && { x: place.x + low, y: place.y + low };
  }

  private onDown(p: Phaser.Input.Pointer): void {
    unlockAudio();
    if (this.phase === 'end' || this.phase === 'select') return;
    const square = this.squareAt(p, null);
    if (!square) return;
    this.lastTouch = this.time.now;
    // The wrong block has been read: the next tap sends it back, and counts.
    if (this.phase === 'showing' && this.time.now - this.wrongSince >= READ_MS) this.sendBack();
    if (this.phase !== 'ready') return;
    // A finger that is sliding keeps the block. One that only rests gives way to the next.
    if (this.grab?.moved) return;
    this.dropGhost();
    this.grab = { pointerId: p.id, anchor: square, at: square, moved: false };
    sfx.pick();
    this.drawHover();
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const grab = this.grab;
    if (!grab || p.id !== grab.pointerId) return;
    const was = grab.at;
    grab.at = this.squareAt(p, was);
    this.lastTouch = this.time.now;
    if (was && grab.at && same(was, grab.at)) return;
    grab.moved ||= !grab.at || !same(grab.at, grab.anchor);
    if (grab.at) sfx.snap(Math.abs(grab.at.x + grab.at.y) % 8);
    this.drawHover();
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const grab = this.grab;
    if (!grab || p.id !== grab.pointerId) return;
    this.onMove(p);
    const { anchor, at } = grab;
    this.dropGrab();
    // Off the grid, or taken away by the system: nothing was chosen.
    if (this.phase !== 'ready' || !at || p.wasCanceled) return;
    this.answer(anchor, at);
  }

  private dropGrab(): void {
    this.grab = null;
    if (this.hover?.scene) this.hover.clear();
    this.litNumbers(null);
  }

  /** The column and the row under the finger, lit lightly, with their numbers. */
  private drawHover(): void {
    const g = this.hover.clear();
    const grab = this.grab;
    this.litNumbers(grab?.at ?? null);
    if (!grab?.at) return;
    const { left, top, side, width } = this.board;
    const { x, y } = this.board.spot(grab.at);
    g.fillStyle(0xffffff, 0.12).fillRect(x - side / 2, top, side, width).fillRect(left, y - side / 2, width, side);
    // On a run, the squares that letting go would fill.
    const cells = this.level.kind === 'run' || this.level.kind === 'double' ? this.held(grab.anchor, grab.at) : [grab.at];
    for (const cell of cells) {
      const s = this.board.spot(cell);
      g.fillStyle(0xffffff, 0.35).fillRoundedRect(s.x - side * 0.45, s.y - side * 0.45, side * 0.9, side * 0.9, side * 0.22);
    }
  }

  private held(a: Cell, b: Cell): Cell[] {
    if (this.level.kind === 'run') return a.x === b.x || a.y === b.y ? line(a, b) : [a, b];
    const cells: Cell[] = [];
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
      for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) cells.push({ x, y });
    }
    return cells;
  }

  private litNumbers(cell: Cell | null): void {
    if (!this.numbers?.across[0]?.scene) return;
    const { low } = this.board;
    this.numbers.across.forEach((t, i) => t.setColor(cell && cell.x - low === i ? HEX.fuel : HEX.dim));
    this.numbers.up.forEach((t, i) => t.setColor(cell && cell.y - low === i ? HEX.fuel : HEX.dim));
  }

  // ------------------------------------------------------------------ answers

  private answer(a: Cell, b: Cell): void {
    const { kind } = this.level;
    if (kind === 'double' && !this.picked) return this.nudgeTray('First pick the colour of the small block.');
    const result = judge(kind, this.step, a, b, kind === 'double' ? this.picked : this.step.colour, this.filled);
    switch (result.verdict) {
      case 'nothing':
        this.words.setText(HINT[kind].idle);
        return;
      case 'colour':
        this.nudgeTray('Use the colour of the small block.');
        this.showWrong(result, null);
        return;
      case 'partial':
        this.place(result.blocks);
        return;
    }
    const right = result.verdict === 'right';
    this.tries += 1;
    void recordAttempt({
      childId: this.childId,
      skillId: this.level.skillId,
      itemKey: this.levelKey,
      difficulty: this.level.difficulty,
      correct: right,
      firstTry: this.tries === 1,
      responseMs: this.time.now - this.askedAt,
      gameId: GAME,
    });
    this.askedAt = this.time.now;
    if (right) this.landed(result.blocks);
    else this.missed(result, a, b);
  }

  /** Blocks drop in from above, one after the other along a run. */
  private place(blocks: Block[]): void {
    this.filled.push(...blocks);
    blocks.forEach((b, i) => {
      const g = block(this, this.board, b);
      const y = g.y;
      g.y -= 50;
      g.setScale(0.6).setData('cell', { x: b.x, y: b.y });
      this.blocks.add(g);
      this.tweens.add({ targets: g, y, scale: 1, duration: 300, delay: i * 45, ease: 'Bounce.easeOut' });
      this.time.delayedCall(i * 45, () => sfx.snap(i));
    });
    const last = this.board.spot(blocks[blocks.length - 1]);
    const sparks = this.add
      .particles(last.x, last.y, 'spark', {
        speed: { min: 60, max: 180 },
        lifespan: 400,
        scale: { start: 0.9, end: 0 },
        tint: [C.fuelLight, C.hull],
        emitting: false,
      })
      .setDepth(20);
    sparks.explode(10);
    this.time.delayedCall(600, () => sparks.destroy());
  }

  private landed(blocks: Block[]): void {
    this.place(blocks);
    const { old, from } = this.step;
    this.words.setText(old ? `${point(old)} \u2192 ${point(from)}` : '');
    this.stepIndex += 1;
    if (this.stepIndex < this.picture.steps.length) this.startStep();
    else this.reveal();
  }

  /** The block lands where it was put and says its own point, for long enough to read, and goes back. */
  private missed(result: Answer, a: Cell, b: Cell): void {
    this.misses += 1;
    this.stepMisses += 1;
    sfx.boing();
    const step = this.step;
    const { kind } = this.level;
    // Which squares say their point: on a run the ends that are wrong.
    let labels = [result.blocks[0]];
    let words: string;
    if (kind === 'run') {
      const ends = [step.from, step.to];
      labels = [a, b].filter((c) => !ends.some((e) => same(e, c))).map((c) => ({ ...c, colour: step.colour }));
      words = `We asked from ${point(step.from)} to ${point(step.to)}.`;
    } else if (kind === 'slide') {
      const went = { x: b.x - step.old!.x, y: b.y - step.old!.y };
      words = `That is ${moveWords(went)}. We need ${moveWords(this.picture.move!)}.`;
    } else if (kind === 'double') {
      words = 'Twice as far across, and twice as far up.';
    } else {
      words = `That is ${point(b)}. We asked for ${point(step.from)}.`;
    }
    this.words.setText(words);
    this.showWrong(result, labels);
    if (this.stepMisses >= 2) this.showHelp(a, b);
  }

  private showWrong(result: Answer, labels: Cell[] | null): void {
    this.sendBack();
    this.phase = 'showing';
    this.wrongSince = this.time.now;
    const wrong = (this.wrong = this.add.container(0, 0).setDepth(30).setName('wrong'));
    for (const b of result.blocks) {
      const g = block(this, this.board, b);
      wrong.add(g);
      this.tweens.add({ targets: g, angle: { from: -8, to: 8 }, duration: 80, yoyo: true, repeat: 3, onComplete: () => g.setAngle(0) });
    }
    for (const cell of labels ?? []) {
      const at = this.board.spot(cell);
      const label = txt(this, 0, 0, point(cell), 28, HEX.dark);
      const w = label.width + 22;
      // Above the block, or below it in the top row, and never off the screen.
      const y = at.y - this.board.side * 0.95 < TOP ? at.y + this.board.side * 0.95 : at.y - this.board.side * 0.95;
      const back = this.add.graphics();
      back.fillStyle(C.hull, 1).fillRoundedRect(-w / 2, -21, w, 42, 12);
      wrong.add(this.add.container(Phaser.Math.Clamp(at.x, w / 2 + 4, 1020 - w / 2), Math.min(y, H - 24), [back, label]));
    }
    this.wrongTimer = this.time.delayedCall(labels ? SHOW_MS : 700, () => this.sendBack());
  }

  private sendBack(): void {
    this.wrongTimer?.remove();
    this.wrongTimer = null;
    const wrong = this.wrong;
    if (!wrong) return;
    this.wrong = null;
    this.tweens.add({ targets: wrong, alpha: 0, duration: 200, onComplete: () => wrong.destroy() });
    if (this.phase === 'showing') this.phase = 'ready';
    this.askedAt = this.time.now;
    this.lastTouch = this.time.now;
  }

  // ------------------------------------------------------------------ help

  /** After a second miss: the column lights, and a moment later the row. For a run, of the end that was wrong. */
  private showHelp(a: Cell, b: Cell): void {
    const step = this.step;
    const ends = [step.from, step.to];
    const hit = (c: Cell) => same(c, a) || same(c, b);
    const target = this.level.kind === 'run' ? (ends.find((e) => !hit(e)) ?? step.from) : step.from;
    // A block of level 4 is two squares wide and two tall.
    const span = this.level.kind === 'double' ? 2 : 1;
    const { left, top, side, width } = this.board;
    const { x, y } = this.board.spot(target);
    this.clearHelp();
    const g = this.help;
    g.fillStyle(C.fuelLight, 0.4).fillRect(x - side / 2, top, side * span, width);
    this.helpLater = this.time.delayedCall(1200, () => {
      g.fillStyle(C.fuelLight, 0.4).fillRect(left, y + side / 2 - side * span, width, side * span);
    });
  }

  private clearHelp(): void {
    this.helpLater?.remove();
    this.helpLater = null;
    this.help.clear();
  }

  /** The first time ever: a ghost finger does what is asked, the way it is read. */
  private ghostSoon(): void {
    this.time.delayedCall(1800, () => {
      if (!this.firstEver || this.phase !== 'ready' || this.grab || this.pictureIndex > 0 || this.stepIndex > 0 || this.tries > 0) return;
      const step = this.step;
      const { kind } = this.level;
      const path: Cell[] =
        kind === 'run' || kind === 'double'
          ? [step.from, step.to]
          : kind === 'slide'
            ? [step.old!, { x: step.from.x, y: step.old!.y }, step.from]
            : [{ x: 0, y: 0 }, { x: step.from.x, y: 0 }, step.from];
      const spots = path.map((c) => this.board.spot(c));
      if (kind === 'double') {
        const swatch = this.tray.find((s) => s.getData('colour') === step.colour)!;
        spots.unshift({ x: swatch.x, y: swatch.y });
      }
      const finger = (this.ghost = this.add.circle(spots[0].x, spots[0].y, 24, 0xffffff, 0.65).setDepth(45).setName('ghost'));
      this.tweens.chain({
        targets: finger,
        loop: 1,
        tweens: [
          { x: spots[0].x, y: spots[0].y, scale: { from: 1.5, to: 1 }, duration: 500 },
          ...spots.slice(1).map((s) => ({ x: s.x, y: s.y, duration: 900, ease: 'Sine.easeInOut' })),
          { scale: 0.7, duration: 220, yoyo: true, hold: 200 },
        ],
        onComplete: () => this.dropGhost(),
      });
    });
  }

  private dropGhost(): void {
    if (!this.ghost) return;
    this.tweens.killTweensOf(this.ghost);
    this.ghost.destroy();
    this.ghost = null;
  }

  update(): void {
    if (this.smallRing?.active && (this.phase === 'ready' || this.phase === 'showing')) {
      const at = this.small.spot(this.step.small!);
      this.smallRing.setPosition(at.x, at.y);
    }
    if (this.phase !== 'ready' || this.grab || this.time.now - this.lastTouch < IDLE_MS) return;
    this.lastTouch = this.time.now;
    this.words.setText(HINT[this.level.kind].idle);
    this.tweens.add({ targets: this.words, scale: 1.12, duration: 300, yoyo: true, repeat: 2 });
  }

  // ------------------------------------------------------------------ pictures

  /** Three small boxes at the top: each shows its picture once it is done. */
  private drawPips(): void {
    this.pips.removeAll(true);
    this.level.pictures.forEach((picture, i) => {
      const x = SIDE + (i - 1) * 82;
      const g = this.add.graphics();
      g.fillStyle(C.panel, 1).fillRoundedRect(x - 36, 20, 72, 72, 10);
      g.lineStyle(3, i === this.pictureIndex ? C.fuelLight : C.panelEdge, 1).strokeRoundedRect(x - 36, 20, 72, 72, 10);
      if (i < this.pictureIndex) this.miniature(g, picture, x, 56);
      this.pips.add(g);
    });
  }

  private miniature(g: Phaser.GameObjects.Graphics, picture: Picture, x: number, y: number): void {
    const blocks = picture.steps.flatMap((s) => s.blocks);
    const xs = blocks.map((b) => b.x);
    const ys = blocks.map((b) => b.y);
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    const side = 64 / Math.max(Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1);
    for (const b of blocks) drawBlock(g, b.colour, side * 1.1, x + (b.x - mid.x) * side, y - (b.y - mid.y) * side);
  }

  /** The picture is whole: it says what it is and does a wave. */
  private reveal(): void {
    this.phase = 'reveal';
    this.clearHelp();
    this.dropGrab();
    sfx.chime();
    const done = this.pictureIndex === this.level.pictures.length - 1;
    // Saved the moment the last block is in: the home button may be tapped while the picture still shows.
    const ending = done ? this.award() : null;
    this.card.destroy();
    this.card = this.add.container(0, 0).setName('card');
    // Level 4 keeps its small picture: the name goes where the asked block stood, and the colours go.
    const small = this.level.kind === 'double';
    const name = txt(this, SIDE, small ? 368 : 220, `${this.picture.name}!`, 38, HEX.good);
    name.setScale(Math.min(1, 250 / name.width));
    this.card.add([small ? panel(this, 736, 326, 264, 84) : panel(this, 736, 112, 264, 228), name]);
    this.tray.forEach((swatch) => swatch.setVisible(false));
    this.words.setText('');
    (this.layer.getByName('old') as Phaser.GameObjects.Container | null)?.setAlpha(0);
    const made = this.blocks.list as Phaser.GameObjects.Graphics[];
    made.forEach((g) => {
      const col = this.board.places(g.x, g.y).col;
      this.tweens.add({ targets: g, y: g.y - 14, duration: 220, yoyo: true, repeat: 1, delay: 350 + col * 60, ease: 'Sine.easeOut' });
    });
    this.time.delayedCall(REVEAL_MS, () => {
      if (ending) this.finish(ending);
      else {
        this.pictureIndex += 1;
        this.startPicture();
        this.words.setText(this.startHint());
      }
    });
  }

  // ---------------------------------------------------------------- finish

  private finish(ending: Promise<LevelEnd>): void {
    this.phase = 'end';
    starsScreen(this, ending, () => this.toPath());
  }

  private async award(): Promise<LevelEnd> {
    const end = await bankStars(this.childId, this.levelKey, plotterStars(this.misses));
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

  /** For the tests: what is asked now, and where a square is on screen. */
  ask(): (Step & { picture: number; index: number; of: number }) | null {
    if (this.phase !== 'ready') return null;
    return { ...this.step, picture: this.pictureIndex, index: this.stepIndex, of: this.picture.steps.length };
  }

  spot(cell: Cell): { x: number; y: number } {
    return this.board.spot(cell);
  }
}
