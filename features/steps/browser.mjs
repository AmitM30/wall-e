// Steps for the @browser scenarios: the built game in real Chrome, with the
// real Worker behind it. Every device starts each scenario brand new.

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { After, AfterAll, Before, Given, setDefaultTimeout, Status, Then, When } from '@cucumber/cucumber';
import { Device, eventually, startChrome } from '../support/device.mjs';
import { startGame } from '../support/game.mjs';
import { previousProgress, writePreviousProgress } from '../support/previousVersion.mjs';
import { askProgress, newCode } from '../support/service.mjs';
import { startWorker } from '../support/worker.mjs';

/** Where a game on localhost looks for the sync service: DEV_URL in src/core/sync.ts. */
const SYNC_PORT = 8797;
const SHOTS = 'scripts/shots';

// A step may hold a whole flight. Each wait inside has a shorter limit and a better message.
setDefaultTimeout(60_000);

// Started by the first @browser scenario, so that a run without any needs no Chrome.
let starting = null;
const start = async () => {
  const parts = await Promise.allSettled([startWorker(SYNC_PORT), startGame(), startChrome()]);
  const [worker, game, chrome] = parts.map((p) => p.value);
  const stop = () => Promise.all([chrome?.close(), game?.stop(), worker?.stop()]);
  const failed = parts.find((p) => p.status === 'rejected');
  if (failed) {
    await stop();
    throw failed.reason;
  }
  return { worker, game, chrome, stop };
};

Before('@browser', async function () {
  starting ??= start();
  const { worker, game, chrome } = await starting;
  this.service = worker.url;
  this.devices = new Map();
  /** Switches the device on the first time a scenario mentions it. */
  this.device = async (name) => {
    if (!this.devices.has(name)) {
      this.devices.set(name, await Device.switchOn(chrome, name, game.url, worker.url));
    }
    return this.devices.get(name);
  };
});

After('@browser', async function ({ result }) {
  const devices = [...(this.devices?.values() ?? [])];
  if (result?.status === Status.FAILED) {
    mkdirSync(SHOTS, { recursive: true });
    for (const d of devices) await d.page.screenshot({ path: `${SHOTS}/bdd-${d.name}.png` }).catch(() => {});
  }
  const crashes = devices.flatMap((d) => d.crashes.map((c) => `${d.name}: ${c}`));
  await Promise.all(devices.map((d) => d.switchOff()));
  assert.deepEqual(crashes, [], 'The game should not throw');
});

AfterAll(async () => {
  const running = await starting?.catch(() => null);
  await running?.stop();
});

// ---- Setting up

async function playsOn(world, tag, age, name) {
  const device = await world.device(name);
  await device.open();
  await device.makePlayer(tag, age);
  return device;
}

async function makesCode(world, device) {
  await device.openParentPage();
  world.code = await device.makeFamilyCode();
  await device.closeParentPage();
  await device.hub();
  // "Has sent nothing" is only worth checking if this list fills when something is sent.
  assert.ok(device.sent.length > 0, 'Making a code should reach the sync service');
}

/** On a device nobody has played on, where the code comes before the first player. */
async function joinsBeforePlaying(world, device) {
  await device.open();
  await device.page.waitForSelector('#have-code');
  await device.page.click('#have-code');
  await device.passGate();
  assert.equal(await device.enterFamilyCode(world.code), 'This device is linked.');
  await device.closeParentPage();
}

Given('{string}, age {int}, plays on the {word}', async function (tag, age, name) {
  await playsOn(this, tag, age, name);
});

Given('{string}, age {int}, plays on the {word} with a family code', async function (tag, age, name) {
  await makesCode(this, await playsOn(this, tag, age, name));
});

Given(
  '{string}, age {int}, plays on the {word} and the {word} with one family code',
  async function (tag, age, first, second) {
    await makesCode(this, await playsOn(this, tag, age, first));
    const other = await this.device(second);
    await joinsBeforePlaying(this, other);
    await other.tapCard(tag);
    assert.equal((await other.hub()).tag, tag);
  },
);

Given(
  '{string}, age {int}, and {string}, age {int}, play on the {word} with a family code',
  async function (tag, age, secondTag, secondAge, name) {
    const device = await playsOn(this, tag, age, name);
    await device.makeAnotherPlayer(secondTag, secondAge);
    await makesCode(this, device);
  },
);

Given('the {word} holds progress saved by the previous version', async function (name) {
  const device = await this.device(name);
  this.playedOn = device;
  this.previous = previousProgress();
  // A plain file of the site: same storage, and the game does not run.
  await device.open('icon.svg');
  await device.page.evaluate(writePreviousProgress, this.previous);
});

// ---- Family codes

When('a parent makes a family code on the {word}', async function (name) {
  await makesCode(this, await this.device(name));
});

When('enters that code on the brand-new {word} before making any player', async function (name) {
  await joinsBeforePlaying(this, await this.device(name));
});

Then("{string} is on the {word}'s \"Who is playing?\" screen", async function (tag, name) {
  const device = await this.device(name);
  await device.shown('Profile', 'Who is playing?');
  await device.shown('Profile', tag);
});

When('a parent enters a code nobody has used on the {word}', async function (name) {
  const device = await this.device(name);
  this.code = newCode();
  await device.openParentPage();
  this.answer = await device.enterFamilyCode(this.code);
});

Then('the parent is told no family has that code', function () {
  assert.match(this.answer, /^No family has that code/);
});

Then('the {word} is not linked', async function (name) {
  const device = await this.device(name);
  assert.ok(await device.page.$('#family-make'), 'The parent page should still offer to make a code');
  assert.ok(!(await device.page.$('#family-code')), 'The parent page should show no family code');
  assert.ok(!(await device.saved('kv')).some((row) => row.value === this.code), 'The code should not be kept');
  // The mistake must not have started a new, empty family either.
  assert.equal((await askProgress(this.service, this.code)).status, 404);
});

// ---- Family treats

When(/^a parent writes the treat "(.+)" for the (.+) on the (\w+)$/, async function (treat, building, name) {
  const device = await this.device(name);
  await device.openParentPage();
  await device.writeTreat(building, treat);
  await device.closeParentPage();
  await device.hub();
});

Then(/^the parent page on the (\w+) shows the treat "(.+)" for the (.+)$/, async function (name, treat, building) {
  const device = await this.device(name);
  // The hub is drawn before its sync has answered, and the parent page shows what was there when it opened.
  await device.page.waitForNetworkIdle({ idleTime: 300 });
  await device.openParentPage();
  assert.deepEqual(await device.treatFor(building), { text: treat, state: 'wrapped' });
});

// ---- Playing

async function landsMission1(tag, name) {
  const device = await this.device(name);
  assert.equal((await device.hub()).tag, tag);
  await device.landMission1();
  this.playedOn = device;
}
Given('{string} has landed mission 1 on the {word}', landsMission1);
When('{string} lands mission 1 on the {word}', landsMission1);

When('the hub reopens on the {word}', async function (name) {
  // The family puts one device down before picking up the next: let what was just played arrive.
  for (const device of this.devices.values()) await device.page.waitForNetworkIdle({ idleTime: 300 });
  await (await this.device(name)).reopenHub();
});

When('the game opens on the {word}', async function (name) {
  await (await this.device(name)).open();
});

Given('the {word} goes offline', async function (name) {
  await (await this.device(name)).goOffline();
});

When('the {word} comes back online and the hub reopens', async function (name) {
  const device = await this.device(name);
  await device.goOnline();
  await device.reopenHub();
});

// ---- What the child sees

Then("the {word}'s hub shows the stars {string} earned", async function (name, tag) {
  const device = await this.device(name);
  const earned = await this.playedOn.starsOf(tag);
  assert.ok(earned > 0, 'A soft landing should earn stars');
  await eventually(async () => {
    const hub = await device.hub();
    assert.deepEqual({ tag: hub.tag, stars: hub.stars }, { tag, stars: earned });
  });
});

Then('{string} still gets stars on the {word}', async function (tag, name) {
  const device = await this.device(name);
  const earned = await device.starsOf(tag);
  assert.ok(earned > 0, 'A soft landing should earn stars');
  // Still offline, so this also proves the game opens without the internet.
  const hub = await device.reopenHub();
  assert.deepEqual({ tag: hub.tag, stars: hub.stars }, { tag, stars: earned });
});

Then('the saved player, stars and attempts are still there', async function () {
  const device = this.playedOn;
  const { tag, stars } = await device.hub();
  assert.deepEqual({ tag, stars }, { tag: 'Nova', stars: 3 });
  for (const table of ['kv', 'skills', 'attempts']) {
    // Attempts gain two fields for syncing; everything else stays as it was.
    const rows = (await device.saved(table)).map(({ uid, synced, ...row }) => row);
    assert.deepEqual(rows, this.previous[table]);
  }
});

// ---- What the family's progress holds

async function familyAttempts(world) {
  const response = await askProgress(world.service, world.code);
  assert.equal(response.status, 200);
  return (await response.json()).attempts;
}

Then("the family's progress has no attempts yet", async function () {
  assert.deepEqual(await familyAttempts(this), []);
});

Then("the family's progress has every attempt from the {word}", async function (name) {
  const device = await this.device(name);
  const played = (await device.saved('attempts')).map(({ childId, ts, responseMs }) => ({ childId, ts, responseMs }));
  assert.ok(played.length > 0, `The ${name} should have attempts`);
  await eventually(async () => assert.deepEqual(await familyAttempts(this), played));
});

Then('the {word} has sent nothing to the sync service', async function (name) {
  const device = await this.device(name);
  await device.page.waitForNetworkIdle({ idleTime: 500 });
  assert.deepEqual(device.sent, []);
});

// ---- The progress page

When('a parent opens the progress page on a {word} and enters the family code', async function (name) {
  const { page } = await this.device(name);
  await (await this.device(name)).open('progress.html');
  await page.waitForSelector('#code', { visible: true });
  await page.type('#code', this.code);
  await page.click('#open');
  await page.waitForSelector('#children article');
  /** One entry per child: their name, the line under it, and today's minutes. */
  this.children = await page.$$eval('#children article', (articles) =>
    articles.map((a) => ({
      tag: a.querySelector('h2').textContent,
      summary: a.querySelector('header p').textContent,
      today: a.querySelector('.week li:last-child').innerText.split(/\s+/),
    })),
  );
});

Then('the page shows {string} and {string}', function (first, second) {
  assert.deepEqual(
    this.children.map((c) => c.tag),
    [first, second],
  );
});

Then('it shows the stars, rank and minutes {string} played today', async function (tag) {
  const { stars, rank } = await this.playedOn.reopenHub();
  const child = this.children.find((c) => c.tag === tag);
  assert.ok(stars > 0, 'A soft landing should earn stars');
  assert.ok(child.summary.includes(`${rank}, ${stars} star`), child.summary);
  // One flight lasts seconds, and any play at all counts as a minute.
  assert.deepEqual(child.today, ['1', 'Today']);
});
