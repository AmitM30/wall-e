// Steps for the glow on the right stack after a second miss. Devices and players
// come from browser.mjs.

import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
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
/** Draws a new rocket of 5 with so many in it. */
async function rocketWith(device, have, options) {
  await device.make10Round();
  await device.page.evaluate(
    ([n, stacks]) => {
      const game = window.__wallE.game.scene.getScene('Make10');
      const item = { ...game.round.item, key: `make5:have${n}`, have: n, need: 5 - n, difficulty: 820 };
      game.pickRound = () => ({ item, options: stacks, tries: 0, startedAt: game.time.now });
      game.busy = true;
      game.nextRound();
    },
    [have, options],
  );
  assert.equal((await device.make10Round()).need, 5 - have);
}

When('the rocket on the {word} has one empty space', async function (name) {
  await rocketWith(await this.device(name), 4, [2, 1, 3]);
});

When('the rocket on the {word} has four empty spaces', async function (name) {
  await rocketWith(await this.device(name), 1, [2, 4, 3]);
});

Given('the voice on the {word} never says it has finished', async function (name) {
  const device = await this.device(name);
  await device.page.evaluate(() => {
    window.speechSynthesis.speak = (words) => void window.spoken.push(words.text);
  });
});

Then('no number of a count stands on the rocket on the {word}', async function (name) {
  const device = await this.device(name);
  const numbers = () =>
    device.page.evaluate(() => window.__wallE.game.scene.getScene('Make10').rocket.list.filter((o) => /^\d$/.test(o.text ?? '')).length);
  await eventually(async () => assert.equal(await numbers(), 0));
});

Then('the tank on the {word} is full again', async function (name) {
  const { full, target } = await (await this.device(name)).make10Round();
  assert.equal(full, target);
});

Then('the {word} counted what has to go', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.match((await device.spoken()).join(' '), /Count what has to go\. 1\./));
});

Then('the right stack comes to glow on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () => {
    const { need, glowing } = await stacksOn(device);
    assert.deepEqual(glowing, [need]);
  });
});

// A voice the test holds on to: it says it has finished counting only after this long. Notes
// the moment it did, the moment the child could pick again, and the moment a stack first glowed.
Given('the voice on the {word} takes {int} seconds to count', async function (name, seconds) {
  const device = await this.device(name);
  await device.page.evaluate((ms) => {
    const { game } = window.__wallE;
    window.speechSynthesis.speak = (words) => {
      window.spoken.push(words.text);
      const counting = words.text.startsWith('Count');
      const count = counting ? (window.count = {}) : null;
      setTimeout(() => {
        if (count) count.said = performance.now();
        words.dispatchEvent(new Event('end'));
      }, counting ? ms : 0);
    };
    game.events.on('poststep', () => {
      const scene = game.scene.getScene('Make10');
      const { count } = window;
      if (!count || scene.busy) return;
      count.mayPick ??= performance.now();
      if (scene.stacks.some((s) => s.c.getByName('glow'))) count.glowed ??= performance.now();
    });
  }, seconds * 1000);
});

Then('it glowed on the {word} only after the voice had counted', async function (name) {
  const device = await this.device(name);
  // The light can be seen a frame before the clock above writes it down, and a slow machine has long frames.
  const { said, mayPick, glowed } = await eventually(async () => {
    const marks = await device.page.evaluate(() => window.count);
    for (const mark of ['said', 'mayPick', 'glowed']) assert.ok(marks[mark], `The moment "${mark}" was never written down`);
    return marks;
  });
  assert.ok(glowed >= said, `The light came ${Math.round(said - glowed)} ms before the voice had finished`);
  // The voice takes far longer than the numbers on screen do.
  assert.ok(glowed - mayPick > 1000, `The light came only ${Math.round(glowed - mayPick)} ms after the child could pick`);
});

When('{string} lets it go short of the rocket on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await device.page.mouse.up();
});

When('{string} taps a stack on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const { x, y } = (await device.make10Round()).stacks[0];
  await device.page.mouse.click(x, y);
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
