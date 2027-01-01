// Steps for the @api scenarios: real HTTP against the real Worker, running
// locally. "The tablet" and "the laptop" are two callers with one family code.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AfterAll, Before, Given, Then, When } from '@cucumber/cucumber';
import { MAX_BODY_BYTES } from '../../src/core/syncContract.ts';
import { askProgress, bearer, newCode } from '../support/service.mjs';
import { startWorker } from '../support/worker.mjs';

// Started by the first @api scenario, so that a run without any does not pay for it.
let starting = null;
let worker;
Before({ tags: '@api', timeout: 60_000 }, async () => {
  starting ??= startWorker();
  worker = await starting;
});
AfterAll({ timeout: 30_000 }, async () => {
  await worker?.stop();
});

// ---- Talking to the service

async function sync(code, changes) {
  const response = await fetch(`${worker.url}/v1/sync`, {
    method: 'POST',
    headers: { ...bearer(code), 'Content-Type': 'application/json' },
    body: JSON.stringify({ profiles: [], stars: {}, skills: [], attempts: [], ...changes }),
  });
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

async function progress(code) {
  const response = await askProgress(worker.url, code);
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

// ---- What the devices send

const childId = (tag) => `child-${tag}`;
const tags = (state) => state.profiles.map((p) => p.tag);
const player = (tag, age = 5) => ({ id: childId(tag), tag, age, avatar: 3, createdAt: 1_000 });
const skill = (tag, skillId, state, lastSeen) => ({
  childId: childId(tag),
  skillId,
  theta: 1000.5,
  attempts: 8,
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
  await sync(newCode(), { profiles: [player(tag)] });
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
  this.told[device] = await sync(this.code, { profiles: [{ ...player(tag), createdAt: 2_000 }] });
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

// ---- What a device is told when it syncs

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
  const { lastSeen, ...found } = skillOf(await progress(this.code), tag, skillId);
  assert.deepEqual({ lastSeen, ...found }, skill(tag, skillId, state, lastSeen));
});

Then("the family's treat for {string} is {string}", async function (building, text) {
  assert.deepEqual((await progress(this.code)).treats.items, { [building]: { text, given: false } });
});

Then('the family has {int} attempt(s)', async function (count) {
  assert.equal((await progress(this.code)).attempts.length, count);
});

Then('the family has {int} player(s)', async function (count) {
  assert.equal((await progress(this.code)).profiles.length, count);
});

Then('{string} is {int} years old', async function (tag, age) {
  const { profiles } = await progress(this.code);
  assert.equal(profiles.find((p) => p.tag === tag).age, age);
});

Then('the family does not include {string}', async function (tag) {
  assert.ok(!tags(await progress(this.code)).includes(tag));
});

// ---- Single requests, allowed and refused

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
  assert.match(headers.get('Access-Control-Allow-Methods'), /POST/);
  assert.match(headers.get('Access-Control-Allow-Headers'), /Authorization.*Content-Type/i);
});
