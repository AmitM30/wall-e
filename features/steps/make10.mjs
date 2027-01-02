// Steps for playing Make 10 through to the level path. Devices and players come
// from browser.mjs.

import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

When('{string} finishes the level on the {word} with every launch right first time', async function (_tag, name) {
  this.launches = await (await this.device(name)).finishMake10Level();
});

When('{string} finishes the level on the {word} with {int} launches wrong at first', async function (_tag, name, misses) {
  this.launches = await (await this.device(name)).finishMake10Level(misses);
});

Then('the level took six launches', function () {
  assert.equal(this.launches, 6);
});

When('{string} taps the tick on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const tick = await device.shown('Make10', '\u2713');
  // It fades in, and does not take a tap before it can be seen.
  await device.page.waitForFunction(() =>
    window.__wallE.game.scene.getScene('Make10').children.list.some((o) => o.list?.[1]?.text === '\u2713' && o.alpha === 1),
  );
  await device.tap(tick);
});

When('{string} opens Make 10 on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Make 10'));
});

Then("level {int} pulses on the {word}'s level path", async function (level, name) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual(await device.pulsingStops(), [String(level)]));
});

When('{string} starts level {int} from the path on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Make10', String(level)));
  await device.make10Round();
});

When('{string} drags the right stack once on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  assert.equal((await device.make10Round()).launches, 0, 'A level starts from nothing');
  this.attempts = (await device.saved('attempts')).length;
  await device.dragStack();
});

Then('the {word} has counted one launch, and one more attempt', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal((await device.make10Round()).launches, 1));
  assert.equal((await device.saved('attempts')).length, this.attempts + 1);
});
