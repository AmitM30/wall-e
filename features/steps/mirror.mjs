// Steps for Mirror Blocks. Devices and players come from browser.mjs, the touch screen from make10.mjs.

import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

const scene = (device, read) => device.page.evaluate(`(${read})(window.__wallE.game.scene.getScene('Mirror'))`);
/** The packs are in this order on the screen. */
const CARDS = { 'the animals': 512, 'the space pictures': 827 };

/** Waits until the child may move. */
const ready = (device) => eventually(async () => assert.equal(await scene(device, (s) => s.phase), 'build'));

/** Two frames, in which the game takes in what the fingers did. */
const frames = (device) => device.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

const toDo = (device) => scene(device, (s) => s.toDo());
const own = (device) => scene(device, (s) => s.built.size);
const turnIndex = (device) => scene(device, (s) => s.turnIndex);
const fold = (device) => device.tap({ x: 928, y: 418 });

/** One tap on a place, with its colour picked first. */
async function place(device, { x, y, letter }) {
  const tray = await device.page.evaluate((wanted) => {
    const s = window.__wallE.game.scene.getScene('Mirror');
    const button = s.tray.find((c) => c.getData('letter') === wanted);
    return button && s.colour !== wanted ? { x: button.x, y: button.y } : null;
  }, letter);
  if (tray) await device.tap(tray);
  await device.tap({ x, y });
}

/** Builds all that is missing, or all but so many. */
async function build(device, leave = 0) {
  await ready(device);
  const list = await toDo(device);
  for (const spot of list.slice(0, list.length - leave)) await place(device, spot);
  assert.equal((await toDo(device)).length, leave);
}

When('{string} starts level {int} of Mirror Blocks with {} on the {word}', async function (_tag, level, pack, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Mirror Blocks'));
  await device.tap(await device.shown('Mirror', String(level)));
  await eventually(async () => assert.equal(await scene(device, (s) => s.phase), 'pack'));
  await device.tap({ x: CARDS[pack], y: 400 });
  await ready(device);
});

Given('{string} has the levels before level {int} of Mirror Blocks on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.page.evaluate(async (before) => {
    const { store } = window.__wallE;
    const [player] = await store.get('profiles', []);
    const stars = Object.fromEntries(Array.from({ length: before }, (_, i) => [`mirror-blocks:${i + 1}`, 2]));
    await store.set(`stars.${player.id}`, stars);
  }, level - 1);
});

Then('the {word} shows the shape of the missing side', async function (name) {
  const device = await this.device(name);
  const [hints, missing] = await scene(device, (s) => [s.hints.list.length, s.toDo().length]);
  assert.equal(hints, missing);
});

When('{string} taps the fold button on the {word} with nothing built', async function (_tag, name) {
  const device = await this.device(name);
  await fold(device);
  await frames(device);
  assert.equal(await scene(device, (s) => s.phase), 'build');
});

Then('no try is recorded on the {word}', async function (name) {
  assert.deepEqual(await (await this.device(name)).saved('attempts'), []);
});

When('{string} builds all but one twin on the {word}, and folds', async function (_tag, name) {
  const device = await this.device(name);
  await build(device, 1);
  await fold(device);
  await ready(device);
});

When('{string} folds again on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await fold(device);
  await ready(device);
});

Then('nothing glows on the {word}', async function (name) {
  assert.equal(await scene(await this.device(name), (s) => s.helpLayer.list.length), 0);
});

Then('the missing twin glows on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () => {
    const [glows, missing] = await scene(device, (s) => [s.helpLayer.list.map((g) => g.getData('place')), s.toDo().map((t) => t.i)]);
    assert.deepEqual(glows, missing);
  });
});

When('{string} builds what is missing on the {word}, and folds', async function (_tag, name) {
  const device = await this.device(name);
  await build(device);
  await fold(device);
});

Then('the picture on the {word} is whole', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal(await scene(device, (s) => s.phase), 'whole'));
});

/** Builds whole pictures, one after another, at the first try. */
async function pictures(device, count) {
  for (let n = 0; n < count; n++) {
    const index = await turnIndex(device);
    await build(device);
    await fold(device);
    await eventually(async () => assert.ok((await turnIndex(device)) > index));
  }
}

When('{string} builds the other {int} pictures of the level on the {word}', async function (_tag, count, name) {
  const device = await this.device(name);
  // The picture that was just made whole is still coming alive.
  await eventually(async () => assert.equal(await turnIndex(device), 1));
  await pictures(device, count);
});

When('{string} builds {int} pictures of the level on the {word}', async function (_tag, count, name) {
  await pictures(await this.device(name), count);
});

Then('the {word} shows the one new badge {string}', async function (name, badge) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual((await device.badges('Mirror')).map((b) => b.name), [badge]));
});

Then('level {int} of Mirror Blocks has {int} stars saved on the {word}', async function (level, stars, name) {
  const device = await this.device(name);
  await eventually(async () => {
    const kept = (await device.saved('kv')).find((row) => row.key.startsWith('stars.'))?.value;
    assert.equal(kept?.[`mirror-blocks:${level}`], stars);
  });
});

const goHome = async (device) => {
  await device.tap({ x: 48, y: 48 });
  await device.hub();
};

When('{string} builds the last picture on the {word} and goes home while it comes alive', async function (_tag, name) {
  const device = await this.device(name);
  await build(device);
  await fold(device);
  await eventually(async () => assert.equal(await scene(device, (s) => s.phase), 'whole'));
  await goHome(device);
});

When('{string} folds on the {word} and goes home at once', async function (_tag, name) {
  const device = await this.device(name);
  await build(device, 1);
  await fold(device);
  await frames(device);
  assert.equal(await scene(device, (s) => s.phase), 'folding');
  await goHome(device);
});

Then('the {word} has a new picture with nothing built', async function (name) {
  const device = await this.device(name);
  assert.deepEqual(await scene(device, (s) => [s.phase, s.built.size, s.turnIndex, s.helpLayer.list.length]), ['build', 0, 0, 0]);
});

When('{string} taps two places on the {word} with two fingers at once', async function (_tag, name) {
  const device = await this.device(name);
  const [a, b] = await toDo(device);
  const first = await device.page.touchscreen.touchStart(a.x, a.y);
  const second = await device.page.touchscreen.touchStart(b.x, b.y);
  await first.end();
  await second.end();
  await frames(device);
});

Then("the {word} has {int} blocks of the child's", async function (name, count) {
  const device = await this.device(name);
  assert.equal(await own(device), count);
});

When('{string} slides a finger off a place on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const [spot] = await toDo(device);
  const finger = await device.page.touchscreen.touchStart(spot.x, spot.y);
  await finger.move(spot.x, spot.y - 200);
  await finger.end();
  await frames(device);
});

When('{string} touches a place on the {word} and the system takes the touch away', async function (_tag, name) {
  const device = await this.device(name);
  const [{ x, y }] = await toDo(device);
  // By hand, because Puppeteer's finger cannot be cancelled.
  const cdp = await device.page.createCDPSession();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await frames(device);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await frames(device);
});

When('{string} taps a place on the {word} while a thumb rests on the edge', async function (_tag, name) {
  const device = await this.device(name);
  const [spot] = await toDo(device);
  const thumb = await device.page.touchscreen.touchStart(10, 560);
  const finger = await device.page.touchscreen.touchStart(spot.x, spot.y);
  await finger.end();
  await thumb.end();
  await frames(device);
});

When('{string} places a block of the wrong colour on the {word}, and folds', async function (_tag, name) {
  const device = await this.device(name);
  const [spot] = await toDo(device);
  const other = await scene(device, (s) => s.tray.map((c) => c.getData('letter')));
  await place(device, { ...spot, letter: other.find((letter) => letter !== spot.letter) });
  await fold(device);
  await ready(device);
});
