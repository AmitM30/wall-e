// Steps for Push and Roll. Devices and players come from browser.mjs.

import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

const scene = (device, read) => device.page.evaluate(`(${read})(window.__wallE.game.scene.getScene('PushRoll'))`);

When('{string} starts level {int} of Push and Roll on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Push and Roll'));
  await device.tap(await device.shown('PushRoll', String(level)));
  await device.pushRound();
});

When('{string} pulls too little for the pad on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const { right, distance } = await device.pushRound();
  this.distance = distance;
  this.stopped = await device.pullCart(right[0] - 1);
});

When('{string} pulls too much for the pad on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const { right } = await device.pushRound();
  this.stopped = await device.pullCart(right.at(-1) + 1);
});

When('{string} pulls just right for the pad on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  this.stopped = await device.pullCart((await device.pushRound()).right[0]);
});

/** Waits for the cart to be back, and reads the ghost it left. */
async function ghost(device) {
  await device.pushRound();
  return scene(device, (s) => s.children.getByName('ghost')?.x);
}

Then('the cart stops short of the pad, and a ghost marks the spot on the {word}', async function (name) {
  assert.ok(this.stopped < this.distance - 0.5, `${this.stopped} should be short of ${this.distance}`);
  assert.ok(await ghost(await this.device(name)));
});

Then('the cart rolls past the pad, and a ghost marks the spot on the {word}', async function (name) {
  assert.ok(this.stopped > this.distance + 0.5, `${this.stopped} should be past ${this.distance}`);
  assert.ok(await ghost(await this.device(name)));
});

Then('the cart stands on the pad on the {word}', async function (name) {
  const device = await this.device(name);
  assert.ok(Math.abs(this.stopped - this.distance) <= 0.5);
  assert.equal(await scene(device, (s) => s.phase), 'landed');
});

When('{string} lands the other two pads at once on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  for (const pad of [1, 2]) {
    await eventually(async () => assert.equal((await device.pushRound()).pad, pad));
    await device.pullCart((await device.pushRound()).right[0]);
  }
});

Then('the {word} shows the new badges {string} and {string}', async function (name, first, second) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual((await device.badges('PushRoll')).map((b) => b.name), [first, second]));
});

When('{string} taps the tick of Push and Roll on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const tick = await device.shown('PushRoll', '\u2713');
  // It fades in, and does not take a tap before it can be seen.
  await device.page.waitForFunction(() =>
    window.__wallE.game.scene.getScene('PushRoll').children.list.some((o) => o.list?.[1]?.text === '\u2713' && o.alpha === 1),
  );
  await device.tap(tick);
});

Then("level {int} has {int} stars on the {word}'s Push and Roll path, and level {int} pulses", async function (level, stars, name, next) {
  const device = await this.device(name);
  await eventually(async () => {
    const pulsing = (await device.pathStops('PushRoll')).filter((s) => s.pulses);
    assert.deepEqual(pulsing.map((s) => s.level), [String(next)]);
  });
  const saved = await device.saved('kv');
  const kept = saved.find((row) => row.key.startsWith('stars.')).value;
  assert.equal(kept[`push-roll:${level}`], stars);
});

Then("the {word}'s hub shows {int} of {int} stars for Push and Roll", async function (name, stars, of) {
  await (await this.device(name)).shown('Hub', `${stars} / ${of}`);
});

Then('only the second and the third try so far moved the rating on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () => {
    const tries = (await device.saved('attempts')).sort((a, b) => a.ts - b.ts);
    // Missed, missed again, landed.
    assert.deepEqual(tries.map((a) => [a.correct, a.firstTry]), [[false, false], [false, true], [true, false]]);
  });
});

When('{string} goes home as soon as the last pad is landed on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  for (const pad of [0, 1, 2]) {
    await eventually(async () => assert.equal((await device.pushRound()).pad, pad));
    await device.pullCart((await device.pushRound()).right[0]);
  }
  // The stars of the third pad are still on the track, and the end has not begun.
  assert.equal(await scene(device, (s) => s.phase), 'landed');
  await device.tap({ x: 48, y: 48 });
  await device.hub();
});

Then('level {int} of Push and Roll has {int} stars saved on the {word}', async function (level, stars, name) {
  const device = await this.device(name);
  await eventually(async () => {
    const kept = (await device.saved('kv')).find((row) => row.key.startsWith('stars.'))?.value;
    assert.equal(kept?.[`push-roll:${level}`], stars);
  });
});

/** Two frames, in which the game takes in what the fingers did. */
const frames = (device) => device.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

/** Takes hold of the cart and drags it back along the rail, without letting go. */
async function hold(device, clicks) {
  const finger = await device.page.touchscreen.touchStart(250, 535);
  for (let i = 1; i <= 6; i++) await finger.move(250 - (clicks * 15.9 * i) / 6, 535);
  return finger;
}

const pull = (device) => scene(device, (s) => ({ phase: s.phase, clicks: s.clicks, tries: s.tries, last: s.lastClicks }));

When('a thumb on the {word} rests on the edge, shifts down and lifts', async function (name) {
  const device = await this.device(name);
  await device.pushRound();
  const thumb = await device.page.touchscreen.touchStart(12, 620);
  await thumb.move(12, 640);
  await thumb.end();
  await frames(device);
});

Then('nothing was launched on the {word}', async function (name) {
  const device = await this.device(name);
  assert.deepEqual(await pull(device), { phase: 'ready', clicks: 0, tries: 0, last: 0 });
});

When('{string} pulls the cart {int} clicks on the {word} while a thumb rests on the edge', async function (_tag, clicks, name) {
  const device = await this.device(name);
  const thumb = await device.page.touchscreen.touchStart(12, 620);
  const finger = await hold(device, clicks);
  await finger.end();
  await thumb.end();
  await frames(device);
});

Then('one try of {int} clicks was launched on the {word}', async function (clicks, name) {
  const { tries, last } = await pull(await this.device(name));
  assert.deepEqual({ tries, last }, { tries: 1, last: clicks });
});

When('{string} takes hold of the cart on the {word} while it is still rolling back', async function (_tag, name) {
  const device = await this.device(name);
  assert.equal(await scene(device, (s) => s.phase), 'stopped');
  this.finger = await device.page.touchscreen.touchStart(250, 535);
  await frames(device);
  assert.equal(await scene(device, (s) => s.phase), 'stopped');
});

Then('the cart follows that finger once it is ready on the {word}', async function (name) {
  const device = await this.device(name);
  await device.pushRound();
  await this.finger.move(250 - 4 * 15.9, 535);
  await eventually(async () => assert.equal((await pull(device)).clicks, 4));
  await this.finger.end();
  await eventually(async () => assert.equal((await pull(device)).tries, 2));
});

When('{string} pulls the cart on the {word} and the system takes the touch away', async function (_tag, name) {
  const device = await this.device(name);
  await device.pushRound();
  // By hand, because Puppeteer's finger cannot be cancelled.
  const cdp = await device.page.createCDPSession();
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 535 }] });
  await touch('touchStart', 250);
  await touch('touchMove', 250 - 6 * 15.9);
  await eventually(async () => assert.equal((await pull(device)).clicks, 6));
  await touch('touchCancel');
  await frames(device);
});
