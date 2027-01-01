import * as Phaser from 'phaser';
import { badgeNews, newBadges, type Badge } from '../../core/badges';
import { gameById, isLevelOpen } from '../../core/catalog';
import { currentProfile } from '../../core/profiles';
import { recordAttempt } from '../../core/progress';
import { sfx, unlockAudio } from '../../core/sfx';
import { awardStars, buildingByName, buildingsOpened, familyStars, getStars, rankFor, type StarMap } from '../../core/stars';
import { syncNow } from '../../core/sync';
import { getTreats } from '../../core/treats';
import { C, H, HEX, W, badgePatch, button, homeButton, panel, starRow, starfield, txt } from '../../core/ui';
import { hush, say } from '../../core/voice';
import { fracText, nearestFraction, pct } from './fractions';
import { MISSIONS } from './missions';
import {
  DT,
  GENTLE_SPEED,
  fuelUsedFrac,
  initialState,
  judge,
  netForce,
  starsForFlight,
  step,
  weight,
  type LanderState,
  type Mission,
  type Outcome,
} from './physics';

/**
 * Lunar Lander (ages 10-12).
 *
 * Core verb: hold to fire the engine. Thrust fights weight, and the fuel
 * tank is a fraction that only goes down. The HUD shows nothing but the
 * quantities the player steers by; the debrief turns the flight into sums.
 */

const GAME = 'lander';
const ENTRY = gameById(GAME);
const GROUND_Y = 660;
const LX = W / 2;
const FLIGHT_PX = 500;
const NEWTONS_PER_PX = 50;
const GAUGE = { x: 926, y: 170, w: 44, h: 320 };

/** What a flight brought besides stars: new badges, and one line about a new rank or building. */
interface News {
  badges: Badge[];
  line: string | null;
}

type Phase = 'select' | 'brief' | 'flying' | 'landing' | 'debrief';

interface Sample {
  t: number;
  v: number;
  burning: boolean;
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
  private ghostG!: Phaser.GameObjects.Graphics;
  private tAlt!: Phaser.GameObjects.Text;
  private tSpeed!: Phaser.GameObjects.Text;
  private tNet!: Phaser.GameObjects.Text;
  private tFuel!: Phaser.GameObjects.Text;
  private tThrust!: Phaser.GameObjects.Text;
  private tWeight!: Phaser.GameObjects.Text;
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

  private line(x: number, y: number, s: string, size = 24, color: string = HEX.ink, bold = false, wrap = 0) {
    const t = txt(this, x, y, s, size, color, bold).setOrigin(0, 0.5);
    if (wrap > 0) t.setWordWrapWidth(wrap).setOrigin(0, 0);
    return this.keep(t, 71);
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
    this.clearOverlay();
    if (retry) {
      // Fast retry: no card, straight back into the seat.
      this.phase = 'flying';
      return;
    }
    this.phase = 'brief';
    const x = 212;
    this.keep(panel(this, 172, 150, 680, 430));
    this.keep(txt(this, W / 2, 200, `Mission ${m.id}: ${m.name}`, 38), 71);
    this.line(x, 250, m.goal, 24, HEX.ink, true, 600);
    this.line(x, 330, m.hint, 22, HEX.dim, false, 600);
    this.line(x, 410, `${m.body}   mass ${m.mass} kg   thrust ${m.thrust} N   gravity ${m.g} m/s\u00b2`, 20, HEX.fuel);
    this.line(x, 448, 'Hold the screen, or the space bar, to fire the engine.', 20, HEX.dim);
    this.keep(
      button(this, W / 2, 520, 240, 72, 'Launch', () => {
        this.clearOverlay();
        this.phase = 'flying';
      }),
      72,
    );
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

    this.own(txt(this, W / 2, 44, `Mission ${m.id}: ${m.name}`, 28));
    this.own(txt(this, W / 2, 78, m.goal, 18, HEX.dim, false));

    // HUD: only the quantities the pilot steers by.
    this.own(panel(this, 24, 120, 220, 214, 0.8));
    this.own(txt(this, 44, 148, 'Altitude', 18, HEX.dim, false).setOrigin(0, 0.5));
    this.tAlt = this.own(txt(this, 44, 186, '', 40).setOrigin(0, 0.5));
    this.own(txt(this, 44, 234, 'Speed', 18, HEX.dim, false).setOrigin(0, 0.5));
    this.tSpeed = this.own(txt(this, 44, 272, '', 40).setOrigin(0, 0.5));
    this.own(txt(this, 44, 310, `safe: under ${m.safeSpeed} m/s`, 18, HEX.dim, false).setOrigin(0, 0.5));
    this.tNet = this.own(txt(this, 24, 368, '', 20, HEX.dim, false).setOrigin(0, 0.5));

    this.own(txt(this, GAUGE.x + GAUGE.w / 2, GAUGE.y - 26, 'Fuel', 18, HEX.dim, false));
    this.gauge = this.own(this.add.graphics());
    this.tFuel = this.own(txt(this, GAUGE.x + GAUGE.w / 2, GAUGE.y + GAUGE.h + 30, '', 30, HEX.fuel));
    this.own(txt(this, GAUGE.x + GAUGE.w / 2, GAUGE.y + GAUGE.h + 62, 'left', 18, HEX.dim, false));
    if (m.fuelLimit !== undefined) {
      const keepFrac = 1 - m.fuelLimit;
      const y = GAUGE.y + GAUGE.h * (1 - keepFrac);
      const mark = this.own(this.add.graphics());
      mark.lineStyle(3, C.bad, 1).lineBetween(GAUGE.x - 14, y, GAUGE.x + GAUGE.w + 6, y);
      this.own(
        txt(this, GAUGE.x - 20, y, `keep ${fracText(Math.round(keepFrac * 8), 8)}`, 18, HEX.bad, false).setOrigin(1, 0.5),
      );
    }

    this.ghostG = this.own(this.add.graphics());
    this.arrows = this.own(this.add.graphics());
    this.tThrust = this.own(txt(this, 0, 0, '', 18, HEX.good, false).setOrigin(1, 0.5));
    this.tWeight = this.own(txt(this, 0, 0, `weight ${Math.round(weight(m))} N`, 18, '#ffb39f', false).setOrigin(0, 0.5));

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

    this.tHint = this.own(txt(this, W / 2, GROUND_Y + 60, 'Hold to fire the engine', 22, HEX.dim, false));
    this.render();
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

    const speed = Math.abs(s.v);
    this.tAlt.setText(`${s.h.toFixed(1)} m`);
    this.tSpeed.setText(`${speed.toFixed(1)} m/s`);
    this.tSpeed.setColor(speed <= m.safeSpeed ? HEX.good : speed <= m.safeSpeed * 2.5 ? HEX.fuel : HEX.bad);
    const net = netForce(m, s.burning);
    this.tNet.setText(`Net force: ${Math.abs(Math.round(net))} N ${net >= 0 ? 'up' : 'down'}`);

    // Force arrows, to scale: weight always, thrust only while burning.
    const cy = y - 42;
    const a = this.arrows;
    a.clear();
    const wLen = weight(m) / NEWTONS_PER_PX;
    a.lineStyle(6, C.weight, 1).lineBetween(LX + 70, cy, LX + 70, cy + wLen);
    a.fillStyle(C.weight, 1).fillTriangle(LX + 58, cy + wLen, LX + 82, cy + wLen, LX + 70, cy + wLen + 16);
    this.tWeight.setPosition(LX + 90, cy + wLen / 2);
    if (s.burning) {
      const tLen = m.thrust / NEWTONS_PER_PX;
      a.lineStyle(6, C.thrust, 1).lineBetween(LX - 70, cy, LX - 70, cy - tLen);
      a.fillStyle(C.thrust, 1).fillTriangle(LX - 82, cy - tLen, LX - 58, cy - tLen, LX - 70, cy - tLen - 16);
      this.tThrust.setPosition(LX - 90, cy - tLen / 2).setText(`thrust ${m.thrust} N`);
    } else {
      this.tThrust.setText('');
    }

    // Fuel gauge, marked in eighths.
    const left = s.fuel / m.tank;
    const gq = this.gauge;
    gq.clear();
    gq.fillStyle(C.slot, 1).fillRect(GAUGE.x, GAUGE.y, GAUGE.w, GAUGE.h);
    const low = m.fuelLimit !== undefined && 1 - left > m.fuelLimit;
    gq.fillStyle(low ? C.bad : C.fuel, 1).fillRect(GAUGE.x, GAUGE.y + GAUGE.h * (1 - left), GAUGE.w, GAUGE.h * left);
    gq.lineStyle(2, C.hull, 0.7);
    for (let i = 1; i < 8; i++) {
      const ty = GAUGE.y + (GAUGE.h * i) / 8;
      gq.lineBetween(GAUGE.x, ty, GAUGE.x + (i % 2 === 0 ? 20 : 12), ty);
    }
    gq.lineStyle(3, C.hull, 1).strokeRect(GAUGE.x, GAUGE.y, GAUGE.w, GAUGE.h);
    this.tFuel.setText(nearestFraction(left));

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
    this.tThrust.setText('');
    this.tWeight.setText('');

    const earned = starsForFlight(m, outcome, speed, used);
    const news = this.award(m, earned);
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
      void news.then((n) => this.showDebrief(outcome, speed, used, earned, n));
    });
  }

  /** Bank the stars; report new badges, and a new rank or a new Moon Base building, if any. */
  private async award(m: Mission, earned: number): Promise<News> {
    if (earned === 0) return { badges: [], line: null };
    const familyBefore = await familyStars();
    const award = await awardStars(this.childId, ENTRY.levels[m.id - 1].key, earned);
    this.stars = award.map;
    const badges = newBadges(award.before, award.map);
    const before = rankFor(award.total - award.gained);
    const after = rankFor(award.total);
    const opened = buildingsOpened(familyBefore, familyBefore + award.gained);
    if (opened.length > 0) {
      const id = buildingByName(opened[0])?.id;
      const treat = id ? (await getTreats())[id]?.text : undefined;
      return { badges, line: `New in the Moon Base: ${opened[0]}${treat ? '. A family treat is waiting!' : ''}` };
    }
    return { badges, line: after.index > before.index ? `New rank: ${after.name}` : null };
  }

  private showDebrief(outcome: Outcome, speed: number, used: number, earned: number, news: News): void {
    this.phase = 'debrief';
    this.clearOverlay();
    const m = this.mission;
    const x = 152;
    this.keep(panel(this, 112, 56, 800, 656, 1));

    const title =
      outcome === 'landed' ? 'Soft landing' : outcome === 'overfuel' ? 'Down safe, but over the fuel budget' : 'Crash';
    const color = outcome === 'landed' ? HEX.good : outcome === 'overfuel' ? HEX.fuel : HEX.bad;
    this.keep(txt(this, W / 2, 98, title, 38, color), 71);
    this.keep(starRow(this, W / 2, 144, earned, 15), 71);

    const w = Math.round(weight(m));
    const net = m.thrust - w;
    this.line(
      x,
      188,
      `Touchdown speed: ${speed.toFixed(1)} m/s  (safe is under ${m.safeSpeed})`,
      24,
      speed <= m.safeSpeed ? HEX.ink : HEX.bad,
    );
    const budget =
      m.fuelLimit !== undefined ? `  (budget: ${fracText(Math.round(m.fuelLimit * 8), 8)})` : '';
    this.line(
      x,
      226,
      `Fuel used: ${pct(used)}, about ${nearestFraction(used)} of the tank${budget}`,
      24,
      outcome === 'overfuel' ? HEX.fuel : HEX.ink,
    );
    this.line(x, 264, `Weight = mass \u00d7 g = ${m.mass} \u00d7 ${m.g} = ${w} N`, 22, HEX.dim);
    this.line(x, 298, `Net force while burning = thrust \u2212 weight = ${m.thrust} \u2212 ${w} = ${net} N up`, 22, HEX.dim);

    this.drawGraph(x, 362, 400, 150);

    // Paper bridge: one question to do off-screen.
    const px = 600;
    this.line(px, 340, 'Try it on paper', 20, HEX.fuel, true);
    this.line(px, 358, m.paper.q, 19, HEX.ink, false, 280);
    // The answer takes the button's place, clear of the badges below.
    const answer = this.line(px, 452, m.paper.a, 19, HEX.good, true, 280).setVisible(false);
    const reveal = this.keep(
      button(this, px + 80, 470, 160, 44, 'Show answer', () => {
        answer.setVisible(true);
        reveal.setVisible(false);
      }, { size: 18, fill: C.panelEdge, edge: C.sky, color: HEX.ink, radius: 12 }),
      72,
    );

    // One line under the graph: what went wrong, or what the next star takes.
    let note = outcome === 'crash' ? 'Too fast. Burn earlier, or for longer.' : '';
    if (outcome === 'overfuel') note = 'One late, strong burn uses less fuel than many early ones.';
    if (earned === 1) note = `Second star: touch down at ${GENTLE_SPEED} m/s or slower.`;
    if (earned === 2) note = `Third star: also use no more than ${fracText(Math.round(m.par * 8), 8)} of the fuel.`;
    if (earned === 3) note = 'Three stars. A textbook landing.';
    if (news.line) note = news.line;
    if (Date.now() - this.sessionStart > 15 * 60 * 1000) note = '15 minutes of flying. A good place to stop for today.';
    const noteY = news.badges.length > 0 ? 602 : 590;
    if (note) this.keep(txt(this, W / 2, noteY, note, 22, news.line ? HEX.good : HEX.dim, Boolean(news.line)), 71);

    news.badges.forEach((badge, i) => {
      const x = W / 2 + (i - (news.badges.length - 1) / 2) * 230 - 63;
      const patch = this.keep(badgePatch(this, x, 561, 44, badge, true), 71).setScale(0);
      patch.add(txt(this, 32, 0, badge.name, 20).setOrigin(0, 0.5));
      this.tweens.add({ targets: patch, scale: 1, duration: 450, delay: 300 + i * 260, ease: 'Back.easeOut' });
    });
    if (news.badges.length > 0) say(...badgeNews(news.badges));

    const next = MISSIONS.find((k) => k.id === m.id + 1);
    const canNext = outcome === 'landed' && next !== undefined;
    const quiet = { fill: C.panelEdge, edge: C.sky, color: HEX.ink, size: 24 };
    const retryX = canNext ? 300 : 400;
    this.keep(
      button(this, retryX, 654, 190, 64, 'Retry', () => this.startBrief(m, true), canNext ? quiet : { size: 24 }),
      72,
    );
    if (canNext && next) {
      this.keep(button(this, 512, 654, 210, 64, 'Next mission', () => this.startBrief(next, false), { size: 24 }), 72);
    }
    this.keep(button(this, canNext ? 724 : 624, 654, 190, 64, 'Missions', () => this.showSelect(), quiet), 72);
  }

  /** Speed against time, with engine-on stretches shaded. */
  private drawGraph(x: number, y: number, w: number, h: number): void {
    const m = this.mission;
    const g = this.keep(this.add.graphics(), 71);
    const tMax = Math.max(this.samples[this.samples.length - 1].t, 0.1);
    const vMax = Math.max(...this.samples.map((p) => Math.abs(p.v)), m.safeSpeed * 2);
    const X = (t: number) => x + 44 + (t / tMax) * (w - 44);
    const Y = (v: number) => y + h - (Math.abs(v) / vMax) * h;

    g.fillStyle(C.slot, 1).fillRect(x + 44, y, w - 44, h);
    g.fillStyle(C.fuel, 0.28);
    let from: number | null = null;
    this.samples.forEach((p, i) => {
      if (p.burning && from === null) from = p.t;
      const last = i === this.samples.length - 1;
      if (from !== null && (!p.burning || last)) {
        g.fillRect(X(from), y, X(p.t) - X(from), h);
        from = null;
      }
    });
    // Safe-speed line, dashed.
    g.lineStyle(2, C.good, 0.9);
    for (let dx = 0; dx < w - 44; dx += 14) g.lineBetween(x + 44 + dx, Y(m.safeSpeed), x + 44 + dx + 7, Y(m.safeSpeed));
    g.lineStyle(3, 0xffffff, 1);
    g.beginPath();
    this.samples.forEach((p, i) => (i === 0 ? g.moveTo(X(p.t), Y(p.v)) : g.lineTo(X(p.t), Y(p.v))));
    g.strokePath();
    g.lineStyle(2, C.hullDark, 1).strokeRect(x + 44, y, w - 44, h);

    this.line(x, y - 18, 'Speed over time (shaded = engine on)', 18, HEX.dim);
    this.keep(txt(this, x + 36, y + 8, `${vMax.toFixed(0)}`, 16, HEX.dim, false).setOrigin(1, 0.5), 71);
    this.keep(txt(this, x + 36, y + h - 6, '0', 16, HEX.dim, false).setOrigin(1, 0.5), 71);
    this.keep(txt(this, x + 14, y + h / 2, 'm/s', 16, HEX.dim, false), 71);
    this.keep(txt(this, x + w, y + h + 16, `${tMax.toFixed(1)} s`, 16, HEX.dim, false).setOrigin(1, 0.5), 71);
    this.keep(txt(this, x + 44, y + h + 16, '0 s', 16, HEX.dim, false).setOrigin(0, 0.5), 71);
  }

  private goHome(): void {
    hush();
    sfx.thrustOff();
    this.scene.start('Hub');
  }
}
