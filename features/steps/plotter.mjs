// Steps for Pixel Plotter, with real touches. Devices and players come from browser.mjs.

import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

const scene = (device, read) => device.page.evaluate(`(${read})(window.__wallE.game.scene.getScene('Plotter'))`);
/** Two frames, in which the game takes in what the fingers did. */
const frames = (device) => device.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

/** Waits until something is asked, and returns it. */
const asked = (device) =>
  eventually(async () => {
    const ask = await scene(device, (s) => s.ask());
    assert.ok(ask, 'Something should be asked');
    return ask;
  }, 30_000);

const spot = (device, cell) => device.page.evaluate(`window.__wallE.game.scene.getScene('Plotter').spot(${JSON.stringify(cell)})`);

/** A finger down on one square, slid to another and lifted. */
async function drag(device, from, to = from) {
  await frames(device);
  const a = await spot(device, from);
  const b = await spot(device, to);
  const finger = await device.page.touchscreen.touchStart(a.x, a.y);
  for (let i = 1; i <= 4; i++) await finger.move(a.x + ((b.x - a.x) * i) / 4, a.y + ((b.y - a.y) * i) / 4);
  await finger.end();
  await frames(device);
}

const counts = (device) => scene(device, (s) => ({ blocks: s.filled.length, misses: s.misses }));
const pick = async (device, colour) => {
  const at = await device.page.evaluate(
    `(({ x, y }) => ({ x, y }))(window.__wallE.game.scene.getScene('Plotter').tray.find((t) => t.name === 'colour-${colour}'))`,
  );
  await device.tap(at);
  await frames(device);
};

/** Answers what is asked, right. */
async function solve(device, ask) {
  await drag(device, ask.from, ask.to);
}

When('{string} starts level {int} of Pixel Plotter on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Pixel Plotter'));
  await device.tap(await device.shown('Plotter', String(level)));
  await asked(device);
});

When('{string} taps the point the wrong way round on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const ask = await asked(device);
  assert.notEqual(ask.from.x, ask.from.y);
  this.asked = ask.from;
  await drag(device, { x: ask.from.y, y: ask.from.x });
});

Then('the block shows its own point beside the one asked for on the {word}', async function (name) {
  const device = await this.device(name);
  const { x, y } = this.asked;
  await device.shown('Plotter', `(${y},\u00a0${x})`);
  await device.shown('Plotter', `(${x},\u00a0${y})`);
});

const lit = (device) => scene(device, (s) => s.help.commandBuffer.length);

Then('no column or row is lit on the {word}', async function (name) {
  assert.equal(await lit(await this.device(name)), 0);
});

Then('the column lights, and then the row, on the {word}', async function (name) {
  const device = await this.device(name);
  const column = await lit(device);
  assert.ok(column > 0, 'The column should light at once');
  await eventually(async () => assert.equal(await lit(device), 2 * column, 'and then the row'));
});

/** Every block that is left, and how the level ends. */
async function plotAll(device, stopAtLast = false) {
  for (;;) {
    const ask = await asked(device);
    await solve(device, ask);
    if (ask.picture === 2 && ask.index === ask.of - 1) break;
  }
  if (!stopAtLast) {
    await device.page.waitForFunction(
      () => window.__wallE.game.scene.getScene('Plotter').children.list.some((o) => o.list?.[1]?.text === '\u2713' && o.alpha === 1),
      { timeout: 30_000 },
    );
  }
}

When('{string} plots the rest of the level on the {word}', async function (_tag, name) {
  await plotAll(await this.device(name));
});

When('{string} plots the level and goes home at the last block on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await plotAll(device, true);
  assert.equal(await scene(device, (s) => s.phase), 'reveal');
  await device.goHome();
});

Then('level {int} of Pixel Plotter has {int} stars saved on the {word}', async function (level, stars, name) {
  const device = await this.device(name);
  await eventually(async () => {
    const kept = (await device.saved('kv')).find((row) => row.key.startsWith('stars.'))?.value;
    assert.equal(kept?.[`pixel-plotter:${level}`], stars);
  });
});

Then('the end screen of Pixel Plotter on the {word} shows the badge {string}', async function (name, badge) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual((await device.badges('Plotter')).map((b) => b.name), [badge]));
});

When('a thumb rests on the grid of the {word} while {string} taps the point', async function (name, _tag) {
  const device = await this.device(name);
  const ask = await asked(device);
  const corner = await spot(device, { x: 0, y: 0 });
  const thumb = await device.page.touchscreen.touchStart(corner.x, corner.y);
  await drag(device, ask.from);
  await thumb.end();
  await frames(device);
});

When('{string} slides off the grid and lets go on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const ask = await asked(device);
  const a = await spot(device, ask.from);
  const finger = await device.page.touchscreen.touchStart(a.x, a.y);
  await finger.move(900, 600);
  await finger.end();
  await frames(device);
});

When('the system takes a touch on the grid of the {word} away', async function (name) {
  const device = await this.device(name);
  const a = await spot(device, (await asked(device)).from);
  // By hand, because Puppeteer's finger cannot be cancelled.
  const cdp = await device.page.createCDPSession();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] });
  await frames(device);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await frames(device);
});

Then('one block is down and nothing counts as a miss on the {word}', async function (name) {
  assert.deepEqual(await counts(await this.device(name)), { blocks: 1, misses: 0 });
});

Then('no block is down and nothing counts as a miss on the {word}', async function (name) {
  assert.deepEqual(await counts(await this.device(name)), { blocks: 0, misses: 0 });
});

When('{string} taps one end of the run on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await drag(device, (await asked(device)).from);
});

When('{string} drags one square short of the end on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const { from, to } = await asked(device);
  this.short = { x: to.x - Math.sign(to.x - from.x), y: to.y - Math.sign(to.y - from.y) };
  await drag(device, from, this.short);
});

Then('the wrong end shows its own point on the {word}', async function (name) {
  const device = await this.device(name);
  await device.shown('Plotter', `(${this.short.x},\u00a0${this.short.y})`);
  assert.deepEqual(await counts(device), { blocks: 0, misses: 1 });
});

When('{string} drags the whole run on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const ask = await asked(device);
  this.length = ask.blocks.length;
  await solve(device, ask);
});

Then('the run is filled on the {word}', async function (name) {
  assert.deepEqual(await counts(await this.device(name)), { blocks: this.length, misses: 1 });
});

When('{string} taps a square of the block before picking a colour on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await drag(device, (await asked(device)).from);
  await device.shown('Plotter', 'First pick the colour of the small block.');
});

When('{string} picks the colour and taps one of the four squares on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const ask = await asked(device);
  await pick(device, ask.colour);
  await drag(device, ask.from);
});

When('{string} drags across the four squares on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const ask = await asked(device);
  await solve(device, ask);
});

Then('the next small block is asked on the {word}', async function (name) {
  const device = await this.device(name);
  assert.equal((await asked(device)).index, 1);
  assert.deepEqual(await counts(device), { blocks: 4, misses: 0 });
});
