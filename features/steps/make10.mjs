// Steps for playing Make 10 through to the level path. Devices and players come
// from browser.mjs.

import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

When('{string} finishes the level on the {word} with every launch right first time', async function (_tag, name) {
  this.rockets = await (await this.device(name)).finishMake10Level();
});

When('{string} finishes the level on the {word} with {int} launches wrong at first', async function (_tag, name, misses) {
  this.rockets = await (await this.device(name)).finishMake10Level(misses);
});

// As a child who played the levels before it: a star on "All mixed" opens it.
Given('{string} has got as far as Take away on the {word}', async function (tag, name) {
  const device = await this.device(name);
  await device.page.evaluate(async (t) => {
    const { store } = window.__wallE;
    const { id } = (await store.get('profiles', [])).find((p) => p.tag === t);
    await store.set(`stars.${id}`, { 'make10:5': 2 });
  }, tag);
});

When('{string} starts Take away on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Make 10'));
  await device.tap(await device.shown('Make10', '8'));
  await device.make10Round();
});

Then('one rocket of each size from {int} to {int} came to the {word}, every one full', async function (from, to, name) {
  const sizes = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  assert.deepEqual(this.rockets.map((r) => r.target).sort((a, b) => a - b), sizes);
  assert.deepEqual(this.rockets.map((r) => r.full), this.rockets.map((r) => r.target));
});

Then('the {word} said how many may stay for each of them', async function (name) {
  const said = (await (await this.device(name)).spoken()).join(' ');
  const asked = [...said.matchAll(/Keep (\d)\./g)].map((m) => Number(m[1]));
  assert.deepEqual(asked, this.rockets.map((r) => r.target - r.need));
});

Then('the level took six launches', function () {
  assert.equal(this.rockets.length, 6);
});

Then('three of the rockets made {int} and three made {int}, never three of one size in a row', function (small, big) {
  const made = this.rockets.map((r) => r.target);
  assert.deepEqual([...made].sort(), [small, small, small, big, big, big]);
  assert.ok(!made.some((t, i) => i > 1 && t === made[i - 1] && t === made[i - 2]), `The rockets made ${made.join(', ')}`);
});

Then('each tank had as many places as its rocket made', function () {
  assert.deepEqual(this.rockets.map((r) => r.places), this.rockets.map((r) => r.target));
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
  await eventually(async () => {
    const pulsing = (await device.pathStops()).filter((s) => s.pulses);
    assert.deepEqual(pulsing.map((s) => s.level), [String(level)]);
  });
});

Then("levels {int}, {int} and {int} are open on the {word}'s level path, and no others", async function (a, b, c, name) {
  const device = await this.device(name);
  await eventually(async () => {
    const open = (await device.pathStops()).filter((s) => s.open);
    assert.deepEqual(open.map((s) => s.level), [a, b, c].map(String));
  });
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
