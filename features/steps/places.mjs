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
  // A request cut off by the reload would never count as over, and the network never as quiet.
  await device.page.waitForNetworkIdle({ idleTime: 300 });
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

/** The hub's arrow of this name: whether it carries a gift, and whether it pulses. */
const arrow = (device, name) =>
  device.page.evaluate((wanted) => {
    const scene = window.__wallE.game.scene.getScene('Hub');
    const all = (objects) => objects.flatMap((o) => [o, ...all(o.list ?? [])]);
    const found = all(scene.children.list).find((o) => o.name === wanted);
    return found && { gift: Boolean(found.getByName('arrow-gift')), pulses: scene.tweens.getTweensOf(found).length > 0 };
  }, name);

Then('the arrow forward on the {word} pulses', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal((await arrow(device, 'place-next'))?.pulses, true));
});

Then('the arrow back on the {word} carries a gift', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal((await arrow(device, 'place-back'))?.gift, true));
});

When('a parent looks in on the {word} while the sync service is slow to answer', async function (name) {
  // The family puts one device down before picking up the next: let what was just played arrive.
  for (const device of this.devices.values()) await device.page.waitForNetworkIdle({ idleTime: 300 });
  const device = await this.device(name);
  this.letNewsArrive = await device.holdBackSync();
  // Closing the parent page draws the hub anew, and that hub asks for news. No reload: the page stays.
  await device.openParentPage();
  await device.closeParentPage();
  await device.hub();
});

When("the family's new stars reach the hub on the {word}", async function (name) {
  const device = await this.device(name);
  const before = (await texts(device)).find((t) => t.startsWith('Family stars'));
  await this.letNewsArrive();
  // The hub was redrawn once it counts more.
  await eventually(async () => {
    const now = (await texts(device)).find((t) => t.startsWith('Family stars'));
    assert.ok(now && now !== before, `The hub should count the new stars, but says: ${now}`);
  });
});
