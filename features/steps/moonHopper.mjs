// Steps for Moon Hopper. Devices and players come from browser.mjs.

import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

const read = (device, fn) => device.page.evaluate(`(${fn})(window.__wallE.game.scene.getScene('MoonHopper'))`);

/** Waits until a tile may be chosen, and returns what is on screen. */
const turn = (device) =>
  eventually(async () => {
    const now = await read(device, (s) => s.phase === 'ready' && { ...s.question, at: s.at, turn: s.asked.length });
    assert.ok(now, 'A tile should be there to choose');
    return now;
  }, 30_000);

async function tapTile(device, n) {
  const x = await device.page.evaluate((i) => window.__wallE.game.scene.getScene('MoonHopper').children.getByName(`tile-${i}`).x, n);
  await device.tap({ x, y: 590 });
}

const marks = (device) =>
  read(device, (s) => s.children.list.filter((o) => o.name.startsWith('mark-') && o.getData('done')).length);

const glowing = (device) =>
  read(device, (s) =>
    s.children.list.filter((o) => o.name.startsWith('tile-') && o.getByName('glow')).map((o) => Number(o.name.slice(5))),
  );

Given('{string} has got as far as level {int} of Moon Hopper on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.page.evaluate(async (upTo) => {
    const st = window.__wallE.store;
    const [player] = await st.get('profiles', []);
    await st.set(`stars.${player.id}`, Object.fromEntries(Array.from({ length: upTo - 1 }, (_, i) => [`moon-hopper:${i + 1}`, 2])));
  }, level);
});

When('{string} starts level {int} of Moon Hopper on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Moon Hopper'));
  await device.tap(await device.shown('MoonHopper', String(level)));
  await turn(device);
});

Then('the {word} says which number to hop to', async function (name) {
  const device = await this.device(name);
  await device.hears(`Hop to ${(await turn(device)).answer}.`);
});

When('{string} hops to the right tile on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  this.question = await turn(device);
  await tapTile(device, this.question.answer);
});

Then('the astronaut on the {word} stands there, and {int} mark is filled', async function (name, count) {
  const device = await this.device(name);
  await eventually(async () => assert.equal(await marks(device), count), 30_000);
  assert.equal(await read(device, (s) => s.at), this.question.answer);
});

When('{string} hops to a wrong tile on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  // The turn after the last one won, and the same turn again after a miss.
  this.question = await eventually(async () => {
    const now = await turn(device);
    assert.equal(now.turn, (await marks(device)) + 1);
    return now;
  }, 30_000);
  const { answer, at } = this.question;
  const wrong = [answer + 2, answer - 2, answer + 1, answer - 1].find((n) => n >= 0 && n <= 10 && n !== at);
  await tapTile(device, wrong);
});

Then('the astronaut on the {word} hops back, and no tile glows', async function (name) {
  const device = await this.device(name);
  const now = await turn(device);
  assert.equal(now.at, this.question.at);
  assert.deepEqual(await glowing(device), []);
});

Then('the {word} counts the way, and the right tile comes to glow', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.match((await device.spoken()).join(' '), /Count with me\. \d+\./), 30_000);
  await eventually(async () => assert.deepEqual(await glowing(device), [this.question.answer]), 30_000);
});

When('{string} wins the rest of the level on the {word}', { timeout: 120_000 }, async function (_tag, name) {
  const device = await this.device(name);
  for (let won = await marks(device); won < 6; won++) {
    await eventually(async () => assert.equal((await turn(device)).turn, won + 1), 30_000);
    await tapTile(device, (await turn(device)).answer);
    await eventually(async () => assert.equal(await marks(device), won + 1), 30_000);
  }
});

Then('the {word} shows the new badge {string}', async function (name, badge) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual((await device.badges('MoonHopper')).map((b) => b.name), [badge]), 30_000);
});

Then("level {int} has {int} stars on the {word}'s Moon Hopper, and level {int} is open", async function (level, stars, name, next) {
  const device = await this.device(name);
  const kept = (await device.saved('kv')).find((row) => row.key.startsWith('stars.')).value;
  assert.equal(kept[`moon-hopper:${level}`], stars);
  await device.goHome();
  await device.tap(await device.shown('Hub', 'Moon Hopper'));
  await eventually(async () => {
    const stop = (await device.pathStops('MoonHopper')).find((s) => s.level === String(next));
    assert.ok(stop?.open && stop.pulses);
  });
});

Then('the {word} counts the hops and says the sum', async function (name) {
  const device = await this.device(name);
  const { from, hops, answer } = this.question;
  await device.hears(`${from} and ${hops} make ${answer}.`);
  const spoken = await device.spoken();
  for (let n = 1; n <= hops; n++) assert.ok(spoken.includes(`${n}.`), `${n} should be counted`);
});

When('{string} taps the tile the astronaut is on twice on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  this.question = await turn(device);
  await tapTile(device, this.question.at);
  await tapTile(device, this.question.at);
});

Then('no miss has been counted on the {word}', async function (name) {
  const device = await this.device(name);
  assert.equal(await read(device, (s) => s.tries), 0);
  assert.deepEqual(await device.saved('attempts'), []);
});

Then('the right tile after the help is no first try on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual((await device.saved('attempts')).map((a) => [a.correct, a.firstTry]), [[true, false]]));
  // Nothing has moved the rating: no skill has been written down.
  assert.deepEqual(await device.saved('skills'), []);
});
