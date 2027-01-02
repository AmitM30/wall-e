// Steps for the @browser scenarios: the built game in real Chrome, with the
// real Worker behind it. Every device starts each scenario brand new.

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { After, AfterAll, Before, Given, setDefaultTimeout, Status, Then, When } from '@cucumber/cucumber';
import { Device, eventually, startChrome } from '../support/device.mjs';
import { startGame } from '../support/game.mjs';
import { previousProgress, writePreviousProgress } from '../support/previousVersion.mjs';
import { askProgress, newCode, sendUntilRefused, SYNC_PORT } from '../support/service.mjs';
import { startNetwork } from '../support/network.mjs';

const SHOTS = 'scripts/shots';

// A step may hold a whole flight. Each wait inside has a shorter limit and a better message.
setDefaultTimeout(60_000);

// Started by the first @browser scenario, so that a run without any needs no Chrome.
let starting = null;
const start = async () => {
  const parts = await Promise.allSettled([startNetwork(SYNC_PORT), startGame(), startChrome()]);
  const [network, game, chrome] = parts.map((p) => p.value);
  const stop = () => Promise.all([chrome?.close(), game?.stop(), network?.stop()]);
  const failed = parts.find((p) => p.status === 'rejected');
  if (failed) {
    await stop();
    throw failed.reason;
  }
  return { network, game, chrome, stop };
};

Before('@browser', async function () {
  starting ??= start();
  const { network, game, chrome } = await starting;
  this.network = network;
  // Each scenario is another family at home, so one cannot use up another's requests.
  network.move();
  this.service = network.url;
  /** What the devices open. A feature that needs another build of the game puts its own here. */
  this.game = game;
  this.devices = new Map();
  /** Switches the device on the first time a scenario mentions it. */
  this.device = async (name) => {
    if (!this.devices.has(name)) {
      this.devices.set(name, await Device.switchOn(chrome, name, this.game.url, network.url));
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

// ---- Practice, put straight into the device's storage: nobody plays 30 rounds by hand here

Given('{string} has practised {int} try/tries on the {word}', async function (tag, tries, name) {
  const device = await this.device(name);
  const profiles = (await device.saved('kv')).find((row) => row.key === 'profiles').value;
  const skill = {
    childId: profiles.find((p) => p.tag === tag && !p.mergedInto).id,
    skillId: 'bonds-10',
    theta: 900 + tries * 10,
    attempts: tries,
    // Each one written is practised later than the one before.
    lastSeen: Date.now(),
    nextReview: null,
    reviewStep: 0,
    state: 'practising',
    recent: Array(Math.min(tries, 10)).fill(1),
  };
  await device.keepSkill(skill);
  (this.practised ??= new Map()).set(tries, skill);
});

Then('the {word}, the {word} and the family all have the {int} tries', async function (first, second, tries) {
  // Whole, under whoever the child is on each: only the id may differ from what was written.
  const { childId, ...expected } = this.practised.get(tries);
  const rest = ({ childId, ...skill }) => skill;
  for (const name of [first, second]) {
    const device = await this.device(name);
    await eventually(async () => assert.deepEqual((await device.saved('skills')).map(rest), [expected], name));
  }
  await eventually(async () => {
    const response = await askProgress(this.service, this.code);
    assert.deepEqual((await response.json()).skills.map(rest), [expected]);
  });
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

When('a parent enters the family code on the {word}', async function (name) {
  const device = await this.device(name);
  // Someone may still be in a game there.
  await device.reopenHub();
  await device.openParentPage();
  assert.equal(await device.enterFamilyCode(this.code), 'This device is linked.');
  this.parentAt = device;
});

// ---- One child with two players

Then('the parent page on the {word} points out that {string} is there twice', async function (name, tag) {
  const { page } = await this.device(name);
  const question = await page.waitForSelector('#join.ask');
  const { top, bottom, screen } = await question.evaluate((e) => {
    const box = e.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, screen: window.innerHeight };
  });
  assert.ok(top >= 0 && bottom <= screen, `The parent should see all of it, but it is at ${top} to ${bottom} of ${screen}`);
  const { text, picked } = await question.evaluate((e) => ({
    text: e.innerText,
    picked: [...e.querySelectorAll('.pick[aria-pressed="true"] b')].map((b) => b.textContent),
  }));
  assert.ok(text.includes(`${tag} is here twice. Is it the same child?`), text);
  assert.deepEqual(picked, [tag, tag]);
});

When('the parent says they are the same child, and confirms', async function () {
  const { page } = this.parentAt;
  const box = await this.parentAt.askedAfter('#join-go');
  assert.match(box.text, /cannot be undone/);
  assert.equal(box.focus, 'Cancel');
  await page.click('#box-yes');
  // Only one player is left, so there is nobody to join any more.
  await page.waitForFunction(() => !document.querySelector('#join'));
  await this.parentAt.closeParentPage();
});

Then('the {word} has one {string}, with the stars earned on the {word}', async function (name, tag, other) {
  const device = await this.device(name);
  assert.equal(this.playedOn.name, other);
  assert.ok(this.earned > 0, 'A soft landing should earn stars');
  await eventually(async () => {
    const hub = await device.hub();
    assert.deepEqual({ tag: hub.tag, stars: hub.stars }, { tag, stars: this.earned });
  });
  assert.deepEqual(await device.whoIsPlaying(), [tag]);
  const kept = await device.saved('attempts');
  const { id } = (await device.saved('kv')).find((row) => row.key === 'profiles').value.find((p) => !p.mergedInto);
  for (const attempt of kept) assert.equal(attempt.childId, id);
});

// ---- Deleting the online copy

When('a parent chooses to delete the online copy on the {word}', async function (name) {
  const device = await this.device(name);
  // Someone may still be in a game there.
  await device.reopenHub();
  await device.openParentPage();
  this.box = await device.askedAfter('#family-delete');
  this.parentAt = device;
});

Then('a box warns that the online copy can never be recovered', function () {
  assert.match(this.box.text, /can never be recovered/);
  assert.match(this.box.text, /Delete for ever/);
  assert.equal(this.box.focus, 'Keep it');
});

When('the parent confirms', async function () {
  await this.parentAt.page.click('#box-yes');
  assert.match(await this.parentAt.familyAnswer(), /^The online copy is deleted/);
  await this.parentAt.closeParentPage();
});

When('the parent cancels', async function () {
  await this.parentAt.page.keyboard.press('Escape');
  await this.parentAt.page.waitForFunction(() => !document.querySelector('#parent dialog'));
});

/** From the hub: no code is kept or shown, and every attempt waits for a family made later. */
async function isOnItsOwn(device) {
  await eventually(async () => {
    const keys = (await device.saved('kv')).map((row) => row.key);
    assert.ok(!keys.includes('familyCode') && !keys.includes('lastSync'), `The ${device.name} keeps ${keys}`);
  });
  for (const attempt of await device.saved('attempts')) assert.equal(attempt.synced, 0);
  await device.openParentPage();
  assert.ok(await device.page.$('#family-make'), 'The parent page should offer to make a new code');
  assert.ok(!(await device.page.$('#family-code')), 'The parent page should show no family code');
  await device.closeParentPage();
}

Then(
  'the {word} is no longer linked, and still has the stars {string} earned',
  async function (name, tag) {
    const device = await this.device(name);
    await isOnItsOwn(device);
    const hub = await device.hub();
    assert.ok(this.earned > 0, 'A soft landing should earn stars');
    assert.deepEqual({ tag: hub.tag, stars: hub.stars }, { tag, stars: this.earned });
  },
);

Then('the {word} is no longer linked, and still has the player {string}', async function (name, tag) {
  const device = await this.device(name);
  await isOnItsOwn(device);
  assert.equal((await device.hub()).tag, tag);
});

Then('the progress page finds no family for that code', async function () {
  const phone = await this.device('phone');
  await phone.open('progress.html');
  await phone.page.waitForSelector('#code', { visible: true });
  await phone.page.type('#code', this.code);
  await phone.page.click('#open');
  await eventually(async () =>
    assert.match(await phone.page.$eval('#msg', (e) => e.textContent), /^No family has that code/),
  );
});

Then('the {word} is still linked', async function (name) {
  const device = await this.device(name);
  assert.equal(await device.page.$eval('#family-code', (e) => e.textContent), this.code);
});

Then("the family's online copy is still there", async function () {
  const response = await askProgress(this.service, this.code);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).profiles.length, 1);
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
  this.earned = await device.starsOf(tag);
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

// ---- Too many requests

Given("the family's network has used up its requests for this minute", { timeout: 90_000 }, async function () {
  // The count starts again with each minute. Not so close to the end that the device is let through after all.
  const left = 60_000 - (Date.now() % 60_000);
  if (left < 15_000) await sleep(left);
  await sendUntilRefused(this.service, this.network.address, this.code);
});

Then('the sync service turns the {word} away', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.ok(device.answered.includes(429), `Answered ${device.answered}`));
});

When("the family's network gets a new address and the hub reopens on the {word}", async function (name) {
  this.network.move();
  await (await this.device(name)).reopenHub();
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
    // The hub notes which place it showed last, and what it knows of wrapped games, which an older
    // version did not. Nothing else is new.
    assert.deepEqual(rows.filter((row) => row.key !== 'placeSeen' && !row.key?.startsWith('games.')), this.previous[table]);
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
  const played = (await device.saved('attempts')).map(({ childId, ts, responseMs, gameId, itemKey }) => ({
    childId,
    ts,
    responseMs,
    gameId,
    itemKey,
  }));
  assert.ok(played.length > 0, `The ${name} should have attempts`);
  await eventually(async () => assert.deepEqual(await familyAttempts(this), played));
});

Then('the {word} has sent nothing to the sync service', async function (name) {
  const device = await this.device(name);
  await device.page.waitForNetworkIdle({ idleTime: 500 });
  assert.deepEqual(device.sent, []);
});

// ---- Players on every device

Given('{string}, age {int}, is made on the {word} as well', async function (tag, age, name) {
  await (await this.device(name)).makeAnotherPlayer(tag, age);
});

/** The players the device keeps and shows, once what is on its way has arrived. */
async function hasPlayers(world, name, tags) {
  const device = await world.device(name);
  await device.page.waitForNetworkIdle({ idleTime: 300 });
  await eventually(async () => {
    const { value } = (await device.saved('kv')).find((row) => row.key === 'profiles');
    assert.deepEqual(
      value.filter((p) => !p.mergedInto).map((p) => p.tag).sort(),
      tags,
    );
  });
}

Then('the {word} has the players {string} and {string}', async function (name, first, second) {
  await hasPlayers(this, name, [first, second].sort());
});

Then('the {word} has the one player {string}', async function (name, tag) {
  await hasPlayers(this, name, [tag]);
});

When(
  'a parent joins {string} into {string} on the {word}, while the sync service cannot be reached',
  async function (goes, stays, name) {
    const device = await this.device(name);
    await device.openParentPage();
    const restore = await device.cutOffSync();
    for (const tag of [stays, goes]) {
      const cards = await device.page.$$('#join .pick');
      for (const card of cards) if ((await card.$eval('b', (b) => b.textContent)) === tag) await card.click();
    }
    this.parentAt = device;
    await device.askedAfter('#join-go');
    await device.page.click('#box-yes');
    await device.page.waitForFunction(() => !document.querySelector('#join'));
    await restore();
    await device.closeParentPage();
  },
);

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
      games: [...a.querySelectorAll('.by-game tbody tr')].map((row) => [...row.cells].map((cell) => cell.textContent)),
      notPlayed: a.querySelector('.not-played')?.textContent,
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

Then('it shows what {string} played this week, by game', function (tag) {
  const child = this.children.find((c) => c.tag === tag);
  assert.deepEqual(child.games, [['Lunar Lander', '1', '1', '1 level']]);
  assert.equal(child.notPlayed, 'Not played this week: Make 10, Push and Roll.');
});
