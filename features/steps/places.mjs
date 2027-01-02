// Steps for the places the family builds. Devices, players and treats come
// from browser.mjs.

import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

/** The round arrows at the edges of the strip, and the gift over the first building. */
const BACK = { x: 40, y: 606 };
const FORWARD = { x: 984, y: 606 };
const FIRST_GIFT = { x: 171, y: 496 };

const texts = async (device) => (await device.texts('Hub')).map((t) => t.text);

Given('{string} has earned {int} stars on the {word}', async function (tag, stars, name) {
  const device = await this.device(name);
  await device.keepStars(tag, stars);
  await device.reopenHub();
});

Then('the {word}\'s hub shows {string}, with the next building at {int}', async function (name, place, next) {
  const device = await this.device(name);
  await device.shown('Hub', place);
  await eventually(async () => assert.ok((await texts(device)).some((t) => t.endsWith(`next building at ${next}`))));
});

Then('the {word}\'s hub shows {string}, complete', async function (name, place) {
  const device = await this.device(name);
  await device.shown('Hub', place);
  // No cost under any building, and none still to come.
  await eventually(async () => assert.ok(!(await texts(device)).some((t) => t.includes('next building') || t === '8')));
});

Then('the {word}\'s hub does not name {string}', async function (name, place) {
  assert.ok(!(await texts(await this.device(name))).includes(place));
});

When('{string} taps the arrow back on the {word}', async function (_tag, name) {
  await (await this.device(name)).tap(BACK);
});

When('{string} taps the arrow forward on the {word}', async function (_tag, name) {
  await (await this.device(name)).tap(FORWARD);
});

When('{string} opens the gift on the Rocket pad on the {word}', async function (_tag, name) {
  await (await this.device(name)).tap(FIRST_GIFT);
});

Then('the treat card on the {word} says {string}', async function (name, treat) {
  const device = await this.device(name);
  await device.shown('Hub', 'Family treat: Rocket pad');
  await device.shown('Hub', treat);
});

When('{string} shuts the treat card on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.tap({ x: 512, y: 522 });
  await eventually(async () => assert.ok(!(await texts(device)).includes('Show this to a grown-up')));
});
