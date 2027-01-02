import * as Phaser from 'phaser';
import { drawAvatar } from '../../core/avatars';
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
import { hush, say } from '../../core/voice';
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
  turnFor,
  twins,
  type Built,
  type Fold,
  type MirrorItem,
  type MirrorLevel,
  type Turn,
} from './levels';
import { ASK, FOLD, IDEA_LINES, NO_MATCH, nameLine } from './lines';
import { PACKS, PICTURES, type Pack } from './pictures';
import { crossed, paint, startStroke, type Stroke } from './stroke';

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
  /** Settles when the voice has said what a fold found wrong. */
  private spoken: Promise<void> = Promise.resolve();
  private ending!: Promise<LevelEnd>;
  /** The place each finger that is down has pressed, and where, by the finger. */
  private presses = new Map<number, { i: number; x: number; y: number }>();
  /** The finger that is painting, what it paints, and where it was last. */
  private stroke: { pointerId: number; paint: Stroke; x: number; y: number } | null = null;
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
      if (this.phase === 'build') void say(...this.askLines());
    });
  }

  private askLines() {
    return this.turnIndex === 0 ? [IDEA_LINES[this.levelKey], ASK] : [ASK];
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
      if (this.turnIndex === 0) void say(...this.askLines());
      if (this.isNew && this.turnIndex === 0) this.fingerHint();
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
      const ring = this.add.graphics();
      const c = this.add.container(x, y, [ring, block(this, 0, 0, 82, letter)]).setName(`tray-${letter}`).setDepth(20);
      c.setSize(108, 108).setData('letter', letter);
      this.press(c, () => {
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
      const ring = (c.list[0] as Phaser.GameObjects.Graphics).clear();
      ring.fillStyle(C.panel, 1).fillRoundedRect(-52, -52, 104, 104, 18);
      ring.lineStyle(picked ? 8 : 2, picked ? 0xffffff : C.panelEdge, 1).strokeRoundedRect(-52, -52, 104, 104, 18);
      c.setData('picked', picked).setData('scale', picked ? 1.1 : 1).setScale(picked ? 1.1 : 1);
    }
  }

  /** Dim until there is a block on the child's side: there is nothing to fold over to yet. */
  private showFoldButton(): void {
    const ready = this.built.size > 0;
    this.foldButton.setAlpha(ready ? 1 : 0.45).setData('ready', ready);
    this.tweens.killTweensOf(this.foldButton);
    this.foldButton.setScale(1);
    if (ready) this.tweens.add({ targets: this.foldButton, scale: 1.06, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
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
    this.dropFinger();
    // While one finger paints, no other does anything on the board.
    if (this.phase !== 'build' || this.stroke) return;
    const i = this.placeUnder(p.worldX, p.worldY);
    // A place that a finger is already on waits for that one.
    if (i === null || [...this.presses.values()].some((press) => press.i === i)) return;
    this.presses.set(p.id, { i, x: p.worldX, y: p.worldY });
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.phase !== 'build' || !p.isDown) return;
    if (this.stroke) {
      if (p.id === this.stroke.pointerId) this.sweep(p);
      return;
    }
    const press = this.presses.get(p.id);
    // A stroke begins on the child's side, once the finger has slid into another place of it.
    if (!press || isGiven(this.turn, press.i)) return;
    if (Math.hypot(p.worldX - press.x, p.worldY - press.y) < this.board.cell * SLIDE) return;
    const way = crossed(this.board, press, { x: p.worldX, y: p.worldY });
    if (!way.some((i) => i !== press.i && !isGiven(this.turn, i))) return;
    // A finger that was resting on the board does nothing now.
    this.presses.clear();
    this.stroke = { pointerId: p.id, paint: startStroke(this.built, press.i, this.colour), x: press.x, y: press.y };
    this.sweep(p, [press.i]);
  }

  /** The painting finger has moved: every place on its way changes, if it has not already. */
  private sweep(p: Phaser.Input.Pointer, first: number[] = []): void {
    const stroke = this.stroke!;
    const to = { x: p.worldX, y: p.worldY };
    const way = [...first, ...crossed(this.board, stroke, to)];
    stroke.x = to.x;
    stroke.y = to.y;
    const changed = way.filter((i) => paint(this.turn, this.built, stroke.paint, i));
    if (changed.length === 0) return;
    changed.forEach((i) => this.redraw(i));
    this.changed(!stroke.paint.erases);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.stroke?.pointerId === p.id) {
      // The way to where it lifted, unless the system took the touch away.
      if (this.phase === 'build' && !p.wasCanceled) this.sweep(p);
      this.stroke = null;
      return;
    }
    const i = this.presses.get(p.id)?.i;
    this.presses.delete(p.id);
    if (i === undefined || this.phase !== 'build' || p.wasCanceled) return;
    const { x, y } = placeAt(this.board, i);
    const reach = this.board.cell * (0.5 + SLIP);
    // Slid well away: the child thought better of it. A near miss at the edge stays a tap.
    if (this.placeUnder(p.worldX, p.worldY) !== i && Math.max(Math.abs(p.worldX - x), Math.abs(p.worldY - y)) > reach) return;
    this.tap(i);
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
    if (this.time.now - this.soundAt >= SOUND_APART_MS) {
      this.soundAt = this.time.now;
      if (put) sfx.snap(this.built.size % 10);
      else sfx.pick();
    }
    if (this.foldButton.getData('ready') !== this.built.size > 0) this.showFoldButton();
    if (this.helpDue) this.showHelp();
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
      void say(ASK);
      return;
    }
    this.phase = 'folding';
    this.presses.clear();
    this.stroke = null;
    this.dropFinger();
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

    this.helpLayer.removeAll(true);
    this.tweens.killTweensOf(this.foldButton);
    this.foldButton.setAlpha(0.45).setScale(1);
    void say(FOLD);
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
      this.spoken = say(NO_MATCH);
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

  /**
   * Every place that is not yet right: a twin that is missing or the wrong colour glows in
   * its colour, and a block where there should be none shakes.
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
      // Layers that add up towards the middle read as light, as in core/glow.ts.
      for (const [pad, alpha] of [
        [9, 0.25],
        [5, 0.4],
        [1, 0.9],
      ]) ring.fillStyle(0xffffff, alpha).fillRoundedRect(-cell / 2 - pad, -cell / 2 - pad, cell + 2 * pad, cell + 2 * pad, 10);
      const inside = block(this, 0, 0, cell - 14, letter);
      const light = this.add.container(x, y, [ring, inside]).setData('place', i).setData('letter', letter);
      this.helpLayer.add(light);
      this.tweens.add({ targets: light, alpha: 0.55, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  // ----------------------------------------------------------------- whole

  /** The picture is whole: it lights up, comes alive for a moment, and the next turn begins. */
  private alive(): void {
    this.phase = 'whole';
    const { picture } = this.turn;
    const { cell } = this.board;
    const mid = { x: W / 2, y: this.board.top + (this.board.size * cell) / 2 };
    this.helpLayer.removeAll(true);
    this.hints.destroy();
    this.tray.forEach((c) => this.tweens.add({ targets: c, alpha: 0, duration: 250 }));
    this.tweens.add({ targets: this.foldButton, alpha: 0, duration: 250 });
    this.tweens.killTweensOf(this.mirrorLine);
    this.tweens.add({ targets: this.mirrorLine, alpha: 0, duration: 300 });

    // One thing now, so that it moves as one.
    const art = this.add.container(mid.x, mid.y).setName('picture');
    this.stage.add(art);
    for (const b of [...this.given.values(), ...this.own.values()]) {
      this.tweens.killTweensOf(b);
      b.setAngle(0).setDisplaySize(cell - 4, cell - 4).setPosition(b.x - mid.x, b.y - mid.y);
      art.add(b);
    }
    const light = this.add.circle(mid.x, mid.y, (this.board.size * cell) / 2, 0xffffff, 0.35).setDepth(29);
    this.tweens.add({ targets: light, alpha: 0, scale: 1.4, duration: 600, onComplete: () => light.destroy() });
    sfx.chime();
    this.sparkle(mid.x, mid.y);
    const spoken = say(nameLine(picture.name));
    this.time.delayedCall(350, () => this.move(art));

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

  /** Each picture has its own way of coming alive. */
  private move(art: Phaser.GameObjects.Container): void {
    const { picture } = this.turn;
    const t = { targets: art, yoyo: true, ease: 'Sine.easeInOut' };
    const { y, x } = art;
    switch (picture.move) {
      case 'lift':
        sfx.launch();
        this.tweens.add({ ...t, y: y - 70, duration: 750 });
        break;
      case 'hop':
        sfx.boing();
        this.tweens.add({ ...t, y: y - 55, duration: 260, repeat: 1, ease: 'Quad.easeOut' });
        break;
      case 'flap':
        this.tweens.add({ ...t, scaleX: 0.72, duration: 220, repeat: 3 });
        break;
      case 'sway':
        this.tweens.add({ ...t, angle: { from: 0, to: 9 }, duration: 260, repeat: 2 });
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

  /** The first turn of something new: a ghost finger shows the tap, once nobody has moved. */
  private fingerHint(): void {
    const { turn } = this;
    this.time.delayedCall(4000, () => {
      if (this.turn !== turn || this.phase !== 'build' || this.built.size > 0) return;
      const i = turn.target.findIndex((letter, place) => letter !== '.' && !isGiven(turn, place));
      const from = placeAt(this.board, twins(turn, i)[0]);
      const to = placeAt(this.board, i);
      const tray = this.tray.find((c) => c.getData('letter') === turn.target[i]);
      const start = tray ?? from;
      this.finger = this.add.circle(start.x, start.y, 24, 0xffffff, 0.65).setDepth(45).setName('finger');
      this.tweens.add({
        targets: this.finger,
        x: to.x,
        y: to.y,
        duration: 900,
        delay: 300,
        ease: 'Sine.easeInOut',
        repeat: 2,
        repeatDelay: 700,
        onRepeat: () => sfx.tap(),
        onComplete: () => this.dropFinger(),
      });
    });
  }

  private dropFinger(): void {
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

