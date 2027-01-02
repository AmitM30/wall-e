// Steps for what a child can read in Lunar Lander. Devices, players and
// landings come from browser.mjs.

import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

const BUTTONS = ['Retry', 'Next mission', 'Missions', 'Look closer'];
/** What a mission teaches later than the first three. */
const LATER = /newton|\bN\b|m\/s|gravity|force|thrust|weight|mass|%/i;

/** What can be read in the Lander now. */
const reading = async (device) => (await device.texts('Lander')).map((t) => t.text).filter(Boolean);

Then('the end card on the {word} says {string} and {string}', async function (name, title, speed) {
  const device = await this.device(name);
  await device.shown('Lander', title);
  await device.shown('Lander', speed);
  this.endCard = await reading(device);
  this.badgeNames = (await device.badges('Lander')).map((b) => b.name);
});

Then('apart from its badges and buttons it has at most 20 words, and no number', function () {
  this.lines = this.endCard.filter((t) => !BUTTONS.includes(t) && !this.badgeNames.includes(t));
  const words = this.lines.join(' ');
  assert.ok(words.split(/\s+/).length <= 20, words);
  assert.doesNotMatch(words, /\d/);
});

Then('nothing of the flight can be read behind it', function () {
  assert.equal(this.lines.length, 3, `Only a title and two lines should be left: ${this.lines.join(' | ')}`);
});

When('{string} taps {string} on the {word}', async function (_tag, button, name) {
  const device = await this.device(name);
  const place = await device.shown('Lander', button);
  this.endCard ??= await reading(device);
  await device.tap(place);
});

Then('the {word} shows how fast they fell and the fuel they used, without a sum or a unit', async function (name) {
  const device = await this.device(name);
  await device.shown('Lander', 'Your speed');
  const texts = await reading(device);
  assert.ok(texts.some((t) => /^You used .*\d\/\d of the fuel\.$/.test(t)), texts.join(' | '));
  assert.doesNotMatch(texts.join(' | '), LATER);
});

Then('the end card on the {word} is as it was', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual(await reading(device), this.endCard));
});

Then('the voice on the {word} has named the new badges once', async function (name) {
  const spoken = (await (await this.device(name)).spoken()).join(' ');
  assert.equal(spoken.split('New badge!').length - 1, 1, spoken);
});

/** Puts stars straight into the device's storage, by level key: nobody flies a whole ladder here. */
async function giveStars(device, tag, stars) {
  await device.page.evaluate(
    async (who, map) => {
      const { store } = window.__wallE;
      const { id } = (await store.get('profiles', [])).find((p) => p.tag === who);
      await store.set(`stars.${id}`, map);
    },
    tag,
    stars,
  );
  assert.equal((await device.reopenHub()).stars, Object.values(stars).reduce((a, b) => a + b, 0));
}

/** The keys of the missions by their place on the path. */
const KEYS = [1, 2, 3, 6, 7, 8, 9, 4, 5].map((n) => `lander:${n}`);

Given('{string} has a star on missions 1 to {int} on the {word}', async function (tag, last, name) {
  await giveStars(await this.device(name), tag, Object.fromEntries(KEYS.slice(0, last).map((key) => [key, 1])));
});

Given('{string} has the stars of the first five missions as they were on the {word}', async function (tag, name) {
  // As saved before new missions came in between: by key, up to "Heavy cargo".
  const stars = { 'lander:1': 3, 'lander:2': 2, 'lander:3': 1, 'lander:4': 2, 'lander:5': 1 };
  await giveStars(await this.device(name), tag, stars);
});

When('{string} opens Lunar Lander on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Lunar Lander'));
  await device.shown('Lander', '1');
});

/** The stops of the mission path: whether each can be tapped, and its name and stars. */
const stops = (device) =>
  device.page.evaluate(() => {
    const path = window.__wallE.game.scene.getScene('Lander').overlay.find((o) => o.name === 'path');
    return path.list.filter((o) => o.name.startsWith('stop-')).map((o) => ({ n: Number(o.list[1].text), open: Boolean(o.input?.enabled) }));
  });

Then('the missions 1, 2, 3, 4, 8 and 9 on the {word} are open, and 5 to 7 are not', async function (name) {
  const open = (await stops(await this.device(name))).filter((s) => s.open).map((s) => s.n);
  assert.deepEqual(open, [1, 2, 3, 4, 8, 9]);
});

Then('the missions {string} and {string} on the {word} keep their stars', async function (first, second, name) {
  const device = await this.device(name);
  await device.shown('Lander', first === 'Measure Mars' ? 'Measure Mars' : first);
  await device.shown('Lander', second);
  assert.equal(await device.starsOf('Orbit'), 9);
});

const lander = (device, read) => device.page.evaluate(`(${read})(window.__wallE.game.scene.getScene('Lander'))`);

Then('the lander on the {word} waits for the lever', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal(await lander(device, (s) => s.phase), 'flying'));
  await new Promise((done) => setTimeout(done, 500));
  assert.equal(await lander(device, (s) => s.s.t), 0);
});

When('{string} drags the lever on the {word} to where the push matches the pull', async function (_tag, name) {
  const device = await this.device(name);
  const match = await lander(device, (s) => (s.mission.mass * s.mission.g) / s.mission.thrust);
  await device.page.mouse.move(104, 610);
  await device.page.mouse.down();
  await device.page.mouse.move(104, 610 - match * 360, { steps: 6 });
  await device.page.mouse.up();
});

Then('the two arrows on the {word} are the same length, and lit', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal(await lander(device, (s) => s.matched), true));
});

Then('the flight on the {word} ends in a landing', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal(await lander(device, (s) => s.phase), 'debrief'), 40_000);
  const texts = await reading(device);
  assert.ok(texts.some((t) => /^(Soft|Safe) landing$/.test(t)), texts.join(' | '));
});

When('{string} flies mission {int} on the {word}', async function (_tag, mission, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Lunar Lander'));
  await device.tap(await device.shown('Lander', String(mission)));
  await device.tap(await device.shown('Lander', 'Launch'));
  await device.shown('Lander', `Mission ${mission}`);
});

Then('the flight on the {word} shows no speed in numbers and no forces', async function (name) {
  const texts = (await reading(await this.device(name))).join(' | ');
  assert.match(texts, /Speed/);
  assert.doesNotMatch(texts, LATER);
});

Then('the flight on the {word} shows the speed in m\\/s and the forces in newtons', async function (name) {
  const texts = (await reading(await this.device(name))).join(' | ');
  assert.match(texts, /\d m\/s/);
  assert.match(texts, /pull 3710 N/);
});

const tankStar = (device) => device.page.evaluate(() => window.__wallE.game.scene.getScene('Lander').targets.tank);

Then('the fuel tank on the {word} has no star', async function (name) {
  assert.equal(await tankStar(await this.device(name)), 'none');
});

Then('the fuel tank on the {word} has a lit star', async function (name) {
  assert.equal(await tankStar(await this.device(name)), 'lit');
});

When('{string} holds the engine on the {word} until most of the fuel is gone', async function (_tag, name) {
  const { page } = await this.device(name);
  await page.mouse.move(512, 300);
  await page.mouse.down();
  await page.waitForFunction(() => {
    const { s, mission } = window.__wallE.game.scene.getScene('Lander');
    return s.fuel < mission.tank * 0.5;
  }, { timeout: 30_000 });
  await page.mouse.up();
});

Then('the fuel tank on the {word} has a star that has gone out', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal(await tankStar(device), 'out'));
});
