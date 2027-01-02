// Steps for the games that open the next day. Devices and players come from browser.mjs.

import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import { CATALOG } from '../../src/core/catalog.ts';
import { eventually } from '../support/device.mjs';

const idOf = (title) => CATALOG.find((g) => g.title === title).id;

/** Where a game's present is on the hub, or null when its tile has no paper on. */
const present = (device, title) =>
  device.page.evaluate((id) => {
    const hub = window.__wallE.game.scene.getScene('Hub');
    for (const row of hub.children.list) {
      const wrap = row.list?.find((o) => o.name === `wrapped-${id}`);
      if (wrap) return { x: row.x + wrap.x, y: wrap.y };
    }
    return null;
  }, idOf(title));

const saidOpen = async (device) => (await device.spoken()).filter((line) => line === 'A new game is open!').length;

Then('{string} is wrapped on the {word}', async function (title, name) {
  const device = await this.device(name);
  await eventually(async () => {
    await device.hub();
    assert.ok(await present(device, title), `${title} should be wrapped`);
    assert.ok(!(await device.texts('Hub')).some((t) => t.text === title), 'A wrapped game has no name on it');
  });
});

Then('{string} is open on the {word}', async function (title, name) {
  const device = await this.device(name);
  await eventually(async () => {
    assert.ok((await device.texts('Hub')).some((t) => t.text === title), `${title} should be open`);
    assert.equal(await present(device, title), null);
  });
});

When('{string} taps the wrapped {string} on the {word}', async function (_tag, title, name) {
  const device = await this.device(name);
  await device.hub();
  await device.tap(await present(device, title));
});

Then('no game has started on the {word}', async function (name) {
  const { page } = await this.device(name);
  const running = await page.evaluate(() => window.__wallE.game.scene.getScenes(true).map((s) => s.scene.key));
  assert.deepEqual(running, ['Hub']);
});

When('{string} finishes level {int} of Make 10 on the {word}', async function (_tag, level, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', 'Make 10'));
  await device.tap(await device.shown('Make10', String(level)));
  await device.finishMake10Level();
});

Then('the end of the level on the {word} says {string}', async function (name, line) {
  const device = await this.device(name);
  await device.shown('Make10', line);
  await eventually(async () => assert.ok((await device.spoken()).some((said) => said.endsWith(line))));
});

When('{string} goes back to the hub on the {word} from Make 10', async function (_tag, name) {
  await (await this.device(name)).goHome();
});

When('the next day comes on the {word}', async function (name) {
  await (await this.device(name)).nextDay();
});

When('the hub has news while the present on the {word} is still on', async function (name) {
  const device = await this.device(name);
  assert.equal(await saidOpen(device), 0, 'It should not have unwrapped yet');
  await device.page.evaluate(() => window.__wallE.game.scene.getScene('Hub').redrawSoon());
});

/** A finger on the bare ground: a browser that has had no tap waits for one before it unwraps. */
const touch = (device) => device.tap({ x: 512, y: 745 });

Then('{string} has unwrapped on the {word}, and the voice said so once', async function (title, name) {
  const device = await this.device(name);
  await touch(device);
  await eventually(async () => {
    assert.equal(await present(device, title), null);
    assert.equal(await saidOpen(device), 1);
  });
  // Time for a redraw that was waiting, which must not do it again.
  await new Promise((done) => setTimeout(done, 2000));
  assert.equal(await saidOpen(device), 1);
});

Then('nothing unwraps on the {word}', async function (name) {
  const device = await this.device(name);
  assert.equal(await device.page.evaluate(() => window.__wallE.game.scene.getScene('Hub').unwrapping), false);
  assert.equal(await saidOpen(device), 0);
});

When('a parent taps "Open now" for {string} and {string} on the {word}', async function (title, tag, name) {
  const device = await this.device(name);
  await device.openParentPage();
  const button = `button[aria-label="Open ${title} now for ${tag}"]`;
  await device.page.click(button);
  await device.page.waitForFunction((selector) => !document.querySelector(selector), {}, button);
  await device.closeParentPage();
});

/** The page's clock goes a day on, and nothing is loaded again: an iPad that slept, or a hub left past midnight. */
When('the date changes on the {word} while the hub stays on the screen', async function (name) {
  const { page } = await this.device(name);
  await page.evaluate(() => {
    const Real = Date;
    const day = 24 * 3600 * 1000;
    window.Date = class extends Real {
      constructor(...args) {
        if (args.length) super(...args);
        else super(Real.now() + day);
      }
      static now() {
        return Real.now() + day;
      }
    };
  });
});

/** The hub's own look at the clock is stopped, so that only what is tried here can notice the new day. */
const onlyThis = (page) => page.evaluate(() => window.__wallE.game.scene.getScene('Hub').time.removeAllEvents());

When('the {word} wakes up', async function (name) {
  const { page } = await this.device(name);
  await onlyThis(page);
  // What the other devices did has to be with the service by now.
  for (const device of this.devices.values()) await device.page.waitForNetworkIdle({ idleTime: 500 });
  this.syncedBeforeWaking = syncs(await this.device(name));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
});

When('{string} taps the wrapped {string} on the {word} with nothing else to notice the new day', async function (_tag, title, name) {
  const device = await this.device(name);
  await onlyThis(device.page);
  await device.tap(await present(device, title));
});

/** As on an iPad after a cold start: no sound until a finger has been on the screen. */
When('the next day comes on the {word}, and no sound can play before a finger', async function (name) {
  const device = await this.device(name);
  await device.page.evaluateOnNewDocument(() => {
    let touched = false;
    addEventListener('pointerdown', () => (touched = true), true);
    const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state');
    Object.defineProperty(BaseAudioContext.prototype, 'state', {
      configurable: true,
      get() {
        return touched ? real.get.call(this) : 'suspended';
      },
    });
  });
  await device.nextDay();
});

Then('{string} is still wrapped on the {word} some seconds later', async function (title, name) {
  const device = await this.device(name);
  await new Promise((done) => setTimeout(done, 7000));
  assert.ok(await present(device, title));
  assert.equal(await saidOpen(device), 0);
});

When('{string} taps {string} on the {word} and comes straight home', async function (_tag, title, name) {
  const device = await this.device(name);
  await device.tap(await device.shown('Hub', title));
  await device.shown('Make10', '1');
  assert.equal(await saidOpen(device), 0, 'A tap on a game starts it, and the paper stays on');
  await device.goHome();
});

const syncs = (device) => device.sent.filter((request) => request.startsWith('POST') && request.endsWith('/v1/sync')).length;

Then('the {word} has synced once since it woke', async function (name) {
  const device = await this.device(name);
  await device.page.waitForNetworkIdle({ idleTime: 1500 });
  assert.equal(syncs(device) - this.syncedBeforeWaking, 1);
});

Then('the hub of the {word} is drawn again and on the screen', async function (name) {
  const device = await this.device(name);
  await device.hub();
  assert.equal(await device.page.evaluate(() => window.__wallE.game.scene.isVisible('Hub')), true);
});
