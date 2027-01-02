import * as Phaser from 'phaser';
import { newBadges } from '../../core/badges';
import { gameById, isLevelOpen, nextLevel } from '../../core/catalog';
import { pickItem } from '../../core/elo';
import { glow, glowsAfter } from '../../core/glow';
import { currentProfile } from '../../core/profiles';
import { getSkillState, recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { awardStars, buildingByName, buildingsOpened, familyStars, getStars, placeOf, rankFor, type StarMap } from '../../core/stars';
import { getTreats } from '../../core/treats';
import type { SkillState } from '../../core/store';
import { syncNow } from '../../core/sync';
import { C, H, HEX, W, badgePatch, button, drawStar, homeButton, starRow, starfield, txt } from '../../core/ui';
import { hush, say } from '../../core/voice';
import { BLOCK } from '../../scenes/BootScene';
import { makeOptions, type BondItem } from './items';
import { MAKE10_LEVELS, levelItems, starsForLaunches } from './levels';
import { countLines, countSpeechMs, endLines, roundLines, sumLines, type LevelEnd } from './lines';

/**
 * Make-10 Block Builder (ages 5-6).
 *
 * Core verb: drag the stack of blocks that fills the rocket's tank.
 * The maths is the control: a stack that is too small leaves a gap, one that
 * is too big spills, and only the right one launches. There is no fail state
 * and no reading; a voice says each number sentence.
 */

const GAME = 'make10';
const ENTRY = gameById(GAME);
const SESSION_LAUNCHES = 6;

const S = BLOCK;
const GAP = 6;
const ROCKET_X = 300;
const GROUND_Y = 690;
const BODY_BOTTOM = GROUND_Y - 34;
const TANK_BOTTOM = BODY_BOTTOM - 18;
const TANK_H = 5 * S + 4 * GAP;
const TANK_TOP = TANK_BOTTOM - TANK_H;
const BODY_TOP = TANK_TOP - 18;
const NOSE_TOP = BODY_TOP - 90;
const STACK_X = [610, 770, 930];
const STACK_BASE_Y = 620;
const DROP_X = 480;

interface Stack {
  n: number;
  c: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
  homeX: number;
  homeY: number;
  height: number;
}

interface Round {
  item: BondItem;
  options: number[];
  tries: number;
  startedAt: number;
}

export class Make10Scene extends Phaser.Scene {
  private childId = '';
  private visit = 0;
  private levelIndex = 0;
  private firstTryRight = 0;
  private stars: StarMap = {};
  private launches = 0;
  private busy = true;
  private round!: Round;
  private rocket!: Phaser.GameObjects.Container;
  private slots: { x: number; y: number }[] = [];
  private bodyW = 0;
  private stacks: Stack[] = [];
  private dragging: Stack | null = null;
  private pips: Phaser.GameObjects.Graphics[] = [];
  private eq!: Phaser.GameObjects.Text;
  private glow!: Phaser.GameObjects.Graphics;
  /** Puts out the light on the right stack, while it shines. */
  private dimRightStack: (() => void) | null = null;
  /** Whether the right stack is to glow whenever no stack is in hand. */
  private helpDue = false;
  private recentKeys: string[] = [];
  private states: Record<string, SkillState> = {};
  private firstEver = false;
  private roundObjects: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Make10');
  }

  create(): void {
    this.childId = currentProfile().id;
    this.launches = 0;
    this.firstTryRight = 0;
    this.busy = true;
    this.stacks = [];
    this.dragging = null;
    this.dimRightStack = null;
    this.helpDue = false;
    this.pips = [];
    this.recentKeys = [];
    this.roundObjects = [];

    starfield(this, 90, GROUND_Y);
    const ground = this.add.graphics();
    ground.fillStyle(C.ground, 1).fillRect(0, GROUND_Y, W, H - GROUND_Y);
    homeButton(this, () => this.goHome());
    this.input.once('pointerdown', unlockAudio);

    // Two fingers on a button start the scene twice in one frame: only the newest may draw the path.
    const visit = ++this.visit;
    void getStars(this.childId).then((stars) => {
      if (visit !== this.visit || !this.scene.isActive()) return;
      this.stars = stars;
      this.showLevels();
    });
  }

  // ---------------------------------------------------------------- levels

  /** The level path: five stops, each with its stars. Pictures, not words. */
  private showLevels(): void {
    const shown: Phaser.GameObjects.GameObject[] = [];
    const title = txt(this, W / 2, 110, ENTRY.title, 44);
    const path = this.add.graphics();
    shown.push(title, path);
    const next = nextLevel(ENTRY, this.stars);
    const spot = (i: number) => ({ x: 150 + i * 181, y: i % 2 === 0 ? 400 : 310 });
    path.lineStyle(6, C.panelEdge, 1);
    for (let i = 0; i < ENTRY.levels.length - 1; i++) {
      const a = spot(i);
      const b = spot(i + 1);
      path.lineBetween(a.x, a.y, b.x, b.y);
    }
    ENTRY.levels.forEach((level, i) => {
      const { x, y } = spot(i);
      const open = isLevelOpen(ENTRY, this.stars, i);
      const earned = this.stars[level.key] ?? 0;
      const g = this.add.graphics();
      g.fillStyle(open ? C.sky : C.panel, 1).fillCircle(0, 0, 62);
      g.lineStyle(6, earned >= ENTRY.unlockStars ? C.good : open ? C.fresh : C.panelEdge, 1).strokeCircle(0, 0, 62);
      const num = txt(this, 0, -2, String(i + 1), 56, open ? HEX.ink : HEX.dim);
      const node = this.add.container(x, y, [g, num]).setName(`stop-${i + 1}`);
      node.setSize(132, 132);
      shown.push(node, starRow(this, x, y + 92, earned, 15));
      shown.push(txt(this, x, y + 130, level.name, 20, open ? HEX.ink : HEX.dim, false));
      if (open) {
        node.setInteractive({ useHandCursor: true });
        node.on('pointerup', () => {
          sfx.tap();
          this.tweens.killTweensOf(node);
          shown.forEach((o) => o.destroy());
          this.startLevel(i);
        });
      }
      // A slow breath on the level to play next: an invitation, and nothing starts by itself.
      if (i === next) {
        this.tweens.add({ targets: node, scale: 1.1, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    });
  }

  private startLevel(index: number): void {
    this.levelIndex = index;
    const ground = this.add.graphics();
    ground.fillStyle(C.hullDark, 1).fillRect(ROCKET_X - 130, GROUND_Y - 8, 260, 12);
    ground.fillStyle(C.groundDark, 1).fillRoundedRect(540, STACK_BASE_Y + 6, 460, 18, 8);

    for (let i = 0; i < SESSION_LAUNCHES; i++) {
      const g = this.add.graphics();
      g.setPosition(W / 2 - ((SESSION_LAUNCHES - 1) * 36) / 2 + i * 36, 42);
      this.pips.push(g);
      this.drawPip(i, false);
    }

    this.eq = txt(this, ROCKET_X, 150, '', 72).setAlpha(0).setDepth(30);

    this.input.on('dragstart', this.onDragStart, this);
    this.input.on('drag', this.onDrag, this);
    this.input.on('dragend', this.onDragEnd, this);

    void this.loadStates().then(() => this.nextRound());
  }

  private async loadStates(): Promise<void> {
    const s5 = await getSkillState(this.childId, 'bonds-5');
    const s10 = await getSkillState(this.childId, 'bonds-10');
    this.states = { 'bonds-5': s5, 'bonds-10': s10 };
    this.firstEver = s5.attempts === 0 && s10.attempts === 0;
  }

  // ---------------------------------------------------------------- rounds

  /** Pick from this level's pool, aiming for about an 80% chance of success. */
  private pickRound(): Round {
    const pool = levelItems(MAKE10_LEVELS[this.levelIndex]);
    const item = pickItem(this.states[pool[0].skillId].theta, pool, this.recentKeys);
    this.recentKeys = [...this.recentKeys, item.key].slice(-2);
    return { item, options: makeOptions(item), tries: 0, startedAt: this.time.now };
  }

  private nextRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects = [];
    this.stacks = [];
    this.noHelp();
    this.eq.setAlpha(0);
    this.round = this.pickRound();
    const { item, options } = this.round;

    this.buildRocket(item.target, item.have);
    this.rocket.x = -260;
    this.tweens.add({
      targets: this.rocket,
      x: ROCKET_X,
      duration: 750,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.busy = false;
        this.round.startedAt = this.time.now;
        say(...roundLines(item, this.launches === 0));
        if (this.firstEver && this.launches === 0) this.fingerHint();
      },
    });

    options.forEach((n, i) => this.buildStack(n, STACK_X[i], i));
  }

  private buildRocket(target: 5 | 10, have: number): void {
    const cols = target / 5;
    const tankW = cols * S + (cols - 1) * GAP;
    const bodyW = tankW + 40;
    this.bodyW = bodyW;
    const g = this.add.graphics();
    // Fins, engine, hull, nose, then the tank window.
    g.fillStyle(C.accentDark, 1);
    g.fillTriangle(-bodyW / 2, BODY_BOTTOM, -bodyW / 2 - 44, BODY_BOTTOM + 26, -bodyW / 2, BODY_BOTTOM - 110);
    g.fillTriangle(bodyW / 2, BODY_BOTTOM, bodyW / 2 + 44, BODY_BOTTOM + 26, bodyW / 2, BODY_BOTTOM - 110);
    g.fillStyle(C.hullDark, 1).fillRect(-24, BODY_BOTTOM, 48, 22);
    g.fillStyle(C.hull, 1).fillRoundedRect(-bodyW / 2, BODY_TOP, bodyW, BODY_BOTTOM - BODY_TOP, 14);
    g.fillStyle(C.accent, 1).fillTriangle(-bodyW / 2, BODY_TOP + 12, 0, NOSE_TOP, bodyW / 2, BODY_TOP + 12);
    g.fillStyle(C.slot, 1).fillRect(-tankW / 2 - 6, TANK_TOP - 6, tankW + 12, TANK_H + 12);

    this.glow = this.add.graphics();
    this.glow.lineStyle(6, C.freshLight, 1).strokeRect(-tankW / 2 - 9, TANK_TOP - 9, tankW + 18, TANK_H + 18);
    this.glow.setVisible(false);

    this.rocket = this.add.container(ROCKET_X, 0, [g, this.glow]);
    this.rocket.setDepth(10);
    this.roundObjects.push(this.rocket);

    this.slots = [];
    for (let i = 0; i < target; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = -tankW / 2 + S / 2 + col * (S + GAP);
      const y = TANK_BOTTOM - S / 2 - row * (S + GAP);
      this.slots.push({ x, y });
      this.rocket.add(this.add.image(x, y, i < have ? 'block-fuel' : 'slot'));
    }
  }

  private buildStack(n: number, x: number, index: number): void {
    const height = n * S + (n - 1) * GAP;
    const blocks: Phaser.GameObjects.Image[] = [];
    for (let k = 0; k < n; k++) {
      blocks.push(this.add.image(0, height / 2 - S / 2 - k * (S + GAP), 'block-fresh'));
    }
    const homeY = STACK_BASE_Y - height / 2;
    const c = this.add.container(x, homeY, blocks);
    c.setSize(S + 44, height + 28);
    c.setInteractive({ draggable: true, useHandCursor: true });
    c.setDepth(20);
    c.setScale(0);
    this.tweens.add({ targets: c, scale: 1, duration: 300, delay: 350 + index * 120, ease: 'Back.easeOut' });
    const label = txt(this, x, STACK_BASE_Y + 50, String(n), 44, HEX.ink).setDepth(5);
    const stack: Stack = { n, c, label, homeX: x, homeY, height };
    c.setData('stack', stack);
    this.stacks.push(stack);
    this.roundObjects.push(c, label);
  }

  // ------------------------------------------------------------------ drag

  private onDragStart(_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const stack = obj.getData('stack') as Stack | undefined;
    if (!stack || this.busy) return;
    this.dragging = stack;
    // No light while a stack is in hand. Out before the drag sets its own size.
    this.putOutLight();
    // It may still be on its way home, which would pull it out of the child's hand.
    this.tweens.killTweensOf(stack.c);
    stack.c.setDepth(40).setScale(1.06);
    sfx.pick();
  }

  private onDrag(_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject, x: number, y: number): void {
    if (!this.dragging || obj !== this.dragging.c) return;
    this.dragging.c.setPosition(x, y);
    this.glow.setVisible(x < DROP_X);
  }

  private onDragEnd(_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const stack = this.dragging;
    if (!stack || obj !== stack.c) return;
    this.dragging = null;
    this.glow.setVisible(false);
    stack.c.setDepth(20).setScale(1);
    if (stack.c.x < DROP_X) {
      this.evaluate(stack);
      return;
    }
    // A touch, or a stack let go short of the rocket, costs the child nothing.
    this.sendHome(stack);
    if (this.helpDue) this.lightRightStack();
  }

  private sendHome(stack: Stack): void {
    this.tweens.add({ targets: stack.c, x: stack.homeX, y: stack.homeY, duration: 220, ease: 'Cubic.easeOut' });
  }

  // -------------------------------------------------------------- evaluate

  private evaluate(stack: Stack): void {
    this.busy = true;
    this.noHelp();
    const round = this.round;
    const { item } = round;
    round.tries += 1;
    const firstTry = round.tries === 1;
    const n = stack.n;
    const correct = n === item.need;

    void recordAttempt({
      childId: this.childId,
      skillId: item.skillId,
      itemKey: item.key,
      difficulty: item.difficulty,
      correct,
      firstTry,
      responseMs: this.time.now - round.startedAt,
      gameId: GAME,
    }).then((r) => (this.states[r.state.skillId] = r.state));
    if (firstTry && correct) this.firstTryRight += 1;

    // Break the stack into loose blocks that fly to the tank one by one.
    const localY = (k: number) => stack.height / 2 - S / 2 - k * (S + GAP);
    const flyers = Array.from({ length: n }, (_, k) =>
      this.add.image(stack.c.x, stack.c.y + localY(k), 'block-fresh').setDepth(25),
    );
    stack.c.setVisible(false);
    const fits = Math.min(n, item.need);
    flyers.forEach((f, k) => {
      const dest =
        k < fits
          ? { x: ROCKET_X + this.slots[item.have + k].x, y: this.slots[item.have + k].y }
          : { x: ROCKET_X + this.bodyW / 2 + 52, y: TANK_BOTTOM - S / 2 - (k - fits) * (S + GAP) };
      this.tweens.add({
        targets: f,
        x: dest.x,
        y: dest.y,
        duration: 260,
        delay: k * 110,
        ease: 'Cubic.easeOut',
        onComplete: () => (k < fits ? sfx.snap(item.have + k) : sfx.boing()),
      });
    });

    const total = item.have + n;
    this.time.delayedCall(260 + n * 110 + 160, () => {
      this.eq.setText(`${item.have} + ${n} = ${total}`);
      if (correct) this.celebrate(flyers);
      else this.reject(stack, flyers, localY);
    });
  }

  private reject(stack: Stack, flyers: Phaser.GameObjects.Image[], localY: (k: number) => number): void {
    const { item } = this.round;
    const n = stack.n;
    const tooMany = n > item.need;
    this.eq.setColor(tooMany ? HEX.bad : HEX.fuel).setAlpha(1).setScale(1);
    say(...sumLines(item, n));
    if (!tooMany) sfx.boing();
    this.tweens.add({ targets: this.rocket, x: ROCKET_X + 8, duration: 60, yoyo: true, repeat: 3 });

    // The blocks bounce back slowly: guessing costs time, thinking does not.
    this.time.delayedCall(1500, () => {
      stack.c.setPosition(stack.homeX, stack.homeY);
      flyers.forEach((f, k) => {
        this.tweens.add({
          targets: f,
          x: stack.homeX,
          y: stack.homeY + localY(k),
          duration: 420,
          delay: (n - 1 - k) * 60,
          ease: 'Bounce.easeOut',
        });
      });
      this.time.delayedCall(420 + n * 60 + 80, () => {
        flyers.forEach((f) => f.destroy());
        stack.c.setVisible(true);
        this.tweens.add({ targets: this.eq, alpha: 0, duration: 300 });
        if (this.round.tries === 2) this.countHint();
        else this.handBack();
      });
    });
  }

  /** Worked example after two misses: count the empty slots out loud. */
  private countHint(): void {
    const { item } = this.round;
    for (let i = 0; i < item.need; i++) {
      const slot = this.slots[item.have + i];
      const t = txt(this, slot.x, slot.y, String(i + 1), 34, HEX.fuel).setAlpha(0);
      this.rocket.add(t);
      this.tweens.add({
        targets: t,
        alpha: 1,
        duration: 200,
        delay: i * 420,
        onStart: () => sfx.snap(i),
      });
    }
    const spoken = say(...countLines(item.need));
    const mayPick = new Promise<void>((done) =>
      this.time.delayedCall(item.need * 420 + 200, () => {
        this.busy = false;
        done();
      }),
    );
    // The light follows the voice, but does not wait for ever for one that never says it has finished.
    const latest = new Promise<void>((done) => this.time.delayedCall(countSpeechMs(item.need) * 1.5, done));
    const { visit, round } = this;
    const { tries } = round;
    void Promise.all([mayPick, Promise.race([spoken, latest])]).then(() => {
      // Not if the scene was left, or a stack has gone into the rocket since.
      if (visit !== this.visit || !this.scene.isActive() || this.round !== round || round.tries !== tries) return;
      this.helpIsDue();
    });
  }

  /** The child may pick again. With no counting to wait for, help that is due comes at once. */
  private handBack(): void {
    this.busy = false;
    if (glowsAfter(this.round.tries)) this.helpIsDue();
  }

  private helpIsDue(): void {
    this.helpDue = true;
    if (!this.dragging) this.lightRightStack();
  }

  private lightRightStack(): void {
    const right = this.stacks.find((s) => s.n === this.round.item.need)!;
    this.dimRightStack = glow(this, right.c, S, right.height);
  }

  private putOutLight(): void {
    this.dimRightStack?.();
    this.dimRightStack = null;
  }

  private noHelp(): void {
    this.helpDue = false;
    this.putOutLight();
  }

  /** First ever round: a ghost finger shows the drag, once nobody has moved. */
  private fingerHint(): void {
    const round = this.round;
    this.time.delayedCall(4500, () => {
      if (this.round !== round || round.tries > 0 || this.dragging || this.busy) return;
      const right = this.stacks.find((s) => s.n === round.item.need);
      if (!right) return;
      const dot = this.add.circle(right.homeX, right.homeY, 26, 0xffffff, 0.55).setDepth(45);
      this.roundObjects.push(dot);
      this.tweens.add({
        targets: dot,
        x: ROCKET_X,
        y: (TANK_TOP + TANK_BOTTOM) / 2,
        duration: 1100,
        ease: 'Sine.easeInOut',
        repeat: 2,
        repeatDelay: 500,
        onComplete: () => dot.destroy(),
      });
    });
  }

  // ---------------------------------------------------------------- launch

  private celebrate(flyers: Phaser.GameObjects.Image[]): void {
    const { item } = this.round;
    // The new blocks now belong to the rocket, so they lift off with it.
    flyers.forEach((f, k) => {
      const slot = this.slots[item.have + k];
      f.setPosition(slot.x, slot.y);
      this.rocket.add(f);
    });
    this.stacks.forEach((s) => {
      this.tweens.add({ targets: [s.c, s.label], alpha: 0, duration: 300 });
      s.c.disableInteractive();
    });
    this.eq.setColor(HEX.good).setAlpha(1).setScale(0.6);
    this.tweens.add({ targets: this.eq, scale: 1, duration: 350, ease: 'Back.easeOut' });
    sfx.chime();
    say(...sumLines(item, item.need));
    this.time.delayedCall(1500, () => this.launch());
  }

  private launch(): void {
    sfx.launch();
    const flame = this.add.particles(0, 0, 'spark', {
      speedY: { min: 220, max: 460 },
      speedX: { min: -70, max: 70 },
      lifespan: 650,
      scale: { start: 1.8, end: 0 },
      tint: [0xffd27a, 0xff7a59, 0xffffff],
      quantity: 4,
      frequency: 16,
    });
    flame.setDepth(9);
    flame.startFollow(this.rocket, 0, BODY_BOTTOM + 24);
    this.roundObjects.push(flame);
    this.cameras.main.shake(1400, 0.006);
    this.tweens.add({
      targets: this.rocket,
      y: -1000,
      duration: 1900,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        flame.stop();
        this.drawPip(this.launches, true);
        this.launches += 1;
        this.tweens.add({ targets: this.eq, alpha: 0, duration: 250 });
        this.time.delayedCall(450, () =>
          this.launches >= SESSION_LAUNCHES ? this.finish() : this.nextRound(),
        );
      },
    });
  }

  private drawPip(i: number, done: boolean): void {
    const g = this.pips[i];
    g.clear();
    if (done) {
      g.fillStyle(C.accent, 1).fillTriangle(-9, -6, 0, -18, 9, -6);
      g.fillStyle(C.hull, 1).fillRect(-9, -6, 18, 20);
      g.fillStyle(C.fuel, 1).fillRect(-5, -2, 10, 12);
      this.tweens.add({ targets: g, scale: { from: 1.8, to: 1 }, duration: 300, ease: 'Back.easeOut' });
    } else {
      g.lineStyle(2, C.panelEdge, 1).strokeRect(-9, -6, 18, 20);
      g.strokeTriangle(-9, -6, 0, -18, 9, -6);
    }
  }

  // ---------------------------------------------------------------- finish

  /** The level ends on purpose: stars, a few spoken lines, then back to the level path. */
  private finish(): void {
    this.busy = true;
    const shade = this.add.rectangle(W / 2, H / 2, W, H, C.skyDeep, 0).setDepth(60);
    this.tweens.add({ targets: shade, fillAlpha: 0.85, duration: 600 });
    void this.award().then((end) => {
      const { stars, badges, rankUp, opened, treat } = end;
      sfx.fanfare();
      // New badges take the middle of the screen, so the stars move up for them.
      const up = badges.length > 0 ? 126 : 0;
      for (let i = 0; i < 3; i++) {
        const g = this.add.graphics().setDepth(61);
        drawStar(g, 0, 0, 70, i < stars);
        g.setPosition(W / 2 + (i - 1) * 170, (i === 1 ? 230 : 260) - up).setScale(0);
        this.tweens.add({ targets: g, scale: 1, duration: 450, delay: 300 + i * 260, ease: 'Back.easeOut' });
        if (i < stars) this.time.delayedCall(300 + i * 260, () => sfx.snap(i * 2));
      }
      let y = 400;
      if (badges.length > 0) {
        badges.forEach((badge, i) => {
          const x = W / 2 + (i - (badges.length - 1) / 2) * 260;
          const patch = badgePatch(this, x, 280, 116, badge, true).setDepth(61).setScale(0);
          patch.add(txt(this, 0, 80, badge.name, 28));
          this.tweens.add({ targets: patch, scale: 1, duration: 450, delay: 1100 + i * 260, ease: 'Back.easeOut' });
          this.time.delayedCall(1100 + i * 260, () => sfx.snap(6 + i * 2));
        });
        y = 412;
      }
      if (rankUp) {
        txt(this, W / 2, y, `New rank: ${rankUp}`, 38, HEX.good).setDepth(61);
        y += 56;
      }
      if (opened) {
        txt(this, W / 2, y, `New in ${placeOf(opened.id).called}: ${opened.name}`, 32, HEX.fuel).setDepth(61);
        if (treat) txt(this, W / 2, y + 48, 'A family treat is waiting there!', 28, HEX.good).setDepth(61);
      }
      say(...endLines(end));
      const done = button(this, W / 2, 610, 220, 96, '\u2713', () => this.toPath(), { size: 64 });
      done.setDepth(62).setAlpha(0);
      this.tweens.add({ targets: done, alpha: 1, duration: 400, delay: 1300 });
    });
  }

  private async award(): Promise<LevelEnd> {
    const stars = starsForLaunches(this.firstTryRight, this.launches);
    const familyBefore = await familyStars();
    const award = await awardStars(this.childId, ENTRY.levels[this.levelIndex].key, stars);
    void syncNow();
    const before = rankFor(award.total - award.gained);
    const after = rankFor(award.total);
    const opened = buildingByName(buildingsOpened(familyBefore, familyBefore + award.gained)[0]);
    const treats = await getTreats();
    return {
      stars,
      badges: newBadges(award.before, award.map),
      rankUp: after.index > before.index ? after.name : null,
      opened,
      treat: Boolean(opened && treats[opened.id]?.text),
    };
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
}
