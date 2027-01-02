// Steps for the @api scenarios: real HTTP against the real Worker, running
// locally. "The tablet" and "the laptop" are two callers with one family code.

import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { AfterAll, Before, Given, Then, When } from '@cucumber/cucumber';
import { MAX_BODY_BYTES } from '../../src/core/syncContract.ts';
import { askProgress, bearer, fromAddress, newCode, randomAddress, sendUntilRefused } from '../support/service.mjs';
import { startWorker } from '../support/worker.mjs';

// Started by the first @api scenario, so that a run without any does not pay for it.
let starting = null;
let worker;
/** Where this scenario's devices call from. */
let address;
const asDevice = (code) => ({ ...bearer(code), ...fromAddress(address) });
Before({ tags: '@api', timeout: 60_000 }, async () => {
  address = randomAddress();
  starting ??= startWorker();
  worker = await starting;
});
AfterAll({ timeout: 30_000 }, async () => {
  await worker?.stop();
});

// ---- Talking to the service

const postSync = (code, changes) =>
  fetch(`${worker.url}/v1/sync`, {
    method: 'POST',
    headers: { ...asDevice(code), 'Content-Type': 'application/json' },
    body: JSON.stringify({ profiles: [], stars: {}, skills: [], attempts: [], ...changes }),
  });

async function sync(code, changes) {
  const response = await postSync(code, changes);
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

async function progress(code) {
  const response = await askProgress(worker.url, code);
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

/** Every row the local database holds about a family, by table. The service knows a family by the hash of its code. */
function heldAbout(code) {
  const familyId = createHash('sha256').update(code).digest('hex');
  const tables = Object.entries(worker.readDatabase());
  return Object.fromEntries(
    tables.map(([table, rows]) => [table, rows.filter((row) => Object.values(row).includes(familyId))]),
  );
}

// ---- What the devices send

const childId = (tag) => `child-${tag}`;
const tags = (state) => state.profiles.map((p) => p.tag);
const player = (tag, age = 5) => ({ id: childId(tag), tag, age, avatar: 3, createdAt: 1_000, mergedInto: null });
const newerPlayer = (tag) => ({ ...player(tag), createdAt: 2_000 });
const skill = (tag, skillId, state, lastSeen, attempts = 8) => ({
  childId: childId(tag),
  skillId,
  theta: 1000.5,
  attempts,
  lastSeen,
  nextReview: state === 'mastered' ? lastSeen + 1 : null,
  reviewStep: 0,
  state,
  recent: [1, 1, 0, 1],
});
const attempt = (tag) => ({
  uid: randomUUID(),
  childId: childId(tag),
  skillId: 'bonds-10',
  itemKey: '7+3',
  correct: true,
  firstTry: true,
  responseMs: 2400,
  gameId: 'make10',
  ts: Date.now(),
});
/** A device that has used everything there is. Each table of the service gets something from this. */
const everythingOf = (tag) => ({
  profiles: [player(tag)],
  stars: { [childId(tag)]: { 'make10:1': 3 } },
  skills: [skill(tag, 'bonds-10', 'practising', 1_000)],
  treats: { items: { 'rocket-pad': { text: 'pizza night', given: false } }, updatedAt: 1_000 },
  attempts: [attempt(tag)],
});
const skillOf = (state, tag, skillId) =>
  state.skills.find((s) => s.childId === childId(tag) && s.skillId === skillId);

// ---- Setting up

Given('a family with the child {string}', async function (tag) {
  this.code = newCode();
  /** The last answer each device got. */
  this.told = {};
  await sync(this.code, { profiles: [player(tag)] });
});

Given('another family with the child {string}', async function (tag) {
  this.otherCode = newCode();
  await sync(this.otherCode, { profiles: [player(tag)] });
});

// ---- Syncing. "has synced" sets the scene, "syncs" is the event; both do the same.

async function syncStars(device, stars, tag, level) {
  this.told[device] = await sync(this.code, { stars: { [childId(tag)]: { [level]: stars } } });
}
Given('the {word} has synced {int} star(s) for {string} on {string}', syncStars);
When('the {word} syncs {int} star(s) for {string} on {string}', syncStars);

async function syncSkill(device, skillId, tag, state, lastSeen) {
  this.told[device] = await sync(this.code, { skills: [skill(tag, skillId, state, lastSeen)] });
}
Given('the {word} has synced {string} for {string} as {string}, last seen at {int}', syncSkill);
When('the {word} syncs {string} for {string} as {string}, last seen at {int}', syncSkill);

async function syncPractice(device, skillId, tag, state, lastSeen, tries) {
  this.told[device] = await sync(this.code, { skills: [skill(tag, skillId, state, lastSeen, tries)] });
}
Given('the {word} has synced {string} for {string} as {string}, last seen at {int}, after {int} try/tries', syncPractice);
When('the {word} syncs {string} for {string} as {string}, last seen at {int}, after {int} try/tries', syncPractice);

async function syncTreat(device, text, building, updatedAt) {
  this.told[device] = await sync(this.code, {
    treats: { items: { [building]: { text, given: false } }, updatedAt },
  });
}
Given('the {word} has synced the treat {string} for {string}, written at {int}', syncTreat);
When('the {word} syncs the treat {string} for {string}, written at {int}', syncTreat);

Given('the {word} has synced an attempt by {string}', async function (device, tag) {
  this.attempt = attempt(tag);
  this.told[device] = await sync(this.code, { attempts: [this.attempt] });
});

When('the {word} syncs the same attempt again', async function (device) {
  this.told[device] = await sync(this.code, { attempts: [this.attempt] });
});

When('the {word} syncs a new player {string}', async function (device, tag) {
  this.told[device] = await sync(this.code, { profiles: [newerPlayer(tag)] });
});

When('the {word} syncs {string} with age {int}', async function (device, tag, age) {
  this.told[device] = await sync(this.code, { profiles: [player(tag, age)] });
});

When(
  'the {word} syncs {int} star(s) for {string} on {string} along with a broken attempt',
  async function (device, stars, tag, level) {
    this.told[device] = await sync(this.code, {
      stars: { [childId(tag)]: { [level]: stars } },
      attempts: [{ ...attempt(tag), ts: 'yesterday' }],
    });
  },
);

// ---- Joining two players who are the same child

Given(
  'the {word} has synced a newer player {string} with {string} as {string}, last seen at {int}, after {int} try/tries',
  async function (device, tag, skillId, state, lastSeen, tries) {
    this.told[device] = await sync(this.code, {
      profiles: [newerPlayer(tag)],
      skills: [skill(tag, skillId, state, lastSeen, tries)],
    });
  },
);

Given(
  'the {word} has synced a newer player {string} with {int} star(s) on {string}',
  async function (device, tag, stars, level) {
    this.told[device] = await sync(this.code, {
      profiles: [newerPlayer(tag)],
      stars: { [childId(tag)]: { [level]: stars } },
    });
  },
);

When('the {word} joins {string} into {string}', async function (device, tag, into) {
  this.told[device] = await sync(this.code, { profiles: [{ ...player(tag), mergedInto: childId(into) }] });
});

Given('the newer player {string} has been joined into {string}', async function (tag, into) {
  await sync(this.code, { profiles: [{ ...newerPlayer(tag), mergedInto: childId(into) }] });
});

When('the {word} syncs {string} as a player of their own', async function (device, tag) {
  this.told[device] = await sync(this.code, { profiles: [newerPlayer(tag)] });
});

// ---- Deleting the online copy

async function deleteFamily() {
  // Something in every table first, or finding nothing afterwards would prove little.
  await sync(this.code, everythingOf('Comet'));
  const { deleted_families, ...tables } = heldAbout(this.code);
  for (const [table, rows] of Object.entries(tables)) {
    assert.ok(rows.length > 0, `"${table}" holds nothing of a family that used everything: add it to everythingOf()`);
  }
  // A second time too: a parent may try again after losing the connection.
  for (const time of ['first', 'second']) {
    const response = await fetch(`${worker.url}/v1/family`, { method: 'DELETE', headers: asDevice(this.code) });
    assert.equal(response.status, 204, `The ${time} delete`);
  }
}
Given("the tablet has deleted the family's online copy", deleteFamily);
When("the tablet deletes the family's online copy", deleteFamily);

When('the {word} tries to sync {int} star(s) for {string} on {string}', async function (_device, stars, tag, level) {
  // Everything it has, as a device does at every sync.
  this.answer = await postSync(this.code, { ...everythingOf(tag), stars: { [childId(tag)]: { [level]: stars } } });
});

Then("asking for the family's progress is answered with {int}", async function (status) {
  assert.equal((await askProgress(worker.url, this.code)).status, status);
});

Then('no table holds anything about the family except that its code was deleted', function () {
  const { deleted_families: marks, ...tables } = heldAbout(this.code);
  assert.deepEqual(tables, Object.fromEntries(Object.keys(tables).map((table) => [table, []])));
  assert.deepEqual(marks.map((mark) => Object.keys(mark)), [['id', 'deleted_at']]);
});

Then('the other family still has {string}', async function (tag) {
  assert.deepEqual(tags(await progress(this.otherCode)), [tag]);
});

// ---- What a device is told when it syncs

Then('the {word} is told that {string} is now {string}', function (device, tag, now) {
  const { profiles } = this.told[device];
  assert.equal(profiles.find((p) => p.id === childId(tag)).mergedInto, childId(now));
});

Then('the {word} is told {string} has {int} star(s) on {string}', function (device, tag, stars, level) {
  assert.equal(this.told[device].stars[childId(tag)][level], stars);
});

Then('the {word} is told {string} for {string} is {string}', function (device, skillId, tag, state) {
  assert.equal(skillOf(this.told[device], tag, skillId).state, state);
});

Then('the {word} is told the treat for {string} is {string}', function (device, building, text) {
  assert.deepEqual(this.told[device].treats.items, { [building]: { text, given: false } });
});

Then('the {word} is told about the players {string} and {string}', async function (device, first, second) {
  this.told[device] = await sync(this.code, {});
  assert.deepEqual(tags(this.told[device]), [first, second]);
});

// ---- What the family has, as the progress page sees it

Then('the family has {int} star(s) for {string} on {string}', async function (stars, tag, level) {
  assert.equal((await progress(this.code)).stars[childId(tag)][level], stars);
});

Then('the family has {string} for {string} as {string}', async function (skillId, tag, state) {
  // Read whole: a merge that moved only some of the columns would be a bug too.
  const found = skillOf(await progress(this.code), tag, skillId);
  assert.deepEqual(found, skill(tag, skillId, state, found.lastSeen, found.attempts));
});

Then(
  'the family has {string} for {string} as {string} after {int} try/tries',
  async function (skillId, tag, state, tries) {
    const found = skillOf(await progress(this.code), tag, skillId);
    assert.deepEqual(found, skill(tag, skillId, state, found.lastSeen, tries));
  },
);

Then("the family's treat for {string} is {string}", async function (building, text) {
  assert.deepEqual((await progress(this.code)).treats.items, { [building]: { text, given: false } });
});

Then('the family has {int} attempt(s)', async function (count) {
  assert.equal((await progress(this.code)).attempts.length, count);
});

Then('the family has {int} player(s)', async function (count) {
  assert.equal((await progress(this.code)).profiles.length, count);
});

Then('the family still has {string} and {string} as two players', async function (first, second) {
  const { profiles } = await progress(this.code);
  assert.deepEqual(
    profiles.map(({ tag, mergedInto }) => ({ tag, mergedInto })),
    [first, second].map((tag) => ({ tag, mergedInto: null })),
  );
});

Then('every attempt belongs to {string}', async function (tag) {
  const { attempts } = await progress(this.code);
  assert.ok(attempts.length > 0);
  for (const a of attempts) assert.equal(a.childId, childId(tag));
});

Then('nothing is kept under {string}', function (tag) {
  // The player themselves stays, to point at who they are now.
  const { profiles, ...tables } = heldAbout(this.code);
  for (const [table, rows] of Object.entries(tables)) {
    assert.deepEqual(rows.filter((row) => Object.values(row).includes(childId(tag))), [], table);
  }
});

Then('{string} is {int} years old', async function (tag, age) {
  const { profiles } = await progress(this.code);
  assert.equal(profiles.find((p) => p.tag === tag).age, age);
});

Then('the family does not include {string}', async function (tag) {
  assert.ok(!tags(await progress(this.code)).includes(tag));
});

// ---- Too many requests

When('one address asks for progress until it is refused', async function () {
  // An address that has sent nothing yet: the scene above was set from this scenario's own.
  this.burst = await sendUntilRefused(worker.url, randomAddress(), this.code);
  this.answer = this.burst.answer;
});

When('one address guesses family codes until it is refused', async function () {
  this.burst = await sendUntilRefused(worker.url, randomAddress(), newCode());
  this.answer = this.burst.answer;
});

When('one address asks permission to sync {int} times', async function (times) {
  for (let n = 0; n < times; n++) {
    const response = await fetch(`${worker.url}/v1/sync`, { method: 'OPTIONS', headers: fromAddress(address) });
    assert.equal(response.status, 204);
  }
});

Then('the same address can still read its progress', async function () {
  const response = await fetch(`${worker.url}/v1/progress`, { headers: asDevice(this.code) });
  assert.equal(response.status, 200);
});

Then('about {int} requests were let through first', function (limit) {
  // Never fewer. Up to twice as many if the minute turned over during the burst.
  assert.ok(this.burst.served >= limit && this.burst.served <= 2 * limit, `${this.burst.served} were let through`);
});

Then('the game at {string} can read that it must wait', async function (origin) {
  const { headers } = this.answer;
  assert.equal(headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(headers.get('Retry-After'), '60');
});

Then('another address is still served', async function () {
  assert.equal((await askProgress(worker.url, this.code)).status, 200);
});

// ---- Single requests, allowed and refused

When('someone deletes with a code nobody has used', async function () {
  this.answer = await fetch(`${worker.url}/v1/family`, { method: 'DELETE', headers: bearer(newCode()) });
});

When('someone asks for progress with a code nobody has used', async function () {
  this.answer = await askProgress(worker.url, newCode());
});

/** Each one is a good sync request with a single thing wrong. */
const PROBLEMS = {
  'without a family code': { headers: {} },
  'with a malformed family code': { headers: bearer('O0O0-1I1I') },
  'with a body over 256 KB': { body: JSON.stringify({ padding: 'x'.repeat(MAX_BODY_BYTES) }) },
  'with a body that is not JSON': { body: 'stars, please' },
  'from a website we do not own': { origin: 'http://localhost.evil.com' },
};

When(/^a request arrives (.+)$/, async function (problem) {
  const { headers = bearer(this.code), body = '{}', origin } = PROBLEMS[problem];
  this.answer = await fetch(`${worker.url}/v1/sync`, {
    method: 'POST',
    headers: { ...headers, ...(origin && { Origin: origin }) },
    body,
  });
});

Then('the answer is {int}', async function (status) {
  assert.equal(this.answer.status, status);
  assert.equal(typeof (await this.answer.json()).error, 'string');
});

When('a browser at {string} asks permission to sync', async function (origin) {
  this.answer = await fetch(`${worker.url}/v1/sync`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
});

Then('permission is granted to {string}', function (origin) {
  const { headers } = this.answer;
  assert.ok(this.answer.ok);
  assert.equal(headers.get('Access-Control-Allow-Origin'), origin);
  assert.match(headers.get('Access-Control-Allow-Methods'), /GET.*POST.*DELETE/);
  assert.match(headers.get('Access-Control-Allow-Headers'), /Authorization.*Content-Type/i);
});
