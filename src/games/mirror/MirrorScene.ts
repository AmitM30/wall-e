import * as Phaser from 'phaser';
import { PALETTE, drawAvatar } from '../../core/avatars';
import { gameById } from '../../core/catalog';
import type { LevelEnd } from '../../core/endLines';
import { glowsAfter } from '../../core/glow';
import { bankStars } from '../../core/levelEnd';
import { levelPath } from '../../core/levelPath';
import { currentProfile } from '../../core/profiles';
import { getSkillState, recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { getStars } from '../../core/stars';
import { starsScreen } from '../../core/starsScreen';
import { syncNow } from '../../core/sync';
import { C, W, homeButton, panel } from '../../core/ui';
import { hush, say, type Line } from '../../core/voice';
import { starsForLaunches } from '../make10/levels';
import {
  FOLD_AT,
  SPEAKER_AT,
  block,
  boardFor,
  drawMirror,
  drawPip,
  drawPlaces,
  foldArt,
  gapMark,
  hintBlock,
  makeBlocks,
  placeAt,
  sky,
  smallPicture,
  trayAt,
  type Board,
} from './art';
import {
  MIRROR_LEVELS,
  coloursOf,
  colOf,
  fold,
  isGiven,
  isWhole,
  itemsFor,
  nextPicture,
  rowOf,
  tapPlace,
  toPlace,
  turnFor,
  twins,
  type Built,
  type Fold,
  type MirrorItem,
  type MirrorLevel,
  type Turn,
} from './levels';
import { ASK, ASK_ALL, FOLD, IDEA_LINES, NO_MATCH, nameLine } from './lines';
import { PACKS, PICTURES, type Pack } from './pictures';
import { crossed, paint, startStroke, takeBack, type Stroke } from './stroke';

/**
 * Mirror Blocks (ages 4-7).
 *
 * Core verb: tap places, or slide a finger over them, to build the other side of a picture,
 * then press the round button to fold it over. Blocks that match click together; those that do not, and twins that are not
 * there, wobble and stay to be fixed. There is no fail state and no reading.
 * The rules are in levels.ts, the pictures in pictures.ts and the drawing in art.ts.
 */

const GAME = 'mirror-blocks';
const ENTRY = gameById(GAME);
/** The picture on the card of each pack. */
const EMBLEMS: Record<Pack, string> = { adventure: 'fort', animals: 'owl', space: 'big-rocket' };
/** A press this far outside the board still means the place at its edge. */
const NEAR = 24;
/** A finger may wander this far out of the place it pressed, as a part of the place. */
const SLIP = 0.3;
/** A finger that has gone this far, as a part of a place, and into another place, paints. */
const SLIDE = 0.4;
/** The sounds of a stroke come no closer together than this, so that they do not rattle. */
const SOUND_APART_MS = 90;
/** After a tap, a finger that has been down longer than this is a resting hand, and puts nothing in. */
const RESTING_MS = 500;
/** With no touch for this long something is said, and the fold button may ask once more after the second time. */
const IDLE_MS = 4000;
const AGAIN_MS = 10000;
/** At most this often for one picture does the fold button ask. */
const ASKS = 2;
/** The longest the voice is waited for: some devices never say that a sentence is over. */
const SPEECH_MS = 6000;
/** How long before the ghost finger shows the move, and how long it stays at each place it taps. */
const HINT_MS = 4000;
const HINT_TAP_MS = 1100;

/** Where a finger is on the game's canvas. The one place that reads it. */
const fingerAt = (p: Phaser.Input.Pointer): { x: number; y: number } => ({ x: p.worldX, y: p.worldY });

type Phase = 'select' | 'pack' | 'build' | 'folding' | 'whole' | 'end';

export class MirrorScene extends Phaser.Scene {
  private childId = '';
  private avatar = 0;
  private visit = 0;
  private phase: Phase = 'select';
  private levelKey = '';
  private level!: MirrorLevel;
  private items: MirrorItem[] = [];
  private item!: MirrorItem;
  private turn!: Turn;
  private board!: Board;
  private built: Built = new Map();
  private colour = '';
  private turnIndex = 0;
  private folds = 0;
  private firstTryRight = 0;
  private played: string[] = [];
  private theta = 0;
  private isNew = false;
  private startedAt = 0;
  private helpDue = false;
  /** Settles when the voice has said the last thing it was given. */
  private spoken: Promise<void> = Promise.resolve();
  /** Goes up with every touch, so that what was waiting to be said after a quiet spell is dropped. */
  private quiet = 0;
  /** How often the fold button has asked for this picture, and whether the level's line has come again. */
  private asks = 0;
  private reminded = false;
  private ending!: Promise<LevelEnd>;
  /** Each finger that is down: the place it pressed, if it is on the board, where and when. */
  private presses = new Map<number, { i: number | null; x: number; y: number; at: number }>();
  /** Whether a block has gone in or out since the last fold. */
  private worked = false;
  private invite: Phaser.Time.TimerEvent | null = null;
  /** Whether this turn still has a move to show, and what is waiting to show it. */
  private hintDue = false;
  private hint: Phaser.Time.TimerEvent | null = null;
  /** The finger that is painting, what it paints, and where it was last. */
  private stroke: { pointerId: number; paint: Stroke; x: number; y: number; movedAt: number } | null = null;
  /** The turns of this level so far. */
  private turns: Turn[] = [];
  private soundAt = 0;

  /** Everything of one turn, destroyed with it. */
  private stage!: Phaser.GameObjects.Container;
  private givenLayer!: Phaser.GameObjects.Container;
  private builtLayer!: Phaser.GameObjects.Container;
  private helpLayer!: Phaser.GameObjects.Container;
  private hints!: Phaser.GameObjects.Container;
  private mirrorLine!: Phaser.GameObjects.Graphics;
  private given = new Map<number, Phaser.GameObjects.Image>();
  private own = new Map<number, Phaser.GameObjects.Image>();
  private tray: Phaser.GameObjects.Container[] = [];
  private foldButton!: Phaser.GameObjects.Container;
  private pips: Phaser.GameObjects.Graphics[] = [];
  private finger: Phaser.GameObjects.Arc | null = null;

  constructor() {
    super('Mirror');
  }

  create(): void {
    const profile = currentProfile();
    this.childId = profile.id;
    this.avatar = profile.avatar;
    this.phase = 'select';
    this.turnIndex = 0;
    this.firstTryRight = 0;
    this.played = [];
    this.turns = [];
    this.presses.clear();
    this.stroke = null;
    this.soundAt = 0;
    this.invite = null;
    this.hint = null;
    this.hintDue = false;
    this.pips = [];
    this.tray = [];
    this.finger = null;

    makeBlocks(this);
    sky(this);
    homeButton(this, () => this.goHome());
    this.input.once('pointerdown', unlockAudio);

    // Two fingers on a button start the scene twice in one frame: only the newest may draw the path.
    const visit = ++this.visit;
    void getStars(this.childId).then((stars) => {
      if (visit !== this.visit || !this.scene.isActive()) return;
      levelPath(this, ENTRY, stars, (index) => this.choosePack(ENTRY.levels[index].key));
    });
  }

  // ------------------------------------------------------------------ pack

  /** Three big pictures, one for each pack. No words. */
  private choosePack(levelKey: string): void {
    this.phase = 'pack';
    const cards = this.add.container(0, 0).setName('packs');
    PACKS.forEach((pack, k) => {
      const x = W / 2 + (k - 1) * 315;
      const picture = PICTURES.find((p) => p.id === EMBLEMS[pack])!;
      const card = this.add.container(x, 400, [panel(this, -140, -150, 280, 300), smallPicture(this, 0, 0, 29, picture)]);
      card.setName(pack).setSize(280, 300);
      this.press(card, () => {
        cards.destroy();
        this.startLevel(levelKey, pack);
      });
      card.setScale(0.8);
      this.tweens.add({ targets: card, scale: 1, duration: 300, delay: k * 90, ease: 'Back.easeOut' });
      cards.add(card);
    });
  }

  /**
   * Makes a thing a button. A press counts only where it began, and one the system
   * takes away does nothing.
   */
  private press(target: Phaser.GameObjects.Container, onPress: () => void): void {
    target.setInteractive({ useHandCursor: true });
    let by: Phaser.Input.Pointer | null = null;
    const rest = target.scale || 1;
    target.on('pointerdown', (p: Phaser.Input.Pointer) => {
      unlockAudio();
      by = p;
      target.setScale(target.scale * 0.95);
    });
    target.on('pointerout', (p: Phaser.Input.Pointer) => {
      if (p === by) by = null;
      target.setScale(target.getData('scale') ?? rest);
    });
    target.on('pointerup', (p: Phaser.Input.Pointer) => {
      target.setScale(target.getData('scale') ?? rest);
      if (p !== by) return;
      by = null;
      if (!p.wasCanceled) onPress();
    });
  }

  // ----------------------------------------------------------------- level

  private startLevel(levelKey: string, pack: Pack): void {
    this.levelKey = levelKey;
    this.level = MIRROR_LEVELS[levelKey];
    this.items = itemsFor(levelKey, pack);
    this.board = boardFor(this.level.size);
    this.phase = 'folding';

    const { turns } = this.level;
    for (let i = 0; i < turns; i++) {
      const g = this.add.graphics({ x: W / 2 + (i - (turns - 1) / 2) * 60, y: 46 });
      drawPip(g, false, i === 0);
      this.pips.push(g);
    }
    this.buildSpeaker();
    this.buildFoldButton();
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    const visit = this.visit;
    void getSkillState(this.childId, this.level.skillId).then((s) => {
      if (visit !== this.visit || !this.scene.isActive()) return;
      this.theta = s.theta;
      this.isNew = s.attempts === 0;
      this.startTurn();
    });
  }

  /** The child's own character: a tap on it says again what is asked. */
  private buildSpeaker(): void {
    const face = this.add.graphics();
    drawAvatar(face, 0, 0, 104, this.avatar);
    const speaker = this.add.container(SPEAKER_AT.x, SPEAKER_AT.y, [face]).setName('speaker');
    speaker.setSize(112, 112);
    this.press(speaker, () => {
      sfx.tap();
      this.tweens.add({ targets: speaker, y: SPEAKER_AT.y - 14, duration: 140, yoyo: true });
      if (this.phase === 'build') this.speak(...this.askLines());
    });
  }

  private ask() {
    return this.level.mirror === 'two' ? ASK_ALL : ASK;
  }

  /** The idea of the level with the first picture, and on level 2, whose help is a touch, whenever asked. */
  private askLines() {
    return this.turnIndex === 0 || this.level.guide === 'twin' ? [IDEA_LINES[this.levelKey], this.ask()] : [this.ask()];
  }

  private buildFoldButton(): void {
    this.foldButton = this.add.container(FOLD_AT.x, FOLD_AT.y, [foldArt(this)]).setName('fold').setDepth(20);
    this.foldButton.setSize(144, 150);
    this.press(this.foldButton, () => this.foldIt());
  }

  // ------------------------------------------------------------------ turn

  private startTurn(): void {
    this.item = nextPicture(this.items, this.theta, this.played, this.isNew);
    this.played.push(this.item.key);
    this.turn = turnFor(this.level, this.item.picture, this.turns);
    this.turns.push(this.turn);
    this.built = new Map();
    this.folds = 0;
    this.helpDue = false;
    this.worked = false;
    this.asks = 0;
    this.reminded = false;
    // The first picture of something new shows the move. Level 2 always does: its help is a touch nobody would guess.
    this.hintDue = this.turnIndex === 0 && (this.isNew || this.level.guide === 'twin');
    this.stopInvite();
    this.dropHint();
    this.presses.clear();
    this.stroke = null;
    this.own.clear();
    this.given.clear();
    this.stage?.destroy();

    const places = this.add.graphics();
    drawPlaces(places, this.board, this.turn.mirror);
    this.hints = this.add.container(0, 0).setName('hints');
    this.builtLayer = this.add.container(0, 0);
    this.givenLayer = this.add.container(0, 0);
    this.helpLayer = this.add.container(0, 0).setName('help');
    this.mirrorLine = this.add.graphics().setName('mirror');
    drawMirror(this.mirrorLine, this.board, this.turn.mirror);
    this.tweens.add({ targets: this.mirrorLine, alpha: 0.6, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.stage = this.add.container(0, 0, [places, this.hints, this.givenLayer, this.builtLayer, this.helpLayer, this.mirrorLine]);
    this.stage.setDepth(5);

    const { cell } = this.board;
    this.turn.target.forEach((letter, i) => {
      if (letter === '.') return;
      const { x, y } = placeAt(this.board, i);
      if (isGiven(this.turn, i)) {
        const b = block(this, x, y, cell - 4, letter);
        const scale = b.scale;
        b.setScale(0);
        this.tweens.add({ targets: b, scale, duration: 260, delay: 60 + 25 * (rowOf(this.turn, i) + colOf(this.turn, i)), ease: 'Back.easeOut' });
        this.givenLayer.add(b);
        this.given.set(i, b);
      } else if (this.level.guide === 'outline') {
        this.hints.add(hintBlock(this, x, y, cell, letter));
      }
    });
    this.buildTray();
    this.showFoldButton();

    this.time.delayedCall(700, () => {
      this.phase = 'build';
      this.startedAt = this.time.now;
      if (this.turnIndex === 0) this.speak(...this.askLines());
      if (this.hintDue) this.waitHint();
      this.waitQuiet();
    });
  }

  private buildTray(): void {
    this.tray.forEach((c) => c.destroy());
    this.tray = [];
    const colours = coloursOf(this.turn);
    this.colour = colours[0];
    if (!this.level.tray) return;
    colours.forEach((letter, k) => {
      const { x, y } = trayAt(k, colours.length);
      const light = this.add.graphics().setName('glow').setVisible(false);
      for (const [pad, alpha] of [
        [12, 0.2],
        [8, 0.4],
        [4, 0.85],
      ]) light.fillStyle(0xffffff, alpha).fillRoundedRect(-52 - pad, -52 - pad, 104 + 2 * pad, 104 + 2 * pad, 18 + pad);
      this.tweens.add({ targets: light, alpha: 0.35, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const ring = this.add.graphics().setName('ring');
      const c = this.add.container(x, y, [light, ring, block(this, 0, 0, 82, letter)]).setName(`tray-${letter}`).setDepth(20);
      c.setSize(108, 108).setData('letter', letter).setInteractive({ useHandCursor: true });
      // Picked as the finger comes down, so that it can be dragged on to the board at once.
      c.on('pointerdown', () => {
        unlockAudio();
        sfx.pick();
        this.colour = letter;
        this.showPicked();
      });
      this.tray.push(c);
    });
    this.showPicked();
  }

  private showPicked(): void {
    for (const c of this.tray) {
      const picked = c.getData('letter') === this.colour;
      const ring = (c.getByName('ring') as Phaser.GameObjects.Graphics).clear();
      ring.fillStyle(C.panel, 1).fillRoundedRect(-52, -52, 104, 104, 18);
      ring.lineStyle(picked ? 8 : 2, picked ? 0xffffff : C.panelEdge, 1).strokeRoundedRect(-52, -52, 104, 104, 18);
      c.setData('picked', picked).setData('scale', picked ? 1.1 : 1).setScale(picked ? 1.1 : 1);
    }
  }

  /** Dim until there is a block on the child's side: there is nothing to fold over to yet. */
  private showFoldButton(): void {
    const ready = this.built.size > 0;
    this.foldButton.setAlpha(ready ? 1 : 0.45).setData('ready', ready);
  }

  private speak(...lines: Line[]): void {
    this.spoken = say(...lines);
  }

  private stopInvite(): void {
    this.quiet += 1;
    this.invite?.remove();
    this.invite = null;
    if (!this.foldButton) return;
    this.tweens.killTweensOf(this.foldButton);
    this.foldButton.setScale(1);
  }

  /** Starts the wait for a quiet spell. Nothing follows a miss until the child has changed something. */
  private waitQuiet(ms = IDLE_MS): void {
    this.stopInvite();
    if (this.phase !== 'build' || (this.folds > 0 && !this.worked)) return;
    const { quiet } = this;
    this.invite = this.time.delayedCall(ms, () => {
      // Never into another sentence.
      const latest = new Promise<void>((done) => this.time.delayedCall(SPEECH_MS, done));
      void Promise.race([this.spoken, latest]).then(() => {
        if (quiet === this.quiet && this.scene.isActive() && this.phase === 'build' && !this.stroke) this.afterQuiet();
      });
    });
  }

  /**
   * With as many blocks in as the picture needs, the button asks to be pressed: it breathes,
   * and "Fold it!". With fewer that would end in a miss, so the level's line comes again
   * instead, once. The button is lit from the first block, and may be pressed at any time.
   */
  private afterQuiet(): void {
    if (this.built.size < toPlace(this.turn)) {
      // A ghost finger that is due says it better than words.
      if (!this.reminded && !this.hintDue) this.speak(...this.askLines());
      this.reminded = true;
      return;
    }
    // While help shows what is wrong, that comes first.
    if (this.asks >= ASKS || (this.helpDue && !isWhole(fold(this.turn, this.built)))) return;
    this.asks += 1;
    this.tweens.add({ targets: this.foldButton, scale: 1.1, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.speak(FOLD);
    const { quiet } = this;
    if (this.asks < ASKS) {
      this.invite = this.time.delayedCall(AGAIN_MS, () => {
        if (quiet !== this.quiet || this.phase !== 'build' || this.stroke) return;
        this.tweens.killTweensOf(this.foldButton);
        this.foldButton.setScale(1);
        this.afterQuiet();
      });
    }
  }

  // ----------------------------------------------------------------- taps

  /** The place under a point, or the one at the edge for a near miss. */
  private placeUnder(x: number, y: number): number | null {
    const { left, top, cell, size } = this.board;
    const wide = size * cell;
    if (x < left - NEAR || x > left + wide + NEAR || y < top - NEAR || y > top + wide + NEAR) return null;
    const at = (v: number) => Phaser.Math.Clamp(Math.floor(v / cell), 0, size - 1);
    return at(y - top) * size + at(x - left);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    unlockAudio();
    this.dropHint();
    this.stopInvite();
    // A stroke that has stood still is a resting hand: the new finger is the child's.
    if (this.stroke && this.time.now - this.stroke.movedAt >= RESTING_MS) this.endResting();
    // While one finger paints, no other does anything on the board.
    if (this.phase !== 'build' || this.stroke) return;
    const { x, y } = fingerAt(p);
    const i = this.placeUnder(x, y);
    // A place that a finger is already on waits for that one.
    if (i !== null && [...this.presses.values()].some((press) => press.i === i)) return;
    this.presses.set(p.id, { i, x, y, at: this.time.now });
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.phase !== 'build' || !p.isDown) return;
    if (this.stroke) {
      if (p.id === this.stroke.pointerId) this.sweep(p);
      return;
    }
    const press = this.presses.get(p.id);
    if (!press) return;
    const to = fingerAt(p);
    const way = crossed(this.board, press, to).filter((i) => !isGiven(this.turn, i));
    // A press on a place of the child's own becomes a stroke once it has slid into another.
    // One that began anywhere else, on the given side, the line, a colour or off the board,
    // starts to paint at the first place of the child's side it enters.
    const own = press.i !== null && !isGiven(this.turn, press.i) ? press.i : null;
    if (own === null) {
      if (way.length === 0) return;
    } else if (Math.hypot(to.x - press.x, to.y - press.y) < this.board.cell * SLIDE || !way.some((i) => i !== own)) {
      return;
    }
    // A finger that was resting on the board does nothing now.
    this.presses.clear();
    this.stroke = { pointerId: p.id, paint: startStroke(this.colour), x: press.x, y: press.y, movedAt: this.time.now };
    this.sweep(p, own === null ? [] : [own]);
  }

  private endResting(): void {
    const changed = takeBack(this.built, this.stroke!.paint);
    this.stroke = null;
    if (changed.length === 0) return;
    changed.forEach((i) => this.redraw(i));
    this.changed(false);
  }

  /** The painting finger has moved: every place on its way changes, if it has not already. */
  private sweep(p: Phaser.Input.Pointer, first: number[] = []): void {
    const stroke = this.stroke!;
    const to = fingerAt(p);
    const way = [...first, ...crossed(this.board, stroke, to)];
    stroke.x = to.x;
    stroke.y = to.y;
    const places = stroke.paint.seen.size;
    const changed = way.flatMap((i) => paint(this.turn, this.built, stroke.paint, i));
    if (stroke.paint.seen.size > places) stroke.movedAt = this.time.now;
    if (changed.length === 0) return;
    changed.forEach((i) => this.redraw(i));
    this.changed(!stroke.paint.erases);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    this.lift(p);
    this.waitQuiet();
    // A touch that built nothing: the move is shown again after a while.
    if (this.hintDue && this.phase === 'build' && !this.stroke) this.waitHint();
  }

  private lift(p: Phaser.Input.Pointer): void {
    if (this.stroke?.pointerId === p.id) {
      // The way to where it lifted, unless the system took the touch away.
      if (this.phase === 'build' && !p.wasCanceled) this.sweep(p);
      this.stroke = null;
      return;
    }
    const i = this.presses.get(p.id)?.i;
    this.presses.delete(p.id);
    if (i === undefined || i === null || this.phase !== 'build' || p.wasCanceled) return;
    const { x, y } = placeAt(this.board, i);
    const at = fingerAt(p);
    const reach = this.board.cell * (0.5 + SLIP);
    // Slid well away: the child thought better of it. A near miss at the edge stays a tap.
    if (this.placeUnder(at.x, at.y) !== i && Math.max(Math.abs(at.x - x), Math.abs(at.y - y)) > reach) return;
    this.tap(i);
    for (const [id, press] of this.presses) if (this.time.now - press.at > RESTING_MS) this.presses.delete(id);
  }

  private tap(i: number): void {
    const given = this.given.get(i);
    if (isGiven(this.turn, i)) {
      if (!given) return;
      sfx.pick();
      this.wiggle(given);
      if (this.level.guide === 'twin') this.lightTwins(i);
      return;
    }
    tapPlace(this.turn, this.built, i, this.colour);
    this.redraw(i);
    this.changed(this.built.has(i));
  }

  /** Draws the child's block of a place anew, or takes it away. */
  private redraw(i: number): void {
    const letter = this.built.get(i);
    const old = this.own.get(i);
    if (old) {
      this.tweens.killTweensOf(old);
      old.destroy();
      this.own.delete(i);
    }
    if (letter) {
      const { x, y } = placeAt(this.board, i);
      const b = block(this, x, y, this.board.cell - 4, letter);
      this.builtLayer.add(b);
      this.own.set(i, b);
      const scale = b.scale;
      b.setScale(scale * 1.35, scale * 0.7);
      this.tweens.add({ targets: b, scaleX: scale, scaleY: scale, duration: 220, ease: 'Back.easeOut' });
    }
  }

  /** After blocks went in or out: their sound, the fold button, and the help that is still due. */
  private changed(put: boolean): void {
    this.worked = true;
    if (this.built.size > 0) this.hintDue = false;
    if (this.time.now - this.soundAt >= SOUND_APART_MS) {
      this.soundAt = this.time.now;
      if (put) sfx.snap(this.built.size % 10);
      else sfx.pick();
    }
    this.showFoldButton();
    if (this.helpDue) this.showHelp();
    this.waitQuiet();
  }

  private wiggle(target: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics): void {
    this.tweens.killTweensOf(target);
    target.setAngle(0);
    this.tweens.add({ targets: target, angle: { from: -11, to: 11 }, duration: 90, yoyo: true, repeat: 4, onComplete: () => target.setAngle(0) });
  }

  /** Level 2: the places a touched block mirrors to light up for a moment. */
  private lightTwins(i: number): void {
    for (const twin of twins(this.turn, i)) {
      const { x, y } = placeAt(this.board, twin);
      const size = this.board.cell - 6;
      const light = this.add.rectangle(x, y, size, size, 0xffffff, 0.75).setName('twin').setData('place', twin);
      this.helpLayer.add(light);
      this.tweens.add({ targets: light, alpha: 0, duration: 400, delay: 700, onComplete: () => light.destroy() });
    }
  }

  // ------------------------------------------------------------------ fold

  private foldIt(): void {
    if (this.phase !== 'build') return;
    if (this.built.size === 0) {
      // Nothing to fold onto yet: it says again what to do, and costs nothing.
      sfx.boing();
      this.wiggle(this.mirrorLine);
      this.speak(this.ask());
      return;
    }
    this.phase = 'folding';
    this.presses.clear();
    this.stroke = null;
    this.dropHint();
    this.stopInvite();
    this.worked = false;
    this.folds += 1;
    const firstTry = this.folds === 1;
    const found = fold(this.turn, this.built);
    const whole = isWhole(found);

    void recordAttempt({
      childId: this.childId,
      skillId: this.level.skillId,
      itemKey: this.item.key,
      difficulty: this.item.difficulty,
      correct: whole,
      firstTry,
      responseMs: this.time.now - this.startedAt,
      gameId: GAME,
    }).then((r) => {
      this.theta = r.state.theta;
    });
    if (whole && firstTry) this.firstTryRight += 1;
    // Saved now, not after the picture has come alive: the home button may be tapped meanwhile.
    if (whole && this.turnIndex === this.level.turns - 1) this.ending = this.award();

    this.noHelp();
    this.foldButton.setAlpha(0.45);
    hush();
    sfx.puff();
    this.foldOver((unfold) => this.clicks(found, () => unfold(() => (whole ? this.alive() : this.fix()))));
  }

  /**
   * The given side turns over the mirror on to the child's side: once, or twice with two
   * mirrors. `landed` is handed what folds it back.
   */
  private foldOver(landed: (unfold: (done: () => void) => void) => void): void {
    const { board, turn } = this;
    const mid = { x: board.left + (board.size * board.cell) / 2, y: board.top + (board.size * board.cell) / 2 };
    const places = [...this.given.keys()];
    const flap = (across: boolean, from: number[]) => {
      const blocks = from.map((i) => {
        const { x, y } = placeAt(board, i);
        const letter = turn.target[i];
        return block(this, across ? x - mid.x : x, across ? y : y - mid.y, board.cell - 4, letter);
      });
      return this.add
        .container(across ? mid.x : 0, across ? 0 : mid.y, blocks)
        .setDepth(30)
        .setAlpha(0.62)
        .setName('flap');
    };
    const over = (c: Phaser.GameObjects.Container, across: boolean, to: number, done: () => void) =>
      this.tweens.add({
        targets: c,
        [across ? 'scaleX' : 'scaleY']: to,
        duration: 520,
        ease: 'Sine.easeInOut',
        onComplete: done,
      });

    const across = turn.mirror !== 'flat';
    const first = flap(across, places);
    over(first, across, -1, () => {
      sfx.thud();
      if (turn.mirror !== 'two') {
        landed((done) => over(first, across, 1, () => (first.destroy(), done())));
        return;
      }
      // The whole top half now: the quarter given, and what folded over from it.
      const top = [...places, ...places.map((i) => twins(turn, i)[0])];
      first.setVisible(false);
      const second = flap(false, top);
      over(second, false, -1, () => {
        sfx.thud();
        landed((done) =>
          over(second, false, 1, () => {
            second.destroy();
            first.setVisible(true);
            over(first, true, 1, () => (first.destroy(), done()));
          }),
        );
      });
    });
  }

  /** What the fold found: the blocks that match click one after another, the rest wobble. */
  private clicks(found: Fold, done: () => void): void {
    const apart = Math.min(110, 1300 / Math.max(1, found.matches.length));
    found.matches.forEach((i, k) => {
      this.time.delayedCall(k * apart, () => {
        const b = this.own.get(i)!;
        const { x, y } = placeAt(this.board, i);
        const flash = this.add.rectangle(x, y, this.board.cell - 4, this.board.cell - 4, 0xffffff, 0.9).setDepth(31);
        this.tweens.add({ targets: flash, alpha: 0, scale: 1.25, duration: 300, onComplete: () => flash.destroy() });
        this.tweens.add({ targets: b, scale: b.scale * 1.15, duration: 90, yoyo: true });
        sfx.snap(k % 10);
      });
    });
    const after = found.matches.length * apart + 150;
    this.time.delayedCall(after, () => {
      if (isWhole(found)) return;
      sfx.boing();
      this.speak(NO_MATCH);
      found.wrong.forEach((i) => this.wiggle(this.own.get(i)!));
      found.missing.forEach((i) => {
        const { x, y } = placeAt(this.board, i);
        const gap = gapMark(this, x, y, this.board.cell).setDepth(31).setName('gap');
        this.wiggle(gap);
        this.tweens.add({ targets: gap, alpha: 0, duration: 400, delay: 1300, onComplete: () => gap.destroy() });
      });
    });
    this.time.delayedCall(after + (isWhole(found) ? 100 : 600), done);
  }

  /** Something wobbled: the child fixes it. After a second miss the right places glow. */
  private fix(): void {
    this.phase = 'build';
    this.showFoldButton();
    if (!glowsAfter(this.folds)) return;
    const { visit, turn, folds, spoken } = this;
    // The light follows the voice, but does not wait for ever for one that never says it has finished.
    const latest = new Promise<void>((done) => this.time.delayedCall(2500, done));
    void Promise.race([spoken, latest]).then(() => {
      if (visit !== this.visit || !this.scene.isActive() || this.turn !== turn || this.folds !== folds) return;
      if (this.phase !== 'build') return;
      this.helpDue = true;
      this.showHelp();
    });
  }

  private noHelp(): void {
    this.helpLayer.removeAll(true);
    this.tray.forEach((c) => (c.getByName('glow') as Phaser.GameObjects.Graphics).setVisible(false));
  }

  /**
   * Every place that is not yet right: one that wants a block is ringed in its colour, and a
   * block where there should be none shakes. A block of the child's own stays in sight as it
   * is. The colours still wanted glow in the tray.
   */
  private showHelp(): void {
    this.helpLayer.removeAll(true);
    const { cell } = this.board;
    this.own.forEach((b) => {
      this.tweens.killTweensOf(b);
      b.setAngle(0).setDisplaySize(cell - 4, cell - 4);
    });
    const found = fold(this.turn, this.built);
    for (const i of [...found.missing, ...found.wrong]) {
      const letter = this.turn.target[i];
      if (letter === '.') {
        const b = this.own.get(i)!;
        this.tweens.add({ targets: b, angle: { from: -9, to: 9 }, duration: 160, yoyo: true, repeat: -1 });
        continue;
      }
      const { x, y } = placeAt(this.board, i);
      const ring = this.add.graphics();
      // Light round the place, then the colour as a ring inside its edge. The middle stays clear.
      for (const [pad, alpha] of [
        [9, 0.3],
        [5, 0.6],
        [1, 1],
      ]) ring.lineStyle(4, 0xffffff, alpha).strokeRoundedRect(-cell / 2 - pad, -cell / 2 - pad, cell + 2 * pad, cell + 2 * pad, 10);
      const wide = Math.round(cell * 0.14);
      ring.lineStyle(wide, PALETTE[letter], 1).strokeRect(-cell / 2 + wide / 2, -cell / 2 + wide / 2, cell - wide, cell - wide);
      const light = this.add.container(x, y, [ring]).setData('place', i).setData('letter', letter);
      // An empty place shows its colour in the middle too, small.
      if (!this.built.has(i)) light.add(block(this, 0, 0, cell * 0.36, letter));
      this.helpLayer.add(light);
      this.tweens.add({ targets: light, alpha: 0.55, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const wanted = new Set([...found.missing, ...found.wrong].map((i) => this.turn.target[i]));
    this.tray.forEach((c) => (c.getByName('glow') as Phaser.GameObjects.Graphics).setVisible(wanted.has(c.getData('letter'))));
  }

  // ----------------------------------------------------------------- whole

  /** The picture is whole: it lights up, comes alive for a moment, and the next turn begins. */
  private alive(): void {
    this.phase = 'whole';
    const { picture } = this.turn;
    const { cell } = this.board;
    const mid = { x: W / 2, y: this.board.top + (this.board.size * cell) / 2 };
    this.noHelp();
    this.stopInvite();
    this.hints.destroy();
    this.tray.forEach((c) => this.tweens.add({ targets: c, alpha: 0, duration: 250 }));
    this.tweens.add({ targets: this.foldButton, alpha: 0, duration: 250 });
    this.tweens.killTweensOf(this.mirrorLine);
    this.tweens.add({ targets: this.mirrorLine, alpha: 0, duration: 300 });

    // One thing now, so that it moves as one. On water the reflection is a second thing, which
    // moves as the mirror image of the first. Both are centred on the line.
    const art = this.add.container(mid.x, mid.y).setName('picture');
    const reflection = this.turn.mirror === 'flat' ? this.add.container(mid.x, mid.y).setName('reflection') : null;
    this.stage.add(reflection ? [art, reflection] : art);
    for (const [blocks, into] of [
      [this.given, art],
      [this.own, reflection ?? art],
    ] as const) {
      for (const b of blocks.values()) {
        this.tweens.killTweensOf(b);
        b.setAngle(0).setDisplaySize(cell - 4, cell - 4).setPosition(b.x - mid.x, b.y - mid.y);
        into.add(b);
      }
    }
    const light = this.add.circle(mid.x, mid.y, (this.board.size * cell) / 2, 0xffffff, 0.35).setDepth(29);
    this.tweens.add({ targets: light, alpha: 0, scale: 1.4, duration: 600, onComplete: () => light.destroy() });
    sfx.chime();
    this.sparkle(mid.x, mid.y);
    const spoken = say(nameLine(picture.name));
    this.spoken = spoken;
    this.time.delayedCall(350, () => {
      this.moveSound();
      this.move(art, 1);
      if (reflection) this.move(reflection, -1);
    });

    this.drawPips(this.turnIndex + 1);
    const { visit } = this;
    const shown = new Promise<void>((done) => this.time.delayedCall(2300, done));
    const latest = new Promise<void>((done) => this.time.delayedCall(4000, done));
    void Promise.all([shown, Promise.race([spoken, latest])]).then(() => {
      if (visit !== this.visit || !this.scene.isActive() || this.phase !== 'whole') return;
      this.turnIndex += 1;
      if (this.turnIndex >= this.level.turns) this.finish();
      else {
        this.phase = 'folding';
        this.drawPips(this.turnIndex);
        this.tweens.add({ targets: this.foldButton, alpha: 0.45, duration: 200 });
        this.startTurn();
      }
    });
  }

  private sparkle(x: number, y: number): void {
    const burst = this.add
      .particles(x, y, 'spark', {
        speed: { min: 160, max: 420 },
        lifespan: 800,
        scale: { start: 1.6, end: 0.2 },
        tint: [C.fuelLight, C.good, C.accent, C.hull],
        emitting: false,
      })
      .setDepth(40);
    burst.explode(40);
    this.time.delayedCall(900, () => burst.destroy());
  }

  private moveSound(): void {
    const { move } = this.turn.picture;
    if (move === 'lift') sfx.launch();
    else if (move === 'hop') sfx.boing();
  }

  /** Each picture has its own way of coming alive. `way` is -1 for a reflection: up is down there. */
  private move(art: Phaser.GameObjects.Container, way: 1 | -1): void {
    const { picture } = this.turn;
    const t = { targets: art, yoyo: true, ease: 'Sine.easeInOut' };
    const { y, x } = art;
    switch (picture.move) {
      case 'lift':
        // Less on water, where the reflection goes down as far and must stay on the screen.
        this.tweens.add({ ...t, y: y - (this.turn.mirror === 'flat' ? 35 : 70) * way, duration: 750 });
        break;
      case 'hop':
        this.tweens.add({ ...t, y: y - 55 * way, duration: 260, repeat: 1, ease: 'Quad.easeOut' });
        break;
      case 'flap':
        this.tweens.add({ ...t, scaleX: 0.72, duration: 220, repeat: 3 });
        break;
      case 'sway':
        this.tweens.add({ ...t, angle: { from: 0, to: 9 * way }, duration: 260, repeat: 2 });
        break;
      case 'spin':
        this.tweens.add({ targets: art, angle: 360, duration: 900, ease: 'Cubic.easeInOut' });
        break;
      case 'drive':
        // The way it faces.
        this.tweens.add({ ...t, x: x + (this.turn.turned ? -80 : 80), duration: 600 });
        break;
      case 'blink':
        this.blink(art);
        break;
      default:
        this.tweens.add({ ...t, scale: 1.1, duration: 300, repeat: 2 });
    }
  }

  /** Two blinks: the eyes of the picture shut and open. */
  private blink(art: Phaser.GameObjects.Container): void {
    const { eyes } = this.turn.picture;
    if (!eyes) return;
    const { cell, size } = this.board;
    const lids = eyes.at.map(([c, r]) =>
      block(this, (c + 0.5 - size / 2) * cell, (r + 0.5 - size / 2) * cell, cell - 4, eyes.lid).setVisible(false),
    );
    art.add(lids);
    for (const [delay, shut] of [
      [0, true],
      [200, false],
      [600, true],
      [800, false],
    ] as const) {
      this.time.delayedCall(delay, () => lids.forEach((lid) => lid.setVisible(shut)));
    }
  }

  private drawPips(done: number): void {
    this.pips.forEach((g, i) => drawPip(g, i < done, i === done));
  }

  // ------------------------------------------------------------------ help

  private waitHint(): void {
    this.dropHint();
    this.hint = this.time.delayedCall(HINT_MS, () => this.showHint());
  }

  /**
   * A ghost finger shows the move, as taps: on the place; from level 3 on a colour first; on
   * level 2 first on a block that is given, which lights its twin.
   */
  private showHint(): void {
    const { turn } = this;
    if (this.phase !== 'build' || this.built.size > 0) return;
    const i = turn.target.findIndex((letter, place) => letter !== '.' && !isGiven(turn, place));
    const taps: { x: number; y: number; also?: () => void }[] = [placeAt(this.board, i)];
    const colour = this.tray.find((c) => c.getData('letter') === turn.target[i]);
    if (colour) taps.unshift({ x: colour.x, y: colour.y });
    if (this.level.guide === 'twin') {
      const twin = twins(turn, i)[0];
      taps.unshift({ ...placeAt(this.board, twin), also: () => this.lightTwins(twin) });
    }
    // A dark edge, so that it shows on a white block too.
    const finger = this.add.circle(0, 0, 24, 0xffffff, 1).setStrokeStyle(6, C.sky, 1).setDepth(45).setName('finger').setAlpha(0);
    this.finger = finger;
    let k = 0;
    const next = () => {
      // Three times through, then it is the child's turn.
      if (k === taps.length * 3) return this.dropHint();
      const tap = taps[k++ % taps.length];
      // It comes down on each place, and does not slide from one to the next.
      finger.setPosition(tap.x, tap.y).setScale(1.7).setAlpha(0);
      this.tweens.add({ targets: finger, scale: 1, alpha: 0.75, duration: 300, ease: 'Quad.easeIn', onComplete: () => tap.also?.() });
      this.tweens.add({ targets: finger, alpha: 0, duration: 200, delay: HINT_TAP_MS - 250 });
      this.hint = this.time.delayedCall(HINT_TAP_MS, next);
    };
    next();
  }

  private dropHint(): void {
    this.hint?.remove();
    this.hint = null;
    if (this.finger) this.tweens.killTweensOf(this.finger);
    this.finger?.destroy();
    this.finger = null;
  }

  // ---------------------------------------------------------------- finish

  /** The level ends on purpose: stars, a few spoken lines, then back to the level path. */
  private finish(): void {
    this.phase = 'end';
    starsScreen(this, this.ending, () => this.toPath());
  }

  private async award(): Promise<LevelEnd> {
    const end = await bankStars(this.childId, this.levelKey, starsForLaunches(this.firstTryRight, this.level.turns));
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

  // ----------------------------------------------------------------- tests

  /** For the tests: the taps still to make, each with its colour and where it is on the screen. */
  toDo(): { i: number; x: number; y: number; letter: string }[] {
    const found = fold(this.turn, this.built);
    return [...found.missing, ...found.wrong].map((i) => ({
      i,
      ...placeAt(this.board, i),
      // A block where there should be none is taken out with its own colour.
      letter: this.turn.target[i] === '.' ? this.built.get(i)! : this.turn.target[i],
    }));
  }
}

