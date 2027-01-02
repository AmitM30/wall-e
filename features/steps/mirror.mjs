// Steps for Mirror Blocks. Devices and players come from browser.mjs, the touch screen from make10.mjs.

import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

const scene = (device, read) => device.page.evaluate(`(${read})(window.__wallE.game.scene.getScene('Mirror'))`);
/** The packs are in this order on the screen. */
const CARDS = { 'the animals': 512, 'the space pictures': 827 };

/** Waits until the child may move. */
const ready = (device) => eventually(async () => assert.equal(await scene(device, (s) => s.phase), 'build'));

/** Two frames, in which the game takes in what the fingers did. */
const frames = (device) => device.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

const toDo = (device) => scene(device, (s) => s.toDo());
const own = (device) => scene(device, (s) => s.built.size);
const turnIndex = (device) => scene(device, (s) => s.turnIndex);
const fold = (device) => device.tap({ x: 928, y: 418 });

/** One tap on a place, with its colour picked first. */
async function place(device, { x, y, letter }) {
  const tray = await device.page.evaluate((wanted) => {
    const s = window.__wallE.game.scene.getScene('Mirror');
    const button = s.tray.find((c) => c.getData('letter') === wanted);
    return button && s.colour !== wanted ? { x: button.x, y: button.y } : null;
  }, letter);
  if (tray) await device.tap(tray);
  await device.tap({ x, y });
}

/** Builds all that is missing, or all but so many. */
async function build(device, leave = 0) {
  await ready(device);
  const list = await toDo(device);
  for (const spot of list.slice(0, list.length - leave)) await place(device, spot);
  assert.equal((await toDo(device)).length, leave);
}

When('{string} starts level {int} of Mirror Blocks with {} on the {word}', async function (_tag, level, pack, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Mirror Blocks'));
  await device.tap(await device.shown('Mirror', String(level)));
  await eventually(async () => assert.equal(await scene(device, (s) => s.phase), 'pack'));
  await device.tap({ x: CARDS[pack], y: 400 });
  await ready(device);
});

Given('{string} has the levels before level {int} of Mirror Blocks on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.page.evaluate(async (before) => {
    const { store } = window.__wallE;
    const [player] = await store.get('profiles', []);
    const stars = Object.fromEntries(Array.from({ length: before }, (_, i) => [`mirror-blocks:${i + 1}`, 2]));
    await store.set(`stars.${player.id}`, stars);
  }, level - 1);
});

Then('the {word} shows the shape of the missing side', async function (name) {
  const device = await this.device(name);
  const [hints, missing] = await scene(device, (s) => [s.hints.list.length, s.toDo().length]);
  assert.equal(hints, missing);
});

When('{string} taps the fold button on the {word} with nothing built', async function (_tag, name) {
  const device = await this.device(name);
  await fold(device);
  await frames(device);
  assert.equal(await scene(device, (s) => s.phase), 'build');
});

Then('no try is recorded on the {word}', async function (name) {
  assert.deepEqual(await (await this.device(name)).saved('attempts'), []);
});

When('{string} builds all but one twin on the {word}, and folds', async function (_tag, name) {
  const device = await this.device(name);
  await build(device, 1);
  await fold(device);
  await ready(device);
});

When('{string} folds again on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await fold(device);
  await ready(device);
});

Then('nothing glows on the {word}', async function (name) {
  assert.equal(await scene(await this.device(name), (s) => s.helpLayer.list.length), 0);
});

Then('the missing twin glows on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () => {
    const [glows, missing] = await scene(device, (s) => [s.helpLayer.list.map((g) => g.getData('place')), s.toDo().map((t) => t.i)]);
    assert.deepEqual(glows, missing);
  });
});

When('{string} builds what is missing on the {word}, and folds', async function (_tag, name) {
  const device = await this.device(name);
  await build(device);
  await fold(device);
});

Then('the picture on the {word} is whole', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal(await scene(device, (s) => s.phase), 'whole'));
});

/** Builds whole pictures, one after another, at the first try. */
async function pictures(device, count) {
  for (let n = 0; n < count; n++) {
    const index = await turnIndex(device);
    await build(device);
    await fold(device);
    await eventually(async () => assert.ok((await turnIndex(device)) > index));
  }
}

When('{string} builds the other {int} pictures of the level on the {word}', async function (_tag, count, name) {
  const device = await this.device(name);
  // The picture that was just made whole is still coming alive.
  await eventually(async () => assert.equal(await turnIndex(device), 1));
  await pictures(device, count);
});

When('{string} builds {int} picture(s) of the level on the {word}', async function (_tag, count, name) {
  await pictures(await this.device(name), count);
});

Then('the {word} shows the one new badge {string}', async function (name, badge) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual((await device.badges('Mirror')).map((b) => b.name), [badge]));
});

Then('level {int} of Mirror Blocks has {int} stars saved on the {word}', async function (level, stars, name) {
  const device = await this.device(name);
  await eventually(async () => {
    const kept = (await device.saved('kv')).find((row) => row.key.startsWith('stars.'))?.value;
    assert.equal(kept?.[`mirror-blocks:${level}`], stars);
  });
});

When('{string} taps where the ghost finger tapped on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  // Each place the finger comes down on, once.
  const seen = [];
  await eventually(async () => {
    const at = await scene(device, (s) => s.finger && s.finger.alpha > 0.5 && { x: s.finger.x, y: s.finger.y });
    if (at && !seen.some((p) => p.x === at.x && p.y === at.y)) seen.push(at);
    assert.equal(seen.length, 2);
  });
  // A colour in the tray first, then a place.
  const [colour, spot] = seen;
  const colourAt = await scene(device, (s) => s.tray.map((c) => ({ x: c.x, y: c.y, letter: c.getData('letter') })));
  const picked = colourAt.find((c) => c.x === colour.x && c.y === colour.y);
  assert.ok(picked, 'The finger should show a colour first');
  for (const { x, y } of seen) await device.page.touchscreen.tap(x, y);
  await frames(device);
  // And what comes of it is a block that belongs there.
  assert.deepEqual(await scene(device, (s) => [...s.built].map(([i, letter]) => letter === s.turn.target[i])), [true]);
});

/** Lets the game's own clock run fast for as long as it takes. */
When('the tablet is left alone for {int} seconds of the game', async function (seconds) {
  const device = await this.device('tablet');
  await scene(device, (s) => (s.time.timeScale = 8));
  await sleep((seconds * 1000) / 8 + 500);
  await scene(device, (s) => (s.time.timeScale = 1));
});

Then('the fold button on the {word} has not asked', async function (name) {
  const device = await this.device(name);
  assert.equal((await device.spoken()).filter((line) => line === 'Fold it!').length, 0);
  assert.equal((await button(device)).breathes, false);
});

Then('the voice on the {word} has said {string} {int} times', async function (name, line, times) {
  const device = await this.device(name);
  assert.equal((await device.spoken()).filter((said) => said.endsWith(line)).length, times);
});

When('{string} builds what is missing on the {word}', async function (_tag, name) {
  await build(await this.device(name));
});

/** A place of the child's side where no block belongs. */
const nowhere = (device) =>
  scene(device, (s) => {
    const { left, top, cell, size } = s.board;
    const i = s.turn.target.findIndex((letter, k) => letter === '.' && k % size >= size / 2 && !s.built.has(k));
    return { i, x: left + ((i % size) + 0.5) * cell, y: top + (Math.floor(i / size) + 0.5) * cell };
  });

When('{string} puts one block in the wrong place on the {word}, and folds', async function (_tag, name) {
  const device = await this.device(name);
  await build(device, 1);
  const { x, y } = await nowhere(device);
  await device.tap({ x, y });
  await fold(device);
  await ready(device);
});

When('{string} places a block where none belongs on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const spot = await nowhere(device);
  this.extra = spot.i;
  await device.tap(spot);
});

Then('that block shakes on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () =>
    assert.ok(await device.page.evaluate((i) => {
      const s = window.__wallE.game.scene.getScene('Mirror');
      return s.tweens.getTweensOf(s.own.get(i)).some((t) => t.data.some((d) => d.key === 'angle'));
    }, this.extra)),
  );
});

When('the ghost finger has come on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.ok(await scene(device, (s) => !!s.finger)));
});

When('{string} taps a given block on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const at = await scene(device, (s) => {
    const [b] = s.given.values();
    return { x: b.x, y: b.y };
  });
  await device.tap(at);
  await frames(device);
  assert.equal(await scene(device, (s) => !!s.finger), false);
});

Then('the ghost finger comes on the {word} again', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.ok(await scene(device, (s) => !!s.finger)));
});

When('{string} taps a place on the {word} while a hand rests on another, and the hand lifts', async function (_tag, name) {
  const device = await this.device(name);
  const hand = await device.page.touchscreen.touchStart((await middle(device, 5, 5)).x, (await middle(device, 5, 5)).y);
  await sleep(800);
  const finger = await device.page.touchscreen.touchStart((await middle(device, 2, 5)).x, (await middle(device, 2, 5)).y);
  await finger.end();
  await lift(device, hand);
});

When('{string} rests a hand on the {word} that shifts one place, and taps elsewhere', async function (_tag, name) {
  const device = await this.device(name);
  const hand = await slide(device, await middle(device, 6, 4), await middle(device, 6, 5));
  await sleep(800);
  const spot = await middle(device, 3, 5);
  const finger = await device.page.touchscreen.touchStart(spot.x, spot.y);
  await lift(device, finger);
  await lift(device, hand);
});

When('{string} slides along row {int} from the given side on the {word}', async function (_tag, row, name) {
  const device = await this.device(name);
  await lift(device, await slide(device, await middle(device, row, 2), await middle(device, row, 4)));
});

Then('the ghost finger lights a twin on the {word}', async function (name) {
  const device = await this.device(name);
  await eventually(async () => assert.ok(await scene(device, (s) => !!(s.finger && s.helpLayer.getByName('twin')))));
});

When('{string} taps the speaking character on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await eventually(async () => assert.equal(await turnIndex(device), 1));
  await ready(device);
  await device.tap({ x: 96, y: 668 });
});

When('{string} places one block on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  await ready(device);
  await place(device, (await toDo(device))[0]);
});

const button = (device) => scene(device, (s) => ({ alpha: s.foldButton.alpha, breathes: s.tweens.getTweensOf(s.foldButton).length > 0 }));

Then('the fold button on the {word} is lit and still', async function (name) {
  assert.deepEqual(await button(await this.device(name)), { alpha: 1, breathes: false });
});

Then('the fold button on the {word} breathes, and the voice says {string}', async function (name, line) {
  const device = await this.device(name);
  await eventually(async () => assert.deepEqual(await button(device), { alpha: 1, breathes: true }), 10_000);
  await device.hears(line);
});

Then('the block of the wrong colour is in sight on the {word}, and the colours wanted glow', async function (name) {
  const device = await this.device(name);
  await eventually(async () => {
    const seen = await scene(device, (s) => {
      const [wrong] = [...s.built.keys()];
      const light = s.helpLayer.list.find((c) => c.getData('place') === wrong);
      return {
        // Only the ring lies over the block: no block of the right colour on top of it.
        covered: light?.list.some((part) => part.type === 'Image'),
        glowing: s.tray.filter((c) => c.getByName('glow').visible).map((c) => c.getData('letter')).sort(),
        wanted: [...new Set(s.toDo().map((t) => s.turn.target[t.i]).filter((letter) => letter !== '.'))].sort(),
      };
    });
    assert.equal(seen.covered, false);
    assert.deepEqual(seen.glowing, seen.wanted);
  });
});

Then('the colours on the {word} stand clear of the speaking character', async function (name) {
  const device = await this.device(name);
  // The lowest edge of the colours, and the top edge of the character.
  const [low, top] = await scene(device, (s) => {
    const speaker = s.children.getByName('speaker');
    return [Math.max(...s.tray.map((c) => c.y + (c.height * c.scale) / 2)), speaker.y - speaker.height / 2];
  });
  assert.ok(low < top, `The colours reach ${low}, and the character starts at ${top}`);
});

const goHome = async (device) => {
  await device.tap({ x: 48, y: 48 });
  await device.hub();
};

When('{string} builds the last picture on the {word} and goes home while it comes alive', async function (_tag, name) {
  const device = await this.device(name);
  await build(device);
  await fold(device);
  await eventually(async () => assert.equal(await scene(device, (s) => s.phase), 'whole'));
  await goHome(device);
});

When('{string} folds on the {word} and goes home at once', async function (_tag, name) {
  const device = await this.device(name);
  await build(device, 1);
  await fold(device);
  await frames(device);
  assert.equal(await scene(device, (s) => s.phase), 'folding');
  await goHome(device);
});

Then('the {word} has a new picture with nothing built', async function (name) {
  const device = await this.device(name);
  assert.deepEqual(await scene(device, (s) => [s.phase, s.built.size, s.turnIndex, s.helpLayer.list.length]), ['build', 0, 0, 0]);
});

When('{string} taps two places on the {word} with two fingers at once', async function (_tag, name) {
  const device = await this.device(name);
  const [a, b] = await toDo(device);
  const first = await device.page.touchscreen.touchStart(a.x, a.y);
  const second = await device.page.touchscreen.touchStart(b.x, b.y);
  await first.end();
  await second.end();
  await frames(device);
});

Then("the {word} has {int} block(s) of the child's", async function (name, count) {
  const device = await this.device(name);
  assert.equal(await own(device), count);
});

When('{string} slides a finger from the given side on the {word}', async function (_tag, name) {
  const device = await this.device(name);
  const from = await middle(device, 1, 1);
  const finger = await device.page.touchscreen.touchStart(from.x, from.y);
  await finger.move(from.x, from.y + 200);
  await finger.end();
  await frames(device);
});

/** Where the middle of a place is. Rows and columns are counted from 1. */
const middle = (device, row, col) =>
  device.page.evaluate(
    ({ row, col }) => {
      const { left, top, cell } = window.__wallE.game.scene.getScene('Mirror').board;
      return { x: left + (col - 0.5) * cell, y: top + (row - 0.5) * cell };
    },
    { row, col },
  );

/** Puts a finger down on a place and slides it to these points, without lifting. */
async function slide(device, from, ...to) {
  const finger = await device.page.touchscreen.touchStart(from.x, from.y);
  for (const { x, y } of to) await finger.move(x, y);
  await frames(device);
  return finger;
}

const lift = async (device, finger) => {
  await finger.end();
  await frames(device);
};

When('{string} slides along row {int} of the empty side on the {word}', async function (_tag, row, name) {
  const device = await this.device(name);
  // In one move, as fast as a finger can be.
  await lift(device, await slide(device, await middle(device, row, 4), await middle(device, row, 6)));
});

When('{string} slides along row {int} from the right, across the line and off the board, on the {word}', async function (_tag, row, name) {
  const device = await this.device(name);
  const from = await middle(device, row, 6);
  await lift(device, await slide(device, from, await middle(device, row, 2), { x: 40, y: from.y }));
});

When('{string} paints row {int} on the {word} while a thumb rests and another finger taps', async function (_tag, row, name) {
  const device = await this.device(name);
  const painting = await slide(device, await middle(device, row, 4), await middle(device, row, 5));
  const thumb = await device.page.touchscreen.touchStart(10, 560);
  await thumb.end();
  const other = await device.page.touchscreen.touchStart((await middle(device, 4, 4)).x, (await middle(device, 4, 4)).y);
  await lift(device, other);
  const to = await middle(device, row, 6);
  await painting.move(to.x, to.y);
  await lift(device, painting);
});

When('{string} paints row {int} on the {word} and the system takes the touch away', async function (_tag, row, name) {
  const device = await this.device(name);
  const cdp = await device.page.createCDPSession();
  const touch = async (type, ...points) => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await frames(device);
  };
  await touch('touchStart', await middle(device, row, 4));
  await touch('touchMove', await middle(device, row, 5));
  await touch('touchCancel');
});

Then('the {word} has blocks in {string} and nowhere else', async function (name, wanted) {
  const device = await this.device(name);
  const places = wanted.split(' ').filter(Boolean).flatMap((part) => {
    const [row, cols] = part.split(':');
    return [...cols].map((col) => (row - 1) * 6 + (col - 1));
  });
  assert.deepEqual(await scene(device, (s) => [...s.built.keys()].sort((a, b) => a - b)), places);
});

Then('the {word} shows {int} marks along the top', async function (name, count) {
  assert.equal(await scene(await this.device(name), (s) => s.pips.length), count);
});

/** Builds what is missing as a child would who has found out that fingers paint: a slide for each run in a row. */
async function paintAll(device) {
  await ready(device);
  const runs = [];
  for (const spot of (await toDo(device)).sort((a, b) => a.i - b.i)) {
    const last = runs.at(-1)?.at(-1);
    if (last && last.i + 1 === spot.i && last.y === spot.y && last.letter === spot.letter) runs.at(-1).push(spot);
    else runs.push([spot]);
  }
  for (const run of runs) {
    const tray = await device.page.evaluate((wanted) => {
      const s = window.__wallE.game.scene.getScene('Mirror');
      const button = s.tray.find((c) => c.getData('letter') === wanted);
      return s.colour === wanted ? null : { x: button.x, y: button.y };
    }, run[0].letter);
    if (tray) await device.tap(tray);
    await lift(device, await slide(device, run[0], run.at(-1)));
  }
  assert.equal((await toDo(device)).length, 0);
}

When('{string} paints all {int} pictures by sliding on the {word}', async function (_tag, count, name) {
  const device = await this.device(name);
  for (let n = 0; n < count; n++) {
    await eventually(async () => assert.equal(await turnIndex(device), n));
    await paintAll(device);
    await fold(device);
    await eventually(async () => assert.ok(['whole', 'end'].includes(await scene(device, (s) => s.phase))));
  }
});

When('{string} touches a place on the {word} and the system takes the touch away', async function (_tag, name) {
  const device = await this.device(name);
  const [{ x, y }] = await toDo(device);
  // By hand, because Puppeteer's finger cannot be cancelled.
  const cdp = await device.page.createCDPSession();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await frames(device);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await frames(device);
});

When('{string} taps a place on the {word} while a thumb rests on the edge', async function (_tag, name) {
  const device = await this.device(name);
  const [spot] = await toDo(device);
  const thumb = await device.page.touchscreen.touchStart(10, 560);
  const finger = await device.page.touchscreen.touchStart(spot.x, spot.y);
  await finger.end();
  await thumb.end();
  await frames(device);
});

When('{string} places a block of the wrong colour on the {word}, and folds', async function (_tag, name) {
  const device = await this.device(name);
  const [spot] = await toDo(device);
  const other = await scene(device, (s) => s.tray.map((c) => c.getData('letter')));
  await place(device, { ...spot, letter: other.find((letter) => letter !== spot.letter) });
  await fold(device);
  await ready(device);
});
