import * as Phaser from 'phaser';
import { newBadges } from '../../core/badges';
import { gameById } from '../../core/catalog';
import { pickItem } from '../../core/elo';
import { glow, glowsAfter } from '../../core/glow';
import { levelPath } from '../../core/levelPath';
import { currentProfile } from '../../core/profiles';
import { getSkillState, recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { SKILLS } from '../../core/skills';
import { awardStars, buildingByName, buildingsOpened, familyStars, getStars, placeOf, rankFor } from '../../core/stars';
import { getTreats } from '../../core/treats';
import type { SkillState } from '../../core/store';
import { syncNow } from '../../core/sync';
import { C, H, HEX, W, badgePatch, button, drawStar, homeButton, starfield, txt } from '../../core/ui';
import { hush, say } from '../../core/voice';
import { BLOCK } from '../../scenes/BootScene';
import { fillPlay } from './fillPlay';
import { makeOptions, type BondItem, type RoundItem } from './items';
import { SESSION_LAUNCHES, launchTargets, levelPlan, notYetAgain, smallestFirst, starsForLaunches } from './levels';
import { countSpeechMs, endLines, type LevelEnd } from './lines';
import type { Drop, Play, Stack } from './play';
import { BODY_BOTTOM, GROUND_Y, ROCKET_X, buildRocket, type Rocket } from './rocket';
import { takePlay } from './takePlay';
import { twoTanks } from './tank';

/**
 * Make-10 Block Builder (ages 5-6).
 *
 * Core verb: drag the stack of blocks that fills the rocket's tank.
 * The maths is the control: a stack that is too small leaves a gap, one that
 * is too big spills, and only the right one launches. There is no fail state
 * and no reading; a voice says each number sentence.
 *
 * Making 20 is a filling round with two tanks: a full ten, and one to fill.
 *
 * A take-away round is the same drag the other way: a crate takes blocks out
 * of a full tank. play.ts says what a kind of round does its own way.
 */

const GAME = 'make10';
const ENTRY = gameById(GAME);

const STACK_X = [610, 770, 930];
const STACK_BASE_Y = 620;
const DROP_X = 480;

interface Round {
  item: RoundItem;
  options: number[];
  tries: number;
  startedAt: number;
}

export class Make10Scene extends Phaser.Scene {
  private childId = '';
  private visit = 0;
  private levelKey = '';
  /** What this level asks, and of which kind it is. */
  private plan!: ReturnType<typeof levelPlan>;
  /** The tank size of each launch of this level. */
  private targets: number[] = [];
  private firstTryRight = 0;
  private launches = 0;
  private busy = true;
  private round!: Round;
  private rocket!: Phaser.GameObjects.Container;
  private tank!: Rocket;
  private play!: Play;
  private stacks: Stack[] = [];
  private dragging: Stack | null = null;
  private pips: Phaser.GameObjects.Graphics[] = [];
  private eq!: Phaser.GameObjects.Text;
  /** Puts out the light on the right stack, while it shines. */
  private dimRightStack: (() => void) | null = null;
  /** Whether the right stack is to glow whenever no stack is in hand. */
  private helpDue = false;
  /** The items of this level so far. */
  private playedKeys: string[] = [];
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
    this.playedKeys = [];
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
      levelPath(this, ENTRY, stars, (index) => this.startLevel(index));
    });
  }

  // ---------------------------------------------------------------- levels

  private startLevel(index: number): void {
    this.levelKey = ENTRY.levels[index].key;
    this.plan = levelPlan(this.levelKey);
    this.targets = launchTargets(this.plan);
    const ground = this.add.graphics();
    // The pad is as wide as the level's rockets.
    const pad = twoTanks(this.targets[0]) ? 400 : 260;
    ground.fillStyle(C.hullDark, 1).fillRect(ROCKET_X - pad / 2, GROUND_Y - 8, pad, 12);
    ground.fillStyle(C.groundDark, 1).fillRoundedRect(540, STACK_BASE_Y + 6, 460, 18, 8);

    for (let i = 0; i < SESSION_LAUNCHES; i++) {
      const g = this.add.graphics();
      g.setPosition(W / 2 - ((SESSION_LAUNCHES - 1) * 36) / 2 + i * 36, 42);
      this.pips.push(g);
      this.drawPip(i, false);
    }

    // Higher in a take-away level: a tall crate stands under it.
    this.eq = txt(this, ROCKET_X, this.plan.take ? 110 : 150, '', 72).setAlpha(0).setDepth(30);

    this.input.on('dragstart', this.onDragStart, this);
    this.input.on('drag', this.onDrag, this);
    this.input.on('dragend', this.onDragEnd, this);

    void this.loadStates().then(() => {
      // A child's first rocket to take from is the smallest there is.
      if (this.plan.take && this.isNewTo(this.plan.items[0].skillId)) this.targets = smallestFirst(this.targets);
      this.nextRound();
    });
  }

  private async loadStates(): Promise<void> {
    const skills = SKILLS.filter((s) => s.games.includes(GAME));
    const states = await Promise.all(skills.map((s) => getSkillState(this.childId, s.id)));
    this.states = Object.fromEntries(states.map((s) => [s.skillId, s]));
    this.firstEver = states.every((s) => s.attempts === 0);
  }

  /** No rocket of this skill has been tried yet. */
  private isNewTo(skillId: string): boolean {
    return this.states[skillId].attempts === 0;
  }

  // ---------------------------------------------------------------- rounds

  /** Pick from this level's pool for the next size of tank, aiming for about an 80% chance of success. */
  private pickRound(): Round {
    const pool = this.plan.items.filter((i) => i.target === this.targets[this.launches]);
    const item = pickItem(this.states[pool[0].skillId].theta, pool, notYetAgain(this.playedKeys, pool));
    this.playedKeys.push(item.key);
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

    // A filling round starts with some blocks in, a take-away round full.
    this.tank = buildRocket(this, item.target, this.plan.take ? item.target : (item as BondItem).have);
    this.rocket = this.tank.body;
    this.roundObjects.push(this.rocket);
    const stage = { scene: this, rocket: this.tank, keep: (o: Phaser.GameObjects.GameObject) => this.roundObjects.push(o) };
    this.play = this.plan.take ? takePlay(stage, item) : fillPlay(stage, item as BondItem);

    // Taking away is a new thing to do, so it is shown even to a child who has filled many rockets.
    const showHow = this.launches === 0 && (this.plan.take ? this.isNewTo(item.skillId) : this.firstEver);
    this.rocket.x = -260;
    this.tweens.add({
      targets: this.rocket,
      x: ROCKET_X,
      duration: 750,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.showStanding();
        this.play.arrive(this.launches === 0, () => {
          this.busy = false;
          this.round.startedAt = this.time.now;
          // A rocket that strains first is no time for crates: they come when they can be used.
          if (this.plan.take) this.popIn(0, 80);
          if (showHow) this.fingerHint();
        });
      },
    });

    options.forEach((n, i) => this.buildStack(n, STACK_X[i]));
    if (!this.plan.take) this.popIn(350, 120);
  }

  /** The rocket's own number sentence, if it has one. */
  private showStanding(): void {
    const { standing } = this.play;
    if (standing) this.eq.setText(standing).setColor(HEX.ink).setAlpha(1).setScale(1);
  }

  /** The stacks and their numbers appear, one after another. */
  private popIn(delay: number, apart: number): void {
    this.stacks.forEach(({ c, label }, i) => {
      this.tweens.add({ targets: [c, label], scale: 1, duration: 300, delay: delay + i * apart, ease: 'Back.easeOut' });
    });
  }

  private buildStack(n: number, x: number): void {
    const { parts, width, height } = this.play.stackArt(n);
    const homeY = STACK_BASE_Y - height / 2;
    const c = this.add.container(x, homeY, parts);
    c.setSize(BLOCK + 44, height + 28);
    c.setInteractive({ draggable: true, useHandCursor: true });
    c.setDepth(20);
    c.setScale(0);
    const label = txt(this, x, STACK_BASE_Y + 50, String(n), 44, HEX.ink).setDepth(5);
    if (this.plan.take) label.setScale(0);
    const stack: Stack = { n, c, label, homeX: x, homeY, width, height };
    c.setData('stack', stack);
    this.stacks.push(stack);
    this.roundObjects.push(c, label);
  }

  // ------------------------------------------------------------------ drag

  private onDragStart(_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const stack = obj.getData('stack') as Stack | undefined;
    // One at a time: a second finger would leave the first stack hanging in the air.
    if (!stack || this.busy || this.dragging) return;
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
    this.tank.glow.setVisible(x < DROP_X);
  }

  private onDragEnd(_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const stack = this.dragging;
    if (!stack || obj !== stack.c) return;
    this.dragging = null;
    this.tank.glow.setVisible(false);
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

    const drop = this.play.drop(stack);
    this.time.delayedCall(drop.ms, () => {
      this.eq.setText(drop.sentence);
      if (correct) this.celebrate(stack, drop);
      else this.reject(stack, drop);
    });
  }

  private reject(stack: Stack, drop: Drop): void {
    this.eq.setColor(drop.missColor).setAlpha(1).setScale(1);
    say(...drop.lines);
    drop.react();
    this.tweens.add({ targets: this.rocket, x: ROCKET_X + 8, duration: 60, yoyo: true, repeat: 3 });

    // The blocks go back slowly: guessing costs time, thinking does not.
    this.time.delayedCall(1500, () => {
      this.time.delayedCall(drop.undo(), () => {
        stack.c.setVisible(true);
        this.tweens.add({ targets: this.eq, alpha: 0, duration: 300, onComplete: () => this.showStanding() });
        if (this.round.tries === 2) this.countHint();
        else this.handBack();
      });
    });
  }

  /** Worked example after two misses: count out loud the places that matter. */
  private countHint(): void {
    const { item } = this.round;
    const { places, color, lines } = this.play.count;
    places.forEach((place, i) => {
      const slot = this.tank.slots[place];
      const t = txt(this, slot.x, slot.y, String(i + 1), 34, color).setAlpha(0);
      // Dark round it, so that it can be read on a block as well as on an empty place.
      t.setStroke(HEX.dark, 6);
      this.rocket.add(t);
      this.tweens.add({
        targets: t,
        alpha: 1,
        duration: 200,
        delay: i * 420,
        onStart: () => sfx.snap(i),
      });
    });
    const spoken = say(...lines);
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
    this.dimRightStack = glow(this, right.c, right.width, right.height);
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
        y: (this.tank.slots[0].y + this.tank.slots[this.tank.slots.length - 1].y) / 2,
        duration: 1100,
        ease: 'Sine.easeInOut',
        repeat: 2,
        repeatDelay: 500,
        onComplete: () => dot.destroy(),
      });
    });
  }

  // ---------------------------------------------------------------- launch

  private celebrate(used: Stack, drop: Drop): void {
    drop.done();
    this.stacks.forEach((s) => {
      // The one that was used is the round's to move or hide.
      this.tweens.add({ targets: s === used ? [s.label] : [s.c, s.label], alpha: 0, duration: 300 });
      s.c.disableInteractive();
    });
    this.eq.setColor(HEX.good).setAlpha(1).setScale(0.6);
    this.tweens.add({ targets: this.eq, scale: 1, duration: 350, ease: 'Back.easeOut' });
    sfx.chime();
    say(...drop.lines);
    this.time.delayedCall(1500, () => this.launch());
  }

  private launch(): void {
    sfx.launch();
    const flames = this.tank.engines.map((x) => {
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
      flame.startFollow(this.rocket, x, BODY_BOTTOM + 24);
      this.roundObjects.push(flame);
      return flame;
    });
    this.cameras.main.shake(1400, 0.006);
    this.tweens.add({
      targets: this.rocket,
      y: -1000,
      duration: 1900,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        flames.forEach((flame) => flame.stop());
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
    const award = await awardStars(this.childId, this.levelKey, stars);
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
