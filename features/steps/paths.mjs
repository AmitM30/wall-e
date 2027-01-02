// Steps for the learning paths. Devices and players come from browser.mjs.

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { Then, When } from '@cucumber/cucumber';
import { CATALOG } from '../../src/core/catalog.ts';
import { eventually } from '../support/device.mjs';

/** The games marked "Next for you". A tile's pill stands above its name, and to the right of it. */
async function marked(device) {
  // The answer to a sync can redraw the hub once more.
  await device.page.waitForNetworkIdle({ idleTime: 300 });
  await device.hub();
  const texts = await device.texts('Hub');
  const pills = texts.filter((t) => t.text === 'Next for you');
  return texts
    .filter((t) => CATALOG.some((g) => g.title === t.text))
    .filter((g) => pills.some((p) => Math.abs(p.x - g.x - 71) < 20 && p.y < g.y && g.y - p.y < 80))
    .map((g) => g.text);
}

Then('{string} is marked "Next for you" on the {word}', async function (game, name) {
  const device = await this.device(name);
  await eventually(async () => assert.ok((await marked(device)).includes(game), `The mark should be on ${game}`));
});

Then('{string} is not marked on the {word}', async function (game, name) {
  const device = await this.device(name);
  await eventually(async () => assert.ok(!(await marked(device)).includes(game), `There should be no mark on ${game}`));
});

/** Writes stars for a game's levels into the device's storage, three to a level, as if earned here. */
When('{string} has {int} stars in {string} on the {word}', async function (tag, count, title, name) {
  const device = await this.device(name);
  // A request cut off by the reload would never count as over, and the network never as quiet.
  await device.page.waitForNetworkIdle({ idleTime: 300 });
  const game = CATALOG.find((g) => g.title === title);
  const levels = game.levels.slice(0, Math.ceil(count / 3)).map((l, i) => [l.key, Math.min(3, count - 3 * i)]);
  await device.keepLevelStars(tag, Object.fromEntries(levels));
  await device.reopenHub();
});

/** What a child's card lists as ideas: "Push: learned", path by path and in order. */
const ideasOn = (page) =>
  page.$$eval('.ideas section', (sections) =>
    sections.map((s) => [
      s.querySelector('h4').textContent,
      [...s.querySelectorAll('li')].map((li) => `${li.querySelector('span').textContent}: ${li.querySelector('em').textContent}`),
    ]),
  );

const IDEAS = {
  Numbers: ['Making 5', 'Making 6 to 9', 'Making 10', 'Take away', 'Making 20'],
  Physics: ['Push', 'Friction', 'Heavy and light', 'Slope and speed', 'Gravity', 'Force', 'Newtons', 'Net force and mass'],
};

/** Every idea in order, each "not met" but those said otherwise here. */
const expected = (states) =>
  Object.entries(IDEAS).map(([path, ideas]) => [path, ideas.map((idea) => `${idea}: ${states[idea] ?? 'not met'}`)]);

const AFTER = { 'Making 5': 'learned', Push: 'learned', Friction: 'practising' };

Then('the progress page lists the ideas in order, on the {word}', async function (name) {
  const { page } = await this.device(name);
  assert.deepEqual(await ideasOn(page), expected(AFTER));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'It should fit the screen');
  mkdirSync('scripts/shots', { recursive: true });
  await page.screenshot({ path: 'scripts/shots/bdd-progress-ideas.png', fullPage: true });
});

Then('the parent page on the {word} lists the ideas in order', async function (name) {
  const device = await this.device(name);
  await device.openParentPage();
  assert.deepEqual(await ideasOn(device.page), expected(AFTER));
  await device.closeParentPage();
});
