// Steps for a new version that comes out while the game is open. Devices and
// players come from browser.mjs.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';

const NEWS = 'A new version is ready. Close the app and open it again.';

/** The foot of the parent page: which version this is, and the line under it. */
const foot = ({ page }) =>
  page.evaluate(() => ({
    version: document.querySelector('#parent .version').textContent,
    news: document.querySelector('#new-version').textContent,
  }));

Given('a parent has the parent page open on the {word}', async function (name) {
  const device = await this.device(name);
  await device.openParentPage();
  assert.deepEqual(await foot(device), { version: 'Version dev', news: '' });
});

When('a new version comes out, and both devices download it', async function () {
  const devices = [...this.devices.values()];
  assert.equal(devices.length, 2);
  for (const { page } of devices) {
    // Gone if the page reloads.
    await page.evaluate(() => (window.sameVisit = true));
    // The first version has to be in charge before a second one can take over.
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  }
  await this.game.release();
  for (const { page } of devices) {
    await page.evaluate(async () => {
      const tookOver = new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
      // A browser looks for a new version whenever the game opens. Asking here puts it in the middle of a level.
      await (await navigator.serviceWorker.ready).update();
      await tookOver;
    });
    // Time enough for a page that would reload.
    await page.waitForNetworkIdle({ idleTime: 1000 });
  }
});

Then('{string} is still in the same round on the {word}', async function (tag, name) {
  const { page } = await this.device(name);
  const now = await page.evaluate(() => {
    const game = window.__wallE.game.scene.getScene('Make10');
    return { sameVisit: window.sameVisit, playing: window.__wallE.game.scene.isActive('Make10'), blocks: game.round?.item.have };
  });
  assert.deepEqual(now, { sameVisit: true, playing: true, blocks: this.blocks });
});

Then(
  'the parent page open on the {word} shows the old version, and says that a new one is ready',
  async function (name) {
    const device = await this.device(name);
    await eventually(async () => assert.deepEqual(await foot(device), { version: 'Version dev', news: NEWS }));
    assert.equal(await device.page.evaluate(() => window.sameVisit), true);
  },
);

When('the game is closed and opened again on the {word}', async function (name) {
  await (await this.device(name)).reopenHub();
});

Then('the parent page on the {word} shows the new version, and says nothing more', async function (name) {
  const device = await this.device(name);
  await device.openParentPage();
  const commits = execFileSync('git', ['rev-list', '--count', 'HEAD'], { encoding: 'utf8' }).trim();
  const { version, news } = await foot(device);
  assert.match(version, new RegExp(`^Version 0\\.${commits} · \\d{1,2} [A-Z][a-z]{2} \\d{4}$`));
  assert.equal(news, '');
});
