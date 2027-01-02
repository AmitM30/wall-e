// Steps for Pattern Path. Devices and players come from browser.mjs.

import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

const scene = (device, read) => device.page.evaluate(`(${read})(window.__wallE.game.scene.getScene('PatternPath'))`);

/** Waits until the tray can be used, and returns where things are. */
function road(device) {
  return eventually(async () => {
    const seen = await scene(device, (s) => {
      if (s.phase !== 'ready' || s.pieces.some((p) => p.c.scale < 1)) return null;
      const at = ({ x, y }) => ({ x, y });
      const right = s.rightPiece();
      return {
        turn: s.turnIndex,
        tries: s.tries,
        right: at(s.pieces[right].c),
        wrong: at(s.pieces[(right + 1) % 3].c),
        gap: at(s.cells[s.turn.item.gap]),
        glows: s.pieces.map((p) => Boolean(p.c.getByName('glow'))),
        rightIndex: right,
        frames: s.children.list.filter((o) => o.name === 'frame').length,
      };
    });
    assert.ok(seen, 'The road should be waiting for a block');
    return seen;
  }, 40_000);
}

/** Takes a piece from the tray to the gap. */
async function drag(device, which) {
  const seen = await road(device);
  const from = seen[which];
  await device.page.mouse.move(from.x, from.y);
  await device.page.mouse.down();
  await device.page.mouse.move(seen.gap.x, seen.gap.y, { steps: 8 });
  await device.page.mouse.up();
  await eventually(async () => assert.notEqual(await scene(device, (s) => s.phase), 'ready'));
}

When('{string} starts level {int} of Pattern Path on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Pattern Path'));
  await device.tap(await device.shown('PatternPath', String(level)));
  await road(device);
});

When('{string} drags the {word} block into the gap on the {word}', async function (_tag, which, name) {
  await drag(await this.device(name), which);
});

When('{string} drags a wrong block into the gap on the {word}', async function (_tag, name) {
  await drag(await this.device(name), 'wrong');
});

Then('the rover drives across and road {int} comes on the {word}', async function (number, name) {
  assert.equal((await road(await this.device(name))).turn, number - 1);
});

Then('the block goes back to the tray, and nothing glows on the {word}', async function (name) {
  const device = await this.device(name);
  const seen = await road(device);
  assert.equal(seen.tries, 1);
  assert.deepEqual(seen.glows, [false, false, false]);
});

Then('the part that repeats is framed, and the right block glows on the {word}', async function (name) {
  const seen = await road(await this.device(name));
  assert.ok(seen.frames >= 2, `${seen.frames} frames`);
  assert.deepEqual(
    seen.glows,
    [0, 1, 2].map((i) => i === seen.rightIndex),
  );
});

When('{string} finishes the other four roads on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  for (const turn of [2, 3, 4, 5]) {
    await eventually(async () => assert.equal((await road(device)).turn, turn), 40_000);
    await drag(device, 'right');
  }
});

Then('the {word} shows the new badges {string} of Pattern Path', async function (name, badge) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual((await device.badges('PatternPath')).map((b) => b.name), [badge]), 40_000);
});

When('{string} taps the tick of Pattern Path on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  // It fades in, and does not take a tap before it can be seen.
  await device.page.waitForFunction(() =>
    window.__wallE.game.scene.getScene('PatternPath').children.list.some((o) => o.list?.[1]?.text === '\u2713' && o.alpha === 1),
  );
  await device.tap(await device.shown('PatternPath', '\u2713'));
});

Then("level {int} has {int} stars on the {word}'s Pattern Path path, and level {int} pulses", async function (level, stars, name, next) {
  const device = await this.device(name);
  await eventually(async () => {
    const pulsing = (await device.pathStops('PatternPath')).filter((s) => s.pulses);
    assert.deepEqual(pulsing.map((s) => s.level), [String(next)]);
  });
  const saved = await device.saved('kv');
  const kept = saved.find((row) => row.key.startsWith('stars.')).value;
  assert.equal(kept[`pattern-path:${level}`], stars);
});
