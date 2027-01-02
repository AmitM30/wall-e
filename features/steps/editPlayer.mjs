// Steps for editing a player on the parent page. Devices, players and landings
// come from browser.mjs, and the slow connection from badges.mjs.

import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';
import { askProgress } from '../support/service.mjs';

/** From the hub and back to it. `meanwhile` happens after "Save" is tapped. */
async function edit(device, tag, changes, meanwhile) {
  await device.openParentPage();
  await device.editPlayer(tag, changes);
  await meanwhile?.();
  // The parent page is back.
  await device.page.waitForSelector('#family-msg');
  await device.closeParentPage();
}

When('a parent changes the age of {string} to {int} on the {word}', async function (tag, age, name) {
  await edit(await this.device(name), tag, { age });
});

When(
  'a parent changes the age of {string} to {int} on the {word} before the answer comes',
  async function (tag, age, name) {
    await edit(await this.device(name), tag, { age }, this.letNewsArrive);
  },
);

When(
  'a parent changes the age of {string} to {int} on the {word}, and taps age {int} and "Save" while it waits',
  async function (tag, age, name, other) {
    const device = await this.device(name);
    await edit(device, tag, { age }, async () => {
      await device.page.waitForFunction(() => document.querySelector('#hint')?.textContent === 'One moment...');
      await device.pickAge(other);
      await device.page.click('#create');
      await this.letNewsArrive();
    });
  },
);

/** All a device keeps, by table. */
const kept = async (device) => ({
  kv: await device.saved('kv'),
  skills: await device.saved('skills'),
  attempts: await device.saved('attempts'),
});

When(
  'a parent makes {string} into {string}, age {int}, with the character {string}, on the {word}',
  async function (tag, newTag, age, character, name) {
    const device = await this.device(name);
    await device.reopenHub();
    this.before = await kept(device);
    await edit(device, tag, { tag: newTag, age, character });
  },
);

Then("the {word}'s hub shows {string} with the stars {string} earned", async function (name, tag, _oldTag) {
  const device = await this.device(name);
  assert.ok(this.earned > 0, 'A soft landing should earn stars');
  await eventually(async () => {
    const hub = await device.hub();
    assert.deepEqual({ tag: hub.tag, stars: hub.stars }, { tag, stars: this.earned });
  });
});

Then('nothing else that the {word} keeps has changed', async function (name) {
  const expected = structuredClone(this.before);
  const [player] = expected.kv.find((row) => row.key === 'profiles').value;
  Object.assign(player, { tag: 'Nova', age: 12, avatar: 9 });
  assert.deepEqual(await kept(await this.device(name)), expected);
});

Then('{string} is the game marked "For you" on the {word}', async function (game, name) {
  const device = await this.device(name);
  // The answer to a sync can redraw the hub once more.
  await device.page.waitForNetworkIdle({ idleTime: 300 });
  await eventually(async () => {
    await device.hub();
    const texts = await device.texts('Hub');
    const games = texts.filter((t) => ['Make 10', 'Push and Roll', 'Lunar Lander'].includes(t.text)).sort((a, b) => a.x - b.x);
    const marks = texts.filter((t) => t.text === 'For you');
    assert.deepEqual(games.map((g) => g.text), ['Make 10', 'Push and Roll', 'Lunar Lander']);
    assert.equal(marks.length, 1);
    assert.ok(Math.abs(marks[0].x - games.find((g) => g.text === game).x) < 150, `The mark should be on ${game}`);
  });
});

Then("the family's online copy says {string} is {int}", async function (tag, age) {
  await eventually(async () => {
    const { profiles } = await (await askProgress(this.service, this.code)).json();
    assert.deepEqual(
      profiles.map((p) => [p.tag, p.age]),
      [[tag, age]],
    );
  });
});

When(
  'a parent types the treat {string} on the {word}, and taps "Edit" for {string} at once',
  async function (treat, name, tag) {
    const device = await this.device(name);
    await device.openParentPage();
    // Leaving the box saves the treat and draws the page again, while the form opens.
    await device.page.type('input.treat', treat);
    await device.page.click(`button.edit[aria-label="Edit ${tag}"]`);
  },
);

Then('the form for {string} stays open on the {word}, and {string} is saved', async function (tag, name, treat) {
  const device = await this.device(name);
  // Time enough for the page to be drawn over it.
  await sleep(500);
  assert.equal(await device.page.$eval('#tag', (input) => input.value), tag);
  const treats = (await device.saved('kv')).find((row) => row.key === 'treats').value;
  assert.deepEqual(Object.values(treats).map((t) => t.text), [treat]);
});

When(
  'a parent types the tag {string} for the first player on the {word}, and presses Enter',
  async function (tag, name) {
    const device = await this.device(name);
    await device.open();
    await device.page.waitForSelector('#tag');
    await device.page.type('#tag', tag);
    await device.page.keyboard.press('Enter');
  },
);

Then('the {word} makes no player, and says {string}', async function (name, words) {
  const device = await this.device(name);
  await sleep(300);
  assert.equal(await device.page.$eval('#hint', (e) => e.textContent), words);
  assert.ok(await device.page.$eval('#create', (b) => b.disabled), '"Start playing" should be off');
  assert.ok(!(await device.saved('kv')).some((row) => row.key === 'profiles'));
});

When('the parent picks age {int} and taps "Start playing" on the {word}', async function (age, name) {
  const device = await this.device(name);
  await device.pickAge(age);
  await device.page.click('#create');
});
