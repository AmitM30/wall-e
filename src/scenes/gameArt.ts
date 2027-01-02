/** Each game's small drawing for its tile on the hub. */
import * as Phaser from 'phaser';
import { C, drawStar } from '../core/ui';

export interface GameArt {
  /** The box the drawing fills, centred on (0, 0). The hub scales it to the tile. */
  w: number;
  h: number;
  draw(g: Phaser.GameObjects.Graphics): void;
}

const rocket: GameArt = {
  w: 128,
  h: 184,
  draw(g) {
    const y = 5;
    g.fillStyle(C.accent, 1).fillTriangle(-34, y - 40, 0, y - 96, 34, y - 40);
    g.fillStyle(C.accentDark, 1).fillTriangle(-34, y + 70, -62, y + 86, -34, y + 30);
    g.fillStyle(C.accentDark, 1).fillTriangle(34, y + 70, 62, y + 86, 34, y + 30);
    g.fillStyle(C.hull, 1).fillRoundedRect(-34, y - 40, 68, 116, 8);
    g.fillStyle(C.slot, 1).fillRect(-24, y - 28, 48, 92);
    // Six of ten slots filled: the game in one picture.
    for (let i = 0; i < 10; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = -22 + col * 23;
      const by = y + 46 - row * 18;
      g.fillStyle(i < 6 ? C.fuel : C.slot, 1).fillRect(bx, by, 21, 16);
      if (i >= 6) g.lineStyle(2, C.slotEdge, 1).strokeRect(bx + 1, by + 1, 19, 14);
    }
  },
};

/** A cart rolling down to its pad. Drawn close together, so that it is not tiny on a narrow tile. */
const cart: GameArt = {
  w: 166,
  h: 100,
  draw(g) {
    const y = 24;
    g.fillStyle(C.panelEdge, 1).fillTriangle(-80, y - 54, -80, y + 12, -14, y + 12);
    g.fillStyle(C.ground, 1).fillRect(-83, y + 12, 166, 12);
    g.fillStyle(C.hull, 1).fillRoundedRect(36, y + 6, 46, 8, 4);
    g.fillStyle(C.fuelLight, 1).fillRect(52, y - 62, 5, 68);
    g.fillStyle(C.good, 1).fillTriangle(57, y - 62, 83, y - 50, 57, y - 38);
    g.fillStyle(C.accent, 1).fillRoundedRect(-42, y - 42, 72, 34, 8);
    g.fillStyle(C.accentDark, 1).fillRect(-42, y - 18, 72, 10);
    g.fillStyle(C.hull, 1).fillCircle(-4, y - 56, 17);
    g.fillStyle(C.slot, 1).fillRoundedRect(-12, y - 63, 22, 13, 6);
    for (const x of [-26, 14]) {
      g.fillStyle(C.skyDeep, 1).fillCircle(x, y - 1, 13);
      g.fillStyle(C.hullDark, 1).fillCircle(x, y - 1, 5);
    }
    g.fillStyle(C.freshLight, 0.8).fillRect(-76, y - 34, 26, 5).fillRect(-68, y - 18, 20, 5);
  },
};

const lander: GameArt = {
  w: 176,
  h: 112,
  draw(g) {
    const y = -10;
    g.lineStyle(5, C.hullDark, 1);
    g.lineBetween(-26, y + 20, -48, y + 56);
    g.lineBetween(26, y + 20, 48, y + 56);
    g.lineBetween(-58, y + 56, -38, y + 56);
    g.lineBetween(38, y + 56, 58, y + 56);
    g.fillStyle(C.hull, 1).fillRoundedRect(-40, y - 30, 80, 54, 12);
    g.fillStyle(0x6cc3ff, 1).fillCircle(0, y - 6, 14);
    g.fillStyle(C.hullDark, 1).fillRect(-12, y + 24, 24, 10);
    g.fillStyle(C.fuel, 1).fillTriangle(-10, y + 34, 10, y + 34, 0, y + 64);
    // Thrust up, weight down.
    g.lineStyle(5, C.thrust, 1).lineBetween(-76, y + 30, -76, y - 28);
    g.fillStyle(C.thrust, 1).fillTriangle(-86, y - 26, -66, y - 26, -76, y - 44);
    g.lineStyle(5, C.weight, 1).lineBetween(76, y - 28, 76, y + 30);
    g.fillStyle(C.weight, 1).fillTriangle(66, y + 28, 86, y + 28, 76, y + 46);
  },
};

/** An astronaut at the top of a hop, over three tiles of the number line. */
const hopper: GameArt = {
  w: 166,
  h: 128,
  draw(g) {
    g.fillStyle(C.ground, 1).fillRect(-83, 52, 166, 12);
    for (let i = 0; i < 3; i++) {
      const x = -80 + i * 55;
      g.fillStyle(i === 2 ? C.fuelLight : C.hull, 1).fillRoundedRect(x, 14, 50, 44, 9);
      // Dots for the number of each tile: one, two, three.
      g.fillStyle(C.slot, 1);
      for (let d = 0; d <= i; d++) g.fillCircle(x + 25 + (d - i / 2) * 14, 36, 5.5);
    }
    // The way it has come.
    for (let k = 1; k < 9; k++) {
      const t = k / 9;
      g.fillStyle(0xffffff, 0.85).fillCircle(-55 + 55 * t, 6 - 120 * t * (1 - t), 3.5);
    }
    g.fillStyle(C.accentDark, 1).fillRoundedRect(-17, -11, 14, 11, 3).fillRoundedRect(5, -11, 14, 11, 3);
    g.fillStyle(C.hull, 1).fillRoundedRect(-18, -40, 38, 32, 11);
    g.fillStyle(C.accent, 1).fillRect(-18, -20, 38, 6);
    g.fillStyle(C.hull, 1).fillCircle(1, -41, 23);
    g.fillStyle(C.slot, 1).fillRoundedRect(-11, -51, 30, 20, 9);
  },
};

/** For a game that has no drawing of its own yet. */
const star: GameArt = { w: 100, h: 100, draw: (g) => drawStar(g, 0, 4, 50, true) };

/** By game id. A new game adds its drawing here. */
const ART: Record<string, GameArt> = { make10: rocket, 'moon-hopper': hopper, 'push-roll': cart, lander };

export const gameArt = (id: string): GameArt => ART[id] ?? star;
