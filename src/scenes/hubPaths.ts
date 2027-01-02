/**
 * The hub's learning paths: one row each, the games from left to right in learning
 * order, joined by a trail, with the next one to play marked on each path. A row
 * with more games than fit slides under the finger, or by the arrow at its end.
 * A game that is not open yet is a wrapped present (core/newGames.ts says which):
 * these tiles are the only way into a game, so that is where it is kept shut.
 */
import * as Phaser from 'phaser';
import { PATHS, gameStars, gamesOn, hasEnoughStars, nextGame, type GameEntry, type PathId } from '../core/catalog';
import { GAME_MORE_STARS, GAME_OPEN, GAME_TOMORROW } from '../core/endLines';
import { markUnwrapped } from '../core/gameGate';
import { toUnwrap, type Gate } from '../core/newGames';
import { FIRST_X, TILE_GAP, TILE_W, maxSlide, nearestStop, nextStop, restingStop, rowBoxes, slideTo, tileX } from '../core/hubRows';
import { settings } from '../core/settings';
import { audioContext, sfx, unlockAudio } from '../core/sfx';
import type { StarMap } from '../core/stars';
import { C, HEX, W, drawStar, fingerAt, txt } from '../core/ui';
import { say } from '../core/voice';
import { gameArt } from './gameArt';
import { drawWrapped } from './wrappedTile';

const COLOURS: Record<PathId, { main: number; dark: number }> = {
  numbers: { main: C.fuel, dark: C.fuelDark },
  art: { main: 0xff8fb8, dark: 0xb5547a },
  physics: { main: 0x6cc3ff, dark: 0x3f7fd0 },
};

/** A finger that moves further than this is sliding the row, not tapping a game. */
const SLIDE_START = 16;

/** A tile that still has its paper on. */
interface Cover {
  real: Phaser.GameObjects.Container;
  wrap: Phaser.GameObjects.Container;
  track: Phaser.GameObjects.Container;
}

interface Row {
  id: PathId;
  count: number;
  top: number;
  h: number;
  track: Phaser.GameObjects.Container;
  slid: number;
  /** Counts every move of the row: a press on it that has seen one is no longer a tap. */
  moves: number;
  arrows: Phaser.GameObjects.Container[];
}

/** Where the child has slid each row to, kept while the hub is redrawn after a sync. */
export type Slides = Partial<Record<PathId, number>>;

/** What the rows need to know of the games that are wrapped. */
export interface Presents {
  gate: Gate;
  childId: string;
  /** Called once the presents that had to unwrap are gone: at once if there were none. */
  unwrapped: () => void;
  /** Whether the date has changed since the hub was drawn. If so it is about to be drawn again. */
  newDay: () => boolean;
}

export function drawPaths(
  scene: Phaser.Scene,
  stars: StarMap,
  age: number,
  slides: Slides,
  covered: () => boolean,
  { gate, childId, unwrapped, newDay }: Presents,
): void {
  const fresh = toUnwrap(gate);
  const covers: Cover[] = [];
  const paths = PATHS.map((p) => ({ ...p, games: gamesOn(p.id) })).filter((p) => p.games.length > 0);
  const { tops, h } = rowBoxes(paths.length);
  /** The one finger that can slide a row, and whether it has moved far enough to do so. */
  let held: { pointer: Phaser.Input.Pointer; row: Row; x: number; from: number; moved: boolean } | null = null;

  const rows = paths.map((path, i): Row => {
    const top = tops[i];
    const mid = top + h / 2;
    const colour = COLOURS[path.id];
    const count = path.games.length;
    // "Next for you" is chosen among the open games only.
    const open = path.games.filter((g) => gate.open.has(g.id));
    const marked = nextGame(open, stars, age);
    const next = marked === null ? null : path.games.indexOf(open[marked]);
    // Where the child left it, and on a fresh row with what is new in view, or the next game. Always at a stop.
    const kept = slides[path.id];
    const inView = [path.games.findIndex((g) => fresh.includes(g.id)), next ?? -1, path.games.findIndex((g) => g.id === gate.next)];
    const slid = kept === undefined ? slideTo(count, inView.find((i) => i >= 0) ?? null) : nearestStop(count, kept);

    // The path's own stretch of land.
    const land = scene.add.graphics();
    land.fillStyle(colour.main, 0.08).fillRoundedRect(8, top - 6, W - 16, h + 12, 26);

    const track = scene.add.container(-slid, 0).setName(`row-${path.id}`);
    track.add(trail(scene, path.games, stars, mid, colour.main));
    const row: Row = { id: path.id, count, top, h, track, slid, moves: 0, arrows: [] };
    const moves = () => row.moves;
    // A game that is tapped while a present waits: the hub is on its way out.
    const started = () => (leaving = true);
    path.games.forEach((game, k) => {
      const x = tileX(k);
      if (!gate.open.has(game.id)) {
        const line = game.id !== gate.next ? null : gate.tomorrow ? GAME_TOMORROW : GAME_MORE_STARS;
        track.add(present(scene, game, x, mid, h, gate.tomorrow && game.id === gate.next, moves, (c) => {
          // Overnight, "tomorrow" has come: the hub is drawn again before anything is said.
          if (newDay()) return;
          shake(scene, c);
          sfx.rustle();
          if (line) say(line);
        }));
        return;
      }
      const real = tile(scene, game, stars, x, mid, h, k === next, moves, started);
      track.add(real);
      if (!fresh.includes(game.id)) return;
      // Not seen yet, and no way in until the paper is off.
      real.setVisible(false);
      const wrap = present(scene, game, x, mid, h, false, moves, () => burst());
      track.add(wrap);
      covers.push({ real, wrap, track });
    });
    if (maxSlide(count) > 0) {
      // Tiles that slide to the left go under the path's picture.
      const cover = scene.add.graphics();
      cover.fillStyle(C.sky, 1).fillRect(0, top - 11, FIRST_X - 6, h + 20);
      cover.fillStyle(colour.main, 0.08).fillRoundedRect(8, top - 6, FIRST_X - 14, h + 12, { tl: 26, bl: 26, tr: 0, br: 0 });
      // And what is hidden there takes no taps.
      scene.add.zone(0, top - 6, FIRST_X - 6, h + 12).setOrigin(0).setInteractive();
    }
    emblem(scene, path.id, path.name, mid, colour);
    if (maxSlide(count) > 0) {
      row.arrows = ([-1, 1] as const).map((way) =>
        arrow(scene, way < 0 ? FIRST_X - 8 : W - 25, mid, way, colour.main, moves, () => slide(row, nextStop(count, row.slid, way), true)).setName(
          `${path.id}-${way < 0 ? 'back' : 'on'}`,
        ),
      );
      showArrows(row);
    }
    return row;
  });

  let burstDone = false;
  /** A game has been tapped: the hub is on its way out, and the paper stays on for the next visit. */
  let leaving = false;
  let gone = false;
  scene.events.once('shutdown', () => (gone = true));
  let over = false;
  const done = () => {
    // Not after the hub has been left: the next visit has its own presents.
    if (over || gone) return;
    over = true;
    unwrapped();
  };
  /** The paper comes off, once, with its sound and its line. */
  function burst(): void {
    if (burstDone) return;
    burstDone = true;
    // Noted as the child sees it: leaving before this shows it again next time.
    void markUnwrapped(childId, fresh);
    sfx.rustle();
    sfx.chime();
    const said = say(GAME_OPEN);
    for (const { real, wrap, track } of covers) {
      wrap.disableInteractive();
      real.setVisible(true).setAlpha(0);
      scene.tweens.add({ targets: real, alpha: 1, duration: 300 });
      scene.tweens.add({ targets: wrap, scale: wrap.scale * 1.25, alpha: 0, angle: 6, duration: 600, ease: 'Sine.easeOut' });
      const bits = scene.add.particles(wrap.x, wrap.y, 'spark', {
        speed: { min: 90, max: 300 },
        lifespan: 800,
        scale: { start: 1.4, end: 0 },
        tint: [0xff8fb8, C.fuelLight, 0xffffff],
        emitting: false,
      });
      track.add(bits);
      bits.explode(28);
    }
    scene.time.delayedCall(900, () => {
      for (const { wrap } of covers) wrap.destroy();
      // A redraw would cut the line off: it waits until that is said, though not for ever.
      void said.then(done);
    });
    scene.time.delayedCall(4000, done);
  }
  /** Waits for nothing to be in the way: a card, or the parent page. */
  function burstWhenClear(): void {
    if (burstDone || leaving || gone) return;
    if (covered() || !scene.input.enabled) scene.time.delayedCall(500, burstWhenClear);
    else burst();
  }
  /** The present hops, to draw the eye. */
  const hop = () => {
    if (burstDone) return;
    for (const { wrap } of covers) {
      scene.tweens.add({ targets: wrap, y: wrap.y - 10, duration: 160, yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
    }
  };
  if (covers.length === 0) done();
  else {
    hop();
    scene.time.addEvent({ delay: 2500, loop: true, callback: hop });
    // A browser that has had no tap yet plays no sound. Then the present waits for the first finger.
    if (audioContext()?.state === 'running' || !(settings.sound || settings.voice)) scene.time.delayedCall(900, burstWhenClear);
    else {
      // The tile under the finger has had its say first: a tap on a game starts that game.
      scene.input.once('pointerup', () => {
        unlockAudio();
        burstWhenClear();
      });
    }
  }

  function showArrows(row: Row): void {
    const [back, on] = row.arrows;
    back?.setVisible(row.slid > 0);
    on?.setVisible(row.slid < maxSlide(row.count));
  }

  function slide(row: Row, to: number, smooth: boolean): void {
    row.slid = to;
    row.moves += 1;
    slides[row.id] = to;
    scene.tweens.killTweensOf(row.track);
    if (smooth) scene.tweens.add({ targets: row.track, x: -to, duration: 260, ease: 'Sine.easeOut' });
    else row.track.x = -to;
    showArrows(row);
  }

  scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
    // A second finger is not heard until the first has lifted.
    if (held?.pointer.isDown || covered()) return;
    const { x, y } = fingerAt(p);
    const row = rows.find((r) => y >= r.top && y <= r.top + r.h && maxSlide(r.count) > 0);
    held = row ? { pointer: p, row, x, from: -row.track.x, moved: false } : null;
  });
  scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (p !== held?.pointer || !p.isDown || covered()) return;
    const { x } = fingerAt(p);
    held.moved ||= Math.abs(x - held.x) > SLIDE_START;
    if (held.moved) slide(held.row, Phaser.Math.Clamp(held.from + held.x - x, 0, maxSlide(held.row.count)), false);
  });
  const letGo = (p: Phaser.Input.Pointer) => {
    if (p !== held?.pointer) return;
    // A touch the system took away is no flick.
    const travel = p.wasCanceled ? 0 : held.x - fingerAt(p).x;
    if (held.moved) slide(held.row, restingStop(held.row.count, held.row.slid, travel), true);
    held = null;
  };
  scene.input.on('pointerup', letGo);
  scene.input.on('pointerupoutside', letGo);
}

/** The road through a row: bright as far as the games with enough stars lead, and dots where it goes on. */
function trail(scene: Phaser.Scene, games: GameEntry[], stars: StarMap, y: number, colour: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  let from = 66;
  let lit = true;
  games.forEach((game, i) => {
    const to = tileX(i);
    g.fillStyle(colour, lit ? 1 : 0.3).fillRect(from, y - 6, to - from, 12);
    from = to;
    lit &&= hasEnoughStars(game, stars);
  });
  const end = from + TILE_W / 2;
  for (let x = end + TILE_GAP / 2 + 6, r = 7; x < W - 20 && r > 2; x += 30, r -= 0.6) {
    g.fillStyle(colour, 0.45).fillCircle(x, y, r);
  }
  return g;
}

/** The path's picture and its name, so that a child who cannot read knows which is which. */
function emblem(scene: Phaser.Scene, id: PathId, name: string, mid: number, colour: { main: number; dark: number }): void {
  const y = mid - 12;
  const g = scene.add.graphics();
  g.fillStyle(colour.dark, 1).fillCircle(66, y + 4, 36);
  g.fillStyle(C.panel, 1).fillCircle(66, y, 36);
  g.lineStyle(4, colour.main, 1).strokeCircle(66, y, 36);
  if (id === 'numbers') {
    // One block, two, three: counting, without a digit.
    [1, 2, 3].forEach((n, col) => {
      for (let i = 0; i < n; i++) g.fillStyle(colour.main, 1).fillRect(44 + col * 16, y + 8 - i * 13, 12, 11);
    });
  } else if (id === 'physics') {
    g.fillStyle(colour.main, 1).fillRoundedRect(46, y - 9, 40, 18, 5);
    for (const x of [55, 77]) {
      g.fillStyle(C.hull, 1).fillCircle(x, y + 11, 8);
      g.fillStyle(C.skyDeep, 1).fillCircle(x, y + 11, 3);
    }
    g.fillStyle(colour.main, 0.6).fillRect(40, y - 18, 22, 4);
  } else {
    // A painter's board with its dabs of paint.
    g.fillStyle(C.hull, 1).fillEllipse(66, y, 48, 40);
    g.fillStyle(C.panel, 1).fillCircle(75, y + 9, 6);
    for (const [dx, dy, c] of [
      [-13, -6, C.accent],
      [1, -11, C.fuel],
      [13, -5, C.fresh],
      [-10, 9, 0x6cc3ff],
    ]) {
      g.fillStyle(c, 1).fillCircle(66 + dx, y + dy, 5.5);
    }
  }
  txt(scene, 66, mid + 38, name, 19);
}

function tile(
  scene: Phaser.Scene,
  game: GameEntry,
  stars: StarMap,
  x: number,
  y: number,
  h: number,
  isNext: boolean,
  moves: () => number,
  started: () => void,
): Phaser.GameObjects.Container {
  const w = TILE_W;
  const colour = COLOURS[game.path];
  const parts: Phaser.GameObjects.GameObject[] = [];

  if (isNext) {
    const halo = scene.add.graphics();
    halo.lineStyle(12, C.fresh, 0.45).strokeRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 12, 26);
    scene.tweens.add({ targets: halo, alpha: 0.15, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    parts.push(halo);
  }

  const g = scene.add.graphics();
  g.fillStyle(isNext ? C.freshDark : colour.dark, 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 22);
  g.fillStyle(C.panel, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 22);
  g.lineStyle(isNext ? 5 : 2, isNext ? C.fresh : colour.main, isNext ? 1 : 0.6).strokeRoundedRect(-w / 2, -h / 2, w, h, 22);
  // The window the drawing looks out of.
  const winW = 98;
  const winH = h - 16;
  g.fillStyle(colour.main, 0.16).fillRoundedRect(-w / 2 + 8, -winH / 2, winW, winH, 16);
  parts.push(g);

  const art = gameArt(game.id);
  const artG = scene.add.graphics();
  art.draw(artG);
  artG.setScale(Math.min((winW - 8) / art.w, (winH - 6) / art.h)).setPosition(-w / 2 + 8 + winW / 2, 0);
  parts.push(artG);
  // Only the next game moves, so that the eye goes there.
  if (isNext) scene.tweens.add({ targets: artG, y: -4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  const left = -w / 2 + 116;
  const title = txt(scene, left, -14, game.title, 23).setOrigin(0, 0.5);
  title.setWordWrapWidth(w / 2 - left - 8);
  const earned = gameStars(game, stars);
  const sg = scene.add.graphics();
  drawStar(sg, left + 10, h / 2 - 22, 10, true);
  const count = txt(scene, left + 26, h / 2 - 22, `${earned} / ${game.levels.length * 3}`, 19, HEX.fuel, false).setOrigin(0, 0.5);
  parts.push(title, sg, count);

  if (isNext) {
    // A play button says "here" to a child who does not read; the words say it to one who does.
    const play = scene.add.graphics();
    play.fillStyle(C.fresh, 1).fillCircle(w / 2 - 25, h / 2 - 23, 18);
    play.fillStyle(C.panel, 1).fillTriangle(w / 2 - 31, h / 2 - 33, w / 2 - 31, h / 2 - 13, w / 2 - 15, h / 2 - 23);
    const pill = scene.add.graphics();
    pill.fillStyle(C.fresh, 1).fillRoundedRect(w / 2 - 138, -h / 2 - 11, 126, 24, 12);
    parts.push(play, pill, txt(scene, w / 2 - 75, -h / 2 + 1, 'Next for you', 16, HEX.dark));
  }

  const c = scene.add.container(x, y, parts);
  c.setSize(w, h);
  onTap(c, moves, () => sfx.tap(), () => {
    started();
    scene.scene.start(game.scene);
  });
  return c;
}

/** A wrapped game: its present where the tile would be. It can be tapped, and starts nothing. */
function present(
  scene: Phaser.Scene,
  game: GameEntry,
  x: number,
  y: number,
  h: number,
  tomorrow: boolean,
  moves: () => number,
  tapped: (c: Phaser.GameObjects.Container) => void,
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  drawWrapped(g, TILE_W, h, COLOURS[game.path].main, tomorrow);
  const c = scene.add.container(x, y, [g]).setName(`wrapped-${game.id}`);
  c.setSize(TILE_W, h);
  onTap(c, moves, () => {}, () => tapped(c));
  return c;
}

/** A gentle no: it wobbles and stays shut. */
function shake(scene: Phaser.Scene, c: Phaser.GameObjects.Container): void {
  scene.tweens.killTweensOf(c);
  c.setAngle(0);
  scene.tweens.add({ targets: c, angle: 2.5, duration: 70, yoyo: true, repeat: 3, ease: 'Sine.easeInOut', onComplete: () => c.setAngle(0) });
}

/** A tap on a tile of a row. */
function onTap(c: Phaser.GameObjects.Container, moves: () => number, down: () => void, up: () => void): void {
  c.setInteractive({ useHandCursor: true });
  // Only a press that began here counts, as with button() in ui.ts, and only while
  // the row has not moved under it. The first finger keeps it.
  let pressedBy: Phaser.Input.Pointer | null = null;
  let movesAtPress = 0;
  const letGo = () => {
    pressedBy = null;
    c.setScale(1);
  };
  c.on('pointerdown', (p: Phaser.Input.Pointer) => {
    if (pressedBy?.isDown) return;
    pressedBy = p;
    movesAtPress = moves();
    c.setScale(0.97);
    unlockAudio();
    down();
  });
  c.on('pointerout', (p: Phaser.Input.Pointer) => {
    if (p === pressedBy) letGo();
  });
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (p !== pressedBy) return;
    letGo();
    if (!p.wasCanceled && moves() === movesAtPress) up();
  });
}

/** A round button at the end of a row, pointing to the games that are out of sight. */
function arrow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  way: 1 | -1,
  colour: number,
  moves: () => number,
  onTap: () => void,
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(colour, 1).fillCircle(0, 0, 22);
  g.fillStyle(C.panel, 1).fillTriangle(-6 * way, -11, -6 * way, 11, 10 * way, 0);
  const chevron = scene.add.container(0, 0, [g]);
  scene.tweens.add({ targets: chevron, x: 3 * way, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const c = scene.add.container(x, y, [chevron]);
  c.setSize(48, 88);
  c.setInteractive({ useHandCursor: true });
  let pressedBy: Phaser.Input.Pointer | null = null;
  let movesAtPress = 0;
  c.on('pointerdown', (p: Phaser.Input.Pointer) => {
    if (pressedBy?.isDown) return;
    pressedBy = p;
    movesAtPress = moves();
  });
  c.on('pointerout', (p: Phaser.Input.Pointer) => {
    if (p === pressedBy) pressedBy = null;
  });
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (p !== pressedBy) return;
    pressedBy = null;
    // A finger that slid the row from here has had its say.
    if (p.wasCanceled || moves() !== movesAtPress) return;
    sfx.tap();
    onTap();
  });
  return c;
}
