// Steps for the glow on the right stack after a second miss. Devices and players
// come from browser.mjs.

import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

/** What is on the Make 10 screen: which stacks glow, and how big the one in hand is. */
const stacksOn = (device) =>
  device.page.evaluate(() => {
    const game = window.__wallE.game.scene.getScene('Make10');
    return {
      need: game.round.item.need,
      glowing: game.stacks.filter((s) => s.c.getByName('glow')).map((s) => s.n),
      inHand: game.dragging && { scale: game.dragging.c.scale },
      waitedInGlow: window.waitedInGlow ?? false,
    };
  });

// A new rocket with four of five blocks in: the shortest counting, and the one the voice is furthest behind.
When('the rocket on the {word} has one empty space', async function (name) {
  const device = await this.device(name);
  await device.make10Round();
  await device.page.evaluate(() => {
    const game = window.__wallE.game.scene.getScene('Make10');
    const item = { ...game.round.item, key: 'make5:have4', have: 4, need: 1, difficulty: 820 };
    game.pickRound = () => ({ item, options: [2, 1, 3], tries: 0, startedAt: game.time.now });
    game.busy = true;
    game.nextRound();
  });
  assert.equal((await device.make10Round()).need, 1);
});

Then('the right stack comes to glow on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () => {
    const { need, glowing } = await stacksOn(device);
    assert.deepEqual(glowing, [need]);
  });
});

When('{string} picks up a stack and puts it back before the counting ends on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const { x, y } = (await device.make10Round()).stacks[0];
  await device.page.mouse.move(x, y);
  await device.page.mouse.down();
  await device.page.mouse.move(x - 20, y, { steps: 3 });
  await device.page.mouse.up();
  assert.deepEqual((await stacksOn(device)).glowing, [], 'The light should not have come yet');
  // Past the time the voice takes over one space.
  await sleep(2600);
});

When('{string} drags a wrong stack on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  // Looks at every frame: no light may show while the blocks fly back or are counted.
  await device.page.evaluate(() => {
    const { game } = window.__wallE;
    if (window.watching) return;
    window.watching = true;
    game.events.on('poststep', () => {
      const scene = game.scene.getScene('Make10');
      if (scene.busy && scene.stacks.some((s) => s.c.active && s.c.getByName('glow'))) window.waitedInGlow = true;
    });
  });
  await device.dragStack(false);
  await device.make10Round();
});

Then('no stack glows on the {word}', async function (name) {
  assert.deepEqual((await stacksOn(await this.device(name))).glowing, []);
});

Then('the right stack glows on the {word}', async function (name) {
  const { need, glowing } = await stacksOn(await this.device(name));
  assert.deepEqual(glowing, [need]);
});

Then('no stack on the {word} glowed while the child had to wait', async function (name) {
  assert.equal((await stacksOn(await this.device(name))).waitedInGlow, false);
});

When('{string} picks up a wrong stack on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const { need, stacks } = await device.make10Round();
  const { x, y } = stacks.find((s) => s.n !== need);
  await device.page.mouse.move(x, y);
  await device.page.mouse.down();
  await device.page.mouse.move(x - 20, y, { steps: 3 });
  await eventually(async () => assert.ok((await stacksOn(device)).inHand, 'A stack should be in hand'));
});

Then('the stack in hand on the {word} has its usual size', async function (name) {
  // What a stack in hand has always had.
  assert.equal((await stacksOn(await this.device(name))).inHand.scale, 1.06);
});

When('{string} takes it to the rocket on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.page.mouse.move(300, 480, { steps: 8 });
  await device.page.mouse.up();
  await device.make10Round();
});

Then('only the first drag on the {word} moved the skill rating', async function (name) {
  const device = await this.device(name);
  const [skill] = await device.saved('skills');
  const attempts = await device.saved('attempts');
  assert.deepEqual(attempts.map((a) => a.firstTry), [true, false, false, false]);
  assert.equal(skill.attempts, 1);
  assert.deepEqual(skill.recent, [0]);
});
