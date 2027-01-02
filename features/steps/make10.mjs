// Steps for playing Make 10 through to the level path. Devices and players come
// from browser.mjs.

import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

When('{string} finishes the level on the {word} with every launch right first time', async function (_tag, name) {
  this.rockets = await (await this.device(name)).finishMake10Level();
});

When('{string} finishes the level on the {word} with {int} launches wrong at first', async function (_tag, name, misses) {
  this.rockets = await (await this.device(name)).finishMake10Level(misses);
});

// A star on Nearly empty opens it.
Given('{string} has got as far as All mixed on the {word}', async function (tag, name) {
  const device = await this.device(name);
  await device.page.evaluate(async (t) => {
    const { store } = window.__wallE;
    const { id } = (await store.get('profiles', [])).find((p) => p.tag === t);
    await store.set(`stars.${id}`, { 'make10:4': 2 });
  }, tag);
});

Then('two rockets on the {word} had 1 to 3 blocks missing, two 4 to 6 and two 7 to 9', function (_name) {
  const needs = this.rockets.map((r) => r.need);
  assert.deepEqual(needs.map((n) => Math.ceil(n / 3)).sort(), [1, 1, 2, 2, 3, 3], `Missing: ${needs.join(', ')}`);
  assert.equal(new Set(needs).size, 6, 'No rocket twice');
});

// As a child who played the levels before it: a star on "All mixed" opens it.
Given('{string} has got as far as Take away on the {word}', async function (tag, name) {
  const device = await this.device(name);
  await device.page.evaluate(async (t) => {
    const { store } = window.__wallE;
    const { id } = (await store.get('profiles', [])).find((p) => p.tag === t);
    await store.set(`stars.${id}`, { 'make10:5': 2 });
  }, tag);
});

When('{string} starts Take away on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  // Looks at every frame: a crate on screen while the rocket strains would be one that does nothing.
  await device.page.evaluate(() => {
    const { game } = window.__wallE;
    window.deadCrate = false;
    game.events.on('poststep', () => {
      const scene = game.scene.getScene('Make10');
      if (scene.plan?.take && scene.busy && scene.round?.tries === 0 && scene.stacks.some((s) => s.c.scale > 0)) window.deadCrate = true;
    });
  });
  await device.tap(await device.shown('Hub', 'Make 10'));
  await device.tap(await device.shown('Make10', '8'));
  await device.make10Round();
});

// A star on Take away opens it.
Given('{string} has got as far as Make 20 on the {word}', async function (tag, name) {
  const device = await this.device(name);
  await device.page.evaluate(async (t) => {
    const { store } = window.__wallE;
    const { id } = (await store.get('profiles', [])).find((p) => p.tag === t);
    await store.set(`stars.${id}`, { 'make10:8': 2 });
  }, tag);
});

When('{string} starts Make 20 on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Make 10'));
  await device.tap(await device.shown('Make10', '9'));
  await device.make10Round();
});

Then('each rocket on the {word} had a full ten and a different part in 20 places', function (_name) {
  for (const { have, places, full } of this.rockets) {
    assert.ok(have > 10 && have < 20, `${have} in the tanks`);
    assert.deepEqual({ places, full }, { places: 20, full: have });
  }
  assert.equal(new Set(this.rockets.map((r) => r.have)).size, this.rockets.length);
});

Then('the {word} said the ten and the part, and then 20, for each of them', async function (name) {
  const said = (await (await this.device(name)).spoken()).join(' ');
  const asked = [...said.matchAll(/10 and (\d) make (\d+)\. How many more to make 20\?/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.deepEqual(asked, this.rockets.map((r) => [r.have - 10, r.have]));
  for (const { have, need } of this.rockets) assert.ok(said.includes(`${have} and ${need} make 20.`), `${have} and ${need}`);
});

Then('one rocket of each size from {int} to {int} came to the {word}, every one full', async function (from, to, name) {
  const sizes = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  assert.deepEqual(this.rockets.map((r) => r.target).sort((a, b) => a - b), sizes);
  assert.deepEqual(this.rockets.map((r) => r.full), this.rockets.map((r) => r.target));
});

Then('the {word} said how many may stay for each of them', async function (name) {
  const said = (await (await this.device(name)).spoken()).join(' ');
  const asked = [...said.matchAll(/Keep (\d)\./g)].map((m) => Number(m[1]));
  assert.deepEqual(asked, this.rockets.map((r) => r.target - r.need));
});

Then('the rocket on the {word} has a tank of {int}', async function (name, size) {
  assert.equal((await (await this.device(name)).make10Round()).target, size);
});

Then('no crate on the {word} showed before it could be used', async function (name) {
  assert.equal(await (await this.device(name)).page.evaluate(() => window.deadCrate), false);
});

Then('a finger on the {word} drags the right crate to the rocket', async function (name) {
  const device = await this.device(name);
  const { need, stacks } = await device.make10Round();
  const right = stacks.find((s) => s.n === need);
  const finger = () =>
    device.page.evaluate(() => {
      const dot = window.__wallE.game.scene.getScene('Make10').children.list.find((o) => o.type === 'Arc');
      return dot && { x: dot.x, y: dot.y };
    });
  // It starts on the right crate and moves to the rocket, which stands well to the left.
  await eventually(async () => {
    const at = await finger();
    assert.ok(at && Math.abs(at.x - right.x) < 60, 'A finger should start on the right crate');
  });
  await eventually(async () => assert.ok((await finger())?.x < 400, 'The finger should reach the rocket'));
});

Given('the {word} has a touch screen', async function (name) {
  const device = await this.device(name);
  await device.page.setViewport({ width: 1024, height: 768, hasTouch: true });
  // The game looks for a touch screen as it opens.
  await device.reopenHub();
});

const crates = (device) =>
  device.page.evaluate(() => {
    const game = window.__wallE.game.scene.getScene('Make10');
    return game.stacks.map((s) => ({ x: Math.round(s.c.x - s.homeX), y: Math.round(s.c.y - s.homeY), scale: s.c.scale }));
  });

When('{string} picks up two crates on the {word} and lets both go short of the rocket', async function (_tag, name) {
  const device = await this.device(name);
  const { stacks } = await device.make10Round();
  await setTimeout(500); // The crates pop in.
  const { touchscreen } = device.page;
  const first = await touchscreen.touchStart(stacks[0].x, stacks[0].y);
  await first.move(stacks[0].x - 40, stacks[0].y - 100);
  const second = await touchscreen.touchStart(stacks[1].x, stacks[1].y);
  await second.move(stacks[1].x - 40, stacks[1].y - 100);
  await eventually(async () => assert.ok((await crates(device))[0].y < -50, 'The first crate should be in hand'));
  await first.end();
  await second.end();
});

Then('every crate on the {word} is back in its place', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual(await crates(device), Array(3).fill({ x: 0, y: 0, scale: 1 })));
});

When('{string} goes back to the hub while blocks are hopping on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const { need, stacks } = await device.make10Round();
  const { x, y } = stacks.find((s) => s.n === need);
  await device.page.mouse.move(x, y);
  await device.page.mouse.down();
  await device.page.mouse.move(300, 480, { steps: 8 });
  await device.page.mouse.up();
  await device.goHome();
});

Then('nothing is left over on the {word}', async function (name) {
  const device = await this.device(name);
  const left = await device.page.evaluate(() => {
    const game = window.__wallE.game.scene.getScene('Make10');
    return {
      launches: game.launches,
      inHand: game.dragging,
      // Blocks on their way are pictures of their own; those in the tank belong to the rocket.
      loose: game.children.list.filter((o) => o.type === 'Image').length,
      rockets: game.children.list.filter((o) => o.list?.some((p) => p.name === 'sign')).length,
    };
  });
  assert.deepEqual(left, { launches: 0, inHand: null, loose: 0, rockets: 1 });
});

Then('the level took six launches', function () {
  assert.equal(this.rockets.length, 6);
});

Then('three of the rockets made {int} and three made {int}, never three of one size in a row', function (small, big) {
  const made = this.rockets.map((r) => r.target);
  assert.deepEqual([...made].sort(), [small, small, small, big, big, big]);
  assert.ok(!made.some((t, i) => i > 1 && t === made[i - 1] && t === made[i - 2]), `The rockets made ${made.join(', ')}`);
});

Then('each tank had as many places as its rocket made', function () {
  assert.deepEqual(this.rockets.map((r) => r.places), this.rockets.map((r) => r.target));
});

When('{string} taps the tick on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const tick = await device.shown('Make10', '\u2713');
  // It fades in, and does not take a tap before it can be seen.
  await device.page.waitForFunction(() =>
    window.__wallE.game.scene.getScene('Make10').children.list.some((o) => o.list?.[1]?.text === '\u2713' && o.alpha === 1),
  );
  await device.tap(tick);
});

When('{string} opens Make 10 on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Make 10'));
});

Then("level {int} pulses on the {word}'s level path", async function (level, name) {
  const device = await this.device(name);
  await eventually(async () => {
    const pulsing = (await device.pathStops()).filter((s) => s.pulses);
    assert.deepEqual(pulsing.map((s) => s.level), [String(level)]);
  });
});

Then("levels {int}, {int} and {int} are open on the {word}'s level path, and no others", async function (a, b, c, name) {
  const device = await this.device(name);
  await eventually(async () => {
    const open = (await device.pathStops()).filter((s) => s.open);
    assert.deepEqual(open.map((s) => s.level), [a, b, c].map(String));
  });
});

When('{string} starts level {int} from the path on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Make10', String(level)));
  await device.make10Round();
});

When('{string} drags the right stack once on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  assert.equal((await device.make10Round()).launches, 0, 'A level starts from nothing');
  this.attempts = (await device.saved('attempts')).length;
  await device.dragStack();
});

Then('the {word} has counted one launch, and one more attempt', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal((await device.make10Round()).launches, 1));
  assert.equal((await device.saved('attempts')).length, this.attempts + 1);
});

When('{string} goes home in the middle of the last launch on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  for (let launches = 0; launches < 6; launches++) {
    await eventually(async () => assert.equal((await device.make10Round()).launches, launches), 30_000);
    await device.dragStack();
  }
  // The rocket has left the ground and has not yet gone: the level is not over.
  await device.page.waitForFunction(
    () => {
      const s = window.__wallE.game.scene.getScene('Make10');
      return s.launches === 5 && s.rocket.y < -40;
    },
    { polling: 'raf', timeout: 30_000 },
  );
  await device.tap({ x: 48, y: 48 });
  await device.hub();
});

Then('level {int} of Make {int} has {int} stars saved on the {word}', async function (level, game, stars, name) {
  const device = await this.device(name);
  await eventually(async () => {
    const kept = (await device.saved('kv')).find((row) => row.key.startsWith('stars.'))?.value;
    assert.equal(kept?.[`make${game}:${level}`], stars);
  });
});
