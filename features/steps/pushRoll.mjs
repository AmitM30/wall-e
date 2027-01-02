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
