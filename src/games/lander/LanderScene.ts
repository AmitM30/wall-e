import * as Phaser from 'phaser';
import { badgeNews, newBadges } from '../../core/badges';
import { gameById, isLevelOpen } from '../../core/catalog';
import { currentProfile } from '../../core/profiles';
import { recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { awardStars, buildingByName, buildingsOpened, familyStars, getStars, rankFor, type StarMap } from '../../core/stars';
import { syncNow } from '../../core/sync';
import { getTreats } from '../../core/treats';
import { C, H, HEX, W, button, drawStar, homeButton, panel, starRow, starfield, txt } from '../../core/ui';
import { hush, say } from '../../core/voice';
import { closerCard, endCard, type Sample } from './endCards';
import { MISSIONS } from './missions';
import {
  DT,
  GENTLE_SPEED,
  fuelUsedFrac,
  initialState,
  judge,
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

/**
 * Lunar Lander (ages 10-12).
 *
 * Core verb: hold to fire the engine. Thrust fights weight, and the fuel
 * tank is a fraction that only goes down. The HUD shows nothing but what the
 * player steers by, and a mission shows only the ideas it has taught (stages.ts).
 * All its words are in words.ts, and the cards after a flight in endCards.ts.
 */

const GAME = 'lander';
const ENTRY = gameById(GAME);
const GROUND_Y = 660;
const LX = W / 2;
const FLIGHT_PX = 500;
const NEWTONS_PER_PX = 50;
const GAUGE = { x: 926, y: 170, w: 44, h: 320 };

/** The speed bar moves with the lander, left of it and of its arrows. It is full at `full` times the safe speed. */
const SPEED_BAR = { x: LX - 150, w: 26, h: 150, full: 5 };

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
  private mission!: Mission;
  private s!: LanderState;
  private acc = 0;
  private wantBurn = false;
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

    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      unlockAudio();
      if (this.phase === 'flying' && over.length === 0) this.wantBurn = true;
    });
    this.input.on('pointerup', () => (this.wantBurn = false));
    const kb = this.input.keyboard;
    if (kb) {
      const fire = (down: boolean) => () => {
        if (this.phase === 'flying') this.wantBurn = down;
      };
      kb.on('keydown-SPACE', fire(true));
      kb.on('keyup-SPACE', fire(false));
      kb.on('keydown-UP', fire(true));
      kb.on('keyup-UP', fire(false));
      kb.on('keydown-R', () => {
        if (this.phase === 'debrief') this.startBrief(this.mission, true);
      });
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => sfx.thrustOff());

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

  private starsOn(id: number): number {
    return this.stars[ENTRY.levels[id - 1].key] ?? 0;
  }

  private showSelect(): void {
    this.phase = 'select';
    this.clearWorld();
    this.clearOverlay();
    this.keep(panel(this, 82, 150, 860, 450));
    this.keep(txt(this, W / 2, 210, 'Lunar Lander', 44), 71);
    this.keep(txt(this, W / 2, 262, 'Pick a mission', 24, HEX.dim, false), 71);

    MISSIONS.forEach((m, i) => {
      const x = 170 + i * 171;
      const y = 390;
      const open = isLevelOpen(ENTRY, this.stars, i);
      const done = this.starsOn(m.id) > 0;
      const g = this.add.graphics();
      g.fillStyle(open ? C.sky : C.panel, 1).fillCircle(0, 0, 58);
      g.lineStyle(5, done ? C.good : open ? C.fresh : C.panelEdge, 1).strokeCircle(0, 0, 58);
      const num = txt(this, 0, -2, String(m.id), 52, open ? HEX.ink : HEX.dim);
      const patch = this.add.container(x, y, [g, num]);
      patch.setSize(124, 124);
      this.keep(patch, 71);
      this.keep(starRow(this, x, y + 86, this.starsOn(m.id), 12), 71);
      this.keep(txt(this, x, y + 120, m.name, 20, open ? HEX.ink : HEX.dim, false), 71);
      if (open) {
        patch.setInteractive({ useHandCursor: true });
        patch.on('pointerup', () => {
          sfx.tap();
          this.startBrief(m, false);
        });
      }
    });
  }

  private startBrief(m: Mission, retry: boolean): void {
    this.setupMission(m);
    // Fast retry: no card, straight back into the seat.
    if (retry) return this.fly();
    this.phase = 'brief';
    this.clearStage();
    const words = briefWords(m);
    const h = words.facts.length > 0 ? 440 : 350;
    const top = (H - h) / 2;
    const write = (y: number, s: string, size: number, color: string, bold = false) =>
      this.keep(txt(this, W / 2, top + y, s, size, color, bold).setWordWrapWidth(660).setAlign('center'), 71);
    this.keep(panel(this, 142, top, 740, h, 1));
    write(54, words.title, 24, HEX.dim);
    write(118, words.goal, this.shown.numbers ? 26 : 32, HEX.ink, true);
    write(184, words.hint, 24, HEX.ink);
    words.facts.forEach((fact, i) => write(248 + i * 36, fact, 21, HEX.fuel));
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
    sfx.thrustOff();
    this.clearWorld();
    this.mission = m;
    this.shown = shownAt(m.stage);
    this.s = initialState(m);
    this.acc = 0;
    this.wantBurn = false;
    this.hasBurned = false;
    this.samples = [{ t: 0, v: m.v0, burning: false }];
    this.trace = [m.h0];
    this.nextSampleAt = 0.1;
    this.scalePx = FLIGHT_PX / (m.h0 * 1.12);

    const mars = m.body === 'Mars';
    const ground = this.own(this.add.graphics());
    ground.fillStyle(mars ? 0x9c4a2f : C.ground, 1).fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ground.fillStyle(mars ? 0x7a3722 : C.groundDark, 1);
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

    this.arrows = put(this.add.graphics());
    this.tPush = label(0, 0, words.push, 18, HEX.good).setOrigin(1, 0.5);
    this.tPull = label(0, 0, words.pull, 18, '#ffb39f').setOrigin(0, 0.5);
  }

  /**
   * Speed as a colour and a length, for missions that have no numbers yet.
   * So that it does not depend on the colour, each target has a line across its top
   * and a mark beside it: a tick for the safe part, a star for the gentle part.
   */
  private makeSpeedBar(m: Mission, name: string): Phaser.GameObjects.Container {
    const { x, w, h, full } = SPEED_BAR;
    const safe = h / full;
    const gentle = (safe * GENTLE_SPEED) / m.safeSpeed;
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
    if (this.phase !== 'flying') return;
    this.acc += Math.min(delta, 100) / 1000;
    const wasBurning = this.s.burning;
    while (this.acc >= DT && !this.s.landed) {
      this.s = step(this.s, this.wantBurn, this.mission);
      this.acc -= DT;
      if (this.s.t >= this.nextSampleAt) {
        this.samples.push({ t: this.s.t, v: this.s.v, burning: this.s.burning });
        this.trace.push(this.s.h);
        this.nextSampleAt += 0.1;
      }
    }
    if (this.s.burning && !wasBurning) {
      sfx.thrustOn();
      if (!this.hasBurned) {
        this.hasBurned = true;
        this.tweens.add({ targets: this.tHint, alpha: 0, duration: 400 });
      }
    }
    if (!this.s.burning && wasBurning) sfx.thrustOff();
    this.render();
    if (this.s.landed) this.touchdown();
  }

  private render(): void {
    const m = this.mission;
    const s = this.s;
    const y = GROUND_Y - s.h * this.scalePx;
    this.lander.y = y;
    this.flame.setVisible(s.burning);
    if (s.burning) this.flame.setScale(1, 0.8 + Math.random() * 0.5);

    const now = readings(m, s);
    const speed = Math.abs(s.v);
    const used = fuelUsedFrac(m, s);
    this.targets = { speed: speedLook(m, speed), tank: tankStar(m, this.starsOn(m.id), used) };
    const look = LOOK[this.targets.speed];
    this.tHeight.setText(now.height);
    this.tSpeed.setText(now.speed).setColor(look.text);
    this.speedStar.clear();
    const [sx, sy, sr] = this.shown.numbers ? [228, this.tSpeed.y, 14] : [0, 0, 10];
    drawStar(this.speedStar, sx, sy, sr, speedStar(m, speed, used), C.hullDark);
    if (this.shown.numbers) this.safeTick.setVisible(this.targets.speed !== 'fast');
    this.tNet.setText(now.net);
    const { w, h, full } = SPEED_BAR;
    const filled = h * Math.min(1, speed / (m.safeSpeed * full));
    this.speedFill.clear().fillStyle(look.fill, 1).fillRect(-w / 2, -filled, w, filled);
    // Level with the lander, but never off the top of the screen.
    this.speedBar.y = Math.max(y, h + 34);

    // Force arrows, to scale: the pull always, the push only while the engine burns.
    const cy = y - 42;
    const a = this.arrows;
    a.clear();
    if (this.shown.pull) {
      const len = weight(m) / NEWTONS_PER_PX;
      a.lineStyle(6, C.weight, 1).lineBetween(LX + 70, cy, LX + 70, cy + len);
      a.fillStyle(C.weight, 1).fillTriangle(LX + 58, cy + len, LX + 82, cy + len, LX + 70, cy + len + 16);
      this.tPull.setPosition(LX + 90, cy + len / 2);
    }
    const pushing = this.shown.push && s.burning;
    this.tPush.setVisible(pushing);
    if (pushing) {
      const len = m.thrust / NEWTONS_PER_PX;
      a.lineStyle(6, C.thrust, 1).lineBetween(LX - 70, cy, LX - 70, cy - len);
      a.fillStyle(C.thrust, 1).fillTriangle(LX - 82, cy - len, LX - 58, cy - len, LX - 70, cy - len - 16);
      this.tPush.setPosition(LX - 90, cy - len / 2);
    }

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
    this.tFuel.setText(now.fuel);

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
    sfx.thrustOff();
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
    const flight: Flight = { mission: m, outcome, speed, used, stars };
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

  /** Bank the stars; report new badges, and a new rank or a new Moon Base building, if any. */
  private async award(m: Mission, earned: number): Promise<News> {
    if (earned === 0) return { badges: [], rankUp: null, opened: null, treat: false };
    const familyBefore = await familyStars();
    const award = await awardStars(this.childId, ENTRY.levels[m.id - 1].key, earned);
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
    const next = flight.outcome === 'landed' ? MISSIONS.find((k) => k.id === m.id + 1) : undefined;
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
    sfx.thrustOff();
    this.scene.start('Hub');
  }
}
