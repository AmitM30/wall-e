// Steps for the learning paths. Devices and players come from browser.mjs.

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { Given, Then, When } from '@cucumber/cucumber';
import { CATALOG } from '../../src/core/catalog.ts';
import { eventually } from '../support/device.mjs';

/** The games marked "Next for you". A tile's pill stands above its name, and to the right of it. */
async function marked(device) {
  // The answer to a sync can redraw the hub once more.
  await device.page.waitForNetworkIdle({ idleTime: 300 });
  await device.hub();
  const texts = await device.texts('Hub');
  const pills = texts.filter((t) => t.text === 'Next for you');
  return texts
    .filter((t) => CATALOG.some((g) => g.title === t.text))
    .filter((g) => pills.some((p) => Math.abs(p.x - g.x - 71) < 20 && p.y < g.y && g.y - p.y < 80))
    .map((g) => g.text);
}

Then('{string} is marked "Next for you" on the {word}', async function (game, name) {
  const device = await this.device(name);
  await eventually(async () => assert.ok((await marked(device)).includes(game), `The mark should be on ${game}`));
});

Then('{string} is not marked on the {word}', async function (game, name) {
  const device = await this.device(name);
  await eventually(async () => assert.ok(!(await marked(device)).includes(game), `There should be no mark on ${game}`));
});

/** Writes stars for a game's levels into the device's storage, three to a level, as if earned here. */
When('{string} has {int} stars in {string} on the {word}', async function (tag, count, title, name) {
  const device = await this.device(name);
  // A request cut off by the reload would never count as over, and the network never as quiet.
  await device.page.waitForNetworkIdle({ idleTime: 300 });
  const game = CATALOG.find((g) => g.title === title);
  const levels = game.levels.slice(0, Math.ceil(count / 3)).map((l, i) => [l.key, Math.min(3, count - 3 * i)]);
  await device.keepLevelStars(tag, Object.fromEntries(levels));
  await device.reopenHub();
});

/** What a child's card lists as ideas: "Push: learned", path by path and in order. */
const ideasOn = (page) =>
  page.$$eval('.ideas section', (sections) =>
    sections.map((s) => [
      s.querySelector('h4').textContent,
      [...s.querySelectorAll('li')].map((li) => `${li.querySelector('span').textContent}: ${li.querySelector('em').textContent}`),
    ]),
  );

const IDEAS = {
  Numbers: ['Making 5', 'Making 6 to 9', 'Making 10', 'Take away', 'Making 20'],
  Art: ['Across then up', 'Rows and columns', 'Below zero', 'Twice the size', 'Slide it'],
  Physics: ['Push', 'Friction', 'Heavy and light', 'Slope and speed', 'Gravity', 'Force', 'Newtons', 'Net force and mass'],
};

/** Every idea in order, each "not met" but those said otherwise here. */
const expected = (states) =>
  Object.entries(IDEAS).map(([path, ideas]) => [path, ideas.map((idea) => `${idea}: ${states[idea] ?? 'not met'}`)]);

const AFTER = { 'Making 5': 'learned', Push: 'learned', Friction: 'practising' };

Then('the progress page lists the ideas in order, on the {word}', async function (name) {
  const { page } = await this.device(name);
  assert.deepEqual(await ideasOn(page), expected(AFTER));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'It should fit the screen');
  mkdirSync('scripts/shots', { recursive: true });
  await page.screenshot({ path: 'scripts/shots/bdd-progress-ideas.png', fullPage: true });
});

Then('the parent page on the {word} lists the ideas in order', async function (name) {
  const device = await this.device(name);
  await device.openParentPage();
  assert.deepEqual(await ideasOn(device.page), expected(AFTER));
  await device.closeParentPage();
});

// ---- A row with more games than fit. Real touches, on games that are not in the real catalogue.

/** The middle of the Art row, the second of three, and how far it is from one tile to the next. */
const ROW_Y = 292;
const TILE_STEP = 286;

const artRow = (page) =>
  page.evaluate(() => {
    const hub = window.__wallE.game.scene.getScene('Hub');
    const x = hub.sys.isActive() ? hub.children.getByName('row-art')?.x : undefined;
    // Plus 0: a row that is not slid stands at -0.
    return x === undefined ? null : x + 0;
  });

/** Waits until a frame or two have gone by, so that the game has heard the fingers. */
const frames = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

async function press(page, x, y) {
  const finger = await page.touchscreen.touchStart(x, y);
  await frames(page);
  return finger;
}

async function move(page, finger, x, y) {
  await finger.move(x, y);
  await frames(page);
}

async function lift(page, finger) {
  await finger.end();
  await frames(page);
}

/** A finger that has gone `by` pixels along the Art row and is still down. */
async function slideArt(page, by) {
  const finger = await press(page, 600, ROW_Y);
  for (const part of [0.4, 0.7, 1]) await move(page, finger, 600 + by * part, ROW_Y);
  return finger;
}

Given('{string}, age {int}, has six made-up games on the Art path of the {word}', async function (tag, age, name) {
  const device = await this.device(name);
  // Touch has to be there when the game starts.
  await device.page.setViewport({ width: 1024, height: 768, hasTouch: true });
  await device.open();
  await device.makePlayer(tag, age);
  await device.page.evaluate(() => {
    const catalog = globalThis.__catalog;
    const games = [1, 2, 3, 4, 5, 6].map((n) => ({
      ...{ id: `art-${n}`, scene: 'Make10', title: `Art game ${n}`, path: 'art', order: n * 10 },
      ...{ minAge: 4, maxAge: 7, unlockStars: 1, levels: [{ key: `art-${n}:1`, name: 'x' }] },
    }));
    // Only these six on the Art path, whatever real games it has.
    for (let i = catalog.length - 1; i >= 0; i--) if (catalog[i].path === 'art') catalog.splice(i, 1);
    // Between Numbers and Physics, as the hub draws it.
    catalog.splice(catalog.findIndex((g) => g.path === 'physics'), 0, ...games);
  });
  // As a parent's "Open now" on the last of them: these scenarios are about sliding, not about what is wrapped.
  await device.page.evaluate(async () => {
    const store = window.__wallE.store;
    const [player] = await store.get('profiles', []);
    const kept = await store.get(`games.${player.id}`, {});
    await store.set(`games.${player.id}`, { open: [...(kept.open ?? []), 'art-6'], wrapped: [] });
    window.__wallE.game.scene.getScene('Hub').scene.restart();
  });
  await eventually(async () => assert.equal(await artRow(device.page), 0));
});

When('a finger flicks the Art row towards the {word} games on the {word}', async function (way, name) {
  const { page } = await this.device(name);
  // A short way only: a flick, not a long drag.
  await lift(page, await slideArt(page, way === 'later' ? -60 : 60));
});

When('one finger slides the Art row, a second presses on it and below it, and the first lifts on the {word}', async function (name) {
  const { page } = await this.device(name);
  const first = await slideArt(page, -120);
  const onRow = await press(page, 800, ROW_Y);
  const below = await press(page, 300, 700);
  await move(page, onRow, 760, ROW_Y);
  await lift(page, first);
  await lift(page, onRow);
  await lift(page, below);
});

/** What a sync that changed something asks of the hub. */
const news = (page) => page.evaluate(() => window.__wallE.game.scene.getScene('Hub').redrawSoon());

When('the hub has news while a finger is sliding the Art row of the {word}', async function (name) {
  const { page } = await this.device(name);
  await page.evaluate(() => (window.rowBefore = window.__wallE.game.scene.getScene('Hub').children.getByName('row-art')));
  const drawnAnew = () => page.evaluate(() => window.__wallE.game.scene.getScene('Hub').children.getByName('row-art') !== window.rowBefore);
  const finger = await slideArt(page, -60);
  await news(page);
  await frames(page);
  await move(page, finger, 500, ROW_Y);
  assert.equal(await drawnAnew(), false, 'The hub should wait for the finger to lift');
  await lift(page, finger);
  await eventually(async () => assert.equal(await drawnAnew(), true, 'Then the hub should be drawn anew'));
});

Then('the Art row of the {word} stands {int} tile(s) along, and no game has started', async function (name, tiles) {
  const { page } = await this.device(name);
  await eventually(async () => assert.equal(await artRow(page), -tiles * TILE_STEP || 0));
});

When('a thumb rests and moves on the ground while a finger taps a game on the {word}', async function (name) {
  const { page } = await this.device(name);
  const thumb = await press(page, 300, 740);
  const finger = await press(page, 600, ROW_Y);
  await move(page, thumb, 340, 740);
  // A finger rarely stays quite still.
  await move(page, finger, 615, ROW_Y);
  await lift(page, finger);
  await lift(page, thumb);
});

When('a finger drags along the Art row while the player\'s card is open on the {word}', async function (name) {
  const device = await this.device(name);
  const { page } = device;
  await lift(page, await press(page, 100, 60));
  await device.shown('Hub', 'Switch player');
  await lift(page, await slideArt(page, 200));
  // A tap beside the card closes it, but not so soon that it could be the second of a double tap.
  await sleep(500);
  await lift(page, await press(page, 512, 750));
  await eventually(async () => assert.ok(!(await device.texts('Hub')).some((t) => t.text === 'Switch player')));
});

/** One finger stays on a button; a second presses it too and slips off; then the first lifts. */
async function holdWhileAnotherLeaves(page, x) {
  const first = await press(page, x, ROW_Y);
  const other = await press(page, x, ROW_Y);
  await move(page, other, x, 700);
  await lift(page, other);
  await lift(page, first);
}

When('a finger holds the Art row\'s back arrow while another comes onto it and leaves, on the {word}', async function (name) {
  await holdWhileAnotherLeaves((await this.device(name)).page, 122);
});

When('a finger holds a game while another comes onto it and leaves, on the {word}', async function (name) {
  await holdWhileAnotherLeaves((await this.device(name)).page, 600);
});

When('{string} comes back to the hub from the game on the {word}', async function (_tag, name) {
  const { page } = await this.device(name);
  await page.evaluate(() => window.__wallE.game.scene.getScene('Make10').scene.start('Hub'));
  await eventually(async () => assert.equal(await artRow(page), 0));
});

Then('the {word} starts the game it tapped', async function (name) {
  const { page } = await this.device(name);
  await page.waitForFunction(() => window.__wallE.game.scene.isActive('Make10'));
});

When('news brings {string} every star in the first four Art games on the {word}', async function (tag, name) {
  const device = await this.device(name);
  await device.keepLevelStars(tag, Object.fromEntries([1, 2, 3, 4].map((n) => [`art-${n}:1`, 3])));
  await news(device.page);
});

When('{string} comes to the hub of the {word} anew', async function (_tag, name) {
  const { page } = await this.device(name);
  await page.evaluate(() => window.__wallE.game.scene.getScene('Hub').scene.restart());
});

Then('the Art row of the {word} shows its fifth game, marked "Next for you"', async function (name) {
  const device = await this.device(name);
  await eventually(async () => {
    const texts = await device.texts('Hub');
    const title = texts.find((t) => t.text === 'Art game 5');
    assert.ok(title && title.x > 130 && title.x < 1008 - 140, `The fifth game should be in view, and is at ${title?.x}`);
    assert.ok(
      texts.some((t) => t.text === 'Next for you' && Math.abs(t.x - title.x - 71) < 20 && Math.abs(t.y - title.y) < 80),
      'It should be marked',
    );
    assert.ok([0, -286, -572, -814].includes(await artRow(device.page)), 'The row should stand at a stop');
  });
});
