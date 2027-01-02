// Steps for the sash of badges on the player's card. Devices, players and
// landings come from browser.mjs.

import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

// ---- The card

When('{string} opens their card on the {word}', async function (tag, name) {
  const device = await this.device(name);
  assert.equal((await device.hub()).tag, tag);
  await device.openPlayerCard();
});

When('{string} closes their card on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.closePlayerCard();
});

When('{string} switches to {string} from their card on the {word}', async function (tag, other, name) {
  const device = await this.device(name);
  assert.equal((await device.hub()).tag, tag);
  await device.switchPlayer();
  await device.tapCard(other);
  assert.equal((await device.hub()).tag, other);
});

When('{string} taps the badge {string} on the {word}', async function (_tag, badge, name) {
  const device = await this.device(name);
  await device.tap((await device.badges('Hub')).find((b) => b.name === badge));
});

Then('the voice on the {word} says {string}', async function (name, line) {
  await (await this.device(name)).hears(line);
  this.line = line;
});

Then('the card on the {word} shows the same words', async function (name) {
  const device = await this.device(name);
  // Near the bottom of the card: a badge's name is also written on the sash.
  await eventually(async () => {
    const low = (await device.texts('Hub')).filter((t) => t.y > 620 && t.y < 734).map((t) => t.text);
    assert.ok(low.includes(this.line), `The card should show "${this.line}", but shows: ${low.join(' | ')}`);
  });
});

Then('the card is still open on the {word}', async function (name) {
  const device = await this.device(name);
  assert.equal((await device.badges('Hub')).length, 12);
});

// ---- The sash

Then('the sash on the {word} has twelve badges, each only an outline', async function (name) {
  const sash = await (await this.device(name)).badges('Hub');
  assert.deepEqual(
    sash.map((b) => b.earned),
    Array(12).fill(false),
  );
});

Then('the sash on the {word} has those badges, and the others are outlines', async function (name) {
  const sash = await (await this.device(name)).badges('Hub');
  assert.equal(sash.length, 12);
  assert.deepEqual(
    sash.filter((b) => b.earned).map((b) => b.name),
    this.newBadges,
  );
});

// ---- Earning them

Then(
  'the end screen on the {word} shows the new badges {string}, {string} and {string}',
  async function (name, first, second, third) {
    this.newBadges = [first, second, third];
    const shown = await (await this.device(name)).badges('Lander');
    assert.deepEqual(
      shown.map((b) => b.name),
      this.newBadges,
    );
    assert.ok(shown.every((b) => b.earned));
  },
);

When('{string} goes back to the hub on the {word}', async function (tag, name) {
  const device = await this.device(name);
  await device.goHome();
  assert.equal((await device.hub()).tag, tag);
});

// ---- A hub that hears from the family late

When('the hub reopens on the {word} over a slow connection', async function (name) {
  // The family puts one device down before picking up the next: let what was just played arrive.
  for (const device of this.devices.values()) await device.page.waitForNetworkIdle({ idleTime: 300 });
  const device = await this.device(name);
  this.letNewsArrive = await device.holdBackSync();
  await device.reopenHub();
});

When('the news from the {word} arrives on the {word}', async function (from, name) {
  assert.equal(this.playedOn.name, from);
  const device = await this.device(name);
  const { tag } = await device.hub();
  assert.equal(await device.starsOf(tag), 0, 'The news should not have arrived yet');
  await this.letNewsArrive();
  await eventually(async () => assert.equal(await device.starsOf(tag), this.earned));
  // Time enough for a hub that would redraw itself now.
  await sleep(500);
});
