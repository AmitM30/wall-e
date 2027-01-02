import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const CHROME =
  process.env.CHROME ??
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ].find((p) => existsSync(p));

/** One Chrome serves every device; each device has its own context, so its own storage. */
export function startChrome() {
  if (!CHROME) throw new Error('Chrome not found. Set CHROME=/path/to/chrome');
  return puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    // Without a real audio output, sound runs the same on a machine that has no sound card.
    args: ['--no-sandbox', '--disable-3d-apis', '--disable-audio-output', '--no-proxy-server'],
  });
}

/** Retries until the assertion holds, and fails with its own message if it never does. */
export async function eventually(assertion, ms = 15_000) {
  const end = Date.now() + ms;
  for (;;) {
    try {
      return await assertion();
    } catch (e) {
      if (Date.now() > end) throw e;
    }
    await sleep(100);
  }
}

const SCREENS = {
  // The size the game is drawn at, so a place on the canvas is a place on the page.
  tablet: { width: 1024, height: 768 },
  laptop: { width: 1024, height: 768 },
  phone: { width: 390, height: 844, isMobile: true, hasTouch: true },
};

/** A tablet, laptop or phone in the family's hands: what a child or parent does, and what they see. */
export class Device {
  /** Requests made to the sync service since the device was switched on. */
  sent = [];
  /** How the sync service answered them. */
  answered = [];
  /** Errors nobody caught. Any at all is a bug. */
  crashes = [];

  static async switchOn(chrome, name, gameUrl, syncUrl) {
    const context = await chrome.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport(SCREENS[name]);
    // Without the room the page leaves at its top for a status bar, so that this stays true. The
    // smoke test checks that room.
    await page.evaluateOnNewDocument(() =>
      addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.setProperty('--below-status-bar', '0px');
        dispatchEvent(new Event('resize'));
      }),
    );
    page.setDefaultTimeout(15_000);
    const device = new Device(name, context, page, gameUrl, syncUrl);
    page.on('response', (r) => r.url().startsWith(syncUrl) && device.answered.push(r.status()));
    page.on('request', (r) => r.url().startsWith(syncUrl) && device.sent.push(`${r.method()} ${r.url()}`));
    page.on('pageerror', (e) => device.crashes.push(String(e)));
    // Written down instead of said: a test run has nobody to talk to. A recording does play, and is written down too.
    await page.evaluateOnNewDocument(() => {
      window.spoken = [];
      window.speechSynthesis.speak = (words) => {
        window.spoken.push(words.text);
        setTimeout(() => words.dispatchEvent(new Event('end')));
      };
      const recordings = new WeakSet();
      const { decodeAudioData } = BaseAudioContext.prototype;
      BaseAudioContext.prototype.decodeAudioData = async function (...args) {
        const buffer = await decodeAudioData.apply(this, args);
        recordings.add(buffer);
        return buffer;
      };
      const { start } = AudioBufferSourceNode.prototype;
      AudioBufferSourceNode.prototype.start = function (...args) {
        // Started while the sound is still locked, nobody hears it.
        if (recordings.has(this.buffer)) window.spoken.push(this.context.state === 'running' ? '(recording)' : '(silence)');
        return start.apply(this, args);
      };
    });
    return device;
  }

  constructor(name, context, page, gameUrl, syncUrl) {
    Object.assign(this, { name, context, page, gameUrl, syncUrl });
  }

  switchOff() {
    return this.context.close();
  }

  /** Opens the game, or any other page or file of the site. */
  open(path = '') {
    return this.page.goto(this.gameUrl + path, { waitUntil: 'load' });
  }

  /** The same time of day, one day later on the page's own clock, and the game opened again. */
  async nextDay() {
    if (!this.shiftsClock) {
      this.shiftsClock = true;
      await this.page.evaluateOnNewDocument(() => {
        const shift = Number(localStorage.getItem('test.clockShift') ?? 0);
        const Real = Date;
        window.Date = class extends Real {
          constructor(...args) {
            if (args.length) super(...args);
            else super(Real.now() + shift);
          }
          static now() {
            return Real.now() + shift;
          }
        };
      });
    }
    await this.page.evaluate(() => {
      localStorage.setItem('test.clockShift', String(Number(localStorage.getItem('test.clockShift') ?? 0) + 24 * 3600 * 1000));
    });
    return this.reopenHub();
  }

  /** Closes and opens the game again; an offline device can only do this from its own cache. */
  async reopenHub() {
    await this.page.reload({ waitUntil: 'load' });
    return this.hub();
  }

  async goOffline() {
    // The game can reopen offline once its service worker is in charge of the page.
    await this.page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await this.page.setOfflineMode(true);
  }

  goOnline() {
    return this.page.setOfflineMode(false);
  }

  /** Makes what is asked of the sync service wait, until the function this returns lets it through. */
  async holdBackSync() {
    const { page, syncUrl } = this;
    const waiting = [];
    const sort = (request) => (request.url().startsWith(syncUrl) ? waiting.push(request) : request.continue());
    await page.setRequestInterception(true);
    page.on('request', sort);
    return async () => {
      assert.ok(waiting.length > 0, `The ${this.name} should have asked the sync service for news`);
      page.off('request', sort);
      await Promise.all(waiting.map((request) => request.continue()));
      await page.setRequestInterception(false);
    };
  }

  /** Loses whatever is asked of the sync service, until the function this returns is called. */
  async cutOffSync() {
    const { page, syncUrl } = this;
    let lost = 0;
    const sort = (request) => {
      if (!request.url().startsWith(syncUrl)) return request.continue();
      // The question a browser asks first goes through, so that the sync itself is what fails.
      if (request.method() === 'OPTIONS') return request.continue();
      lost += 1;
      return request.abort('failed');
    };
    await page.setRequestInterception(true);
    page.on('request', sort);
    return async () => {
      await eventually(async () => assert.ok(lost > 0, `The ${this.name} should have tried to sync`));
      page.off('request', sort);
      await page.setRequestInterception(false);
    };
  }

  // ---- The canvas. Phaser draws it, so its text is read from the running scene.

  /** The text a scene shows now, each with its place; what is hidden is left out. Empty if that scene is not on screen. */
  texts(scene) {
    return this.page.evaluate((key) => {
      const scenes = window.__wallE?.game.scene;
      if (!scenes?.isActive(key)) return [];
      const collect = (objects, x0, y0) =>
        objects.flatMap((o) => {
          if (!o.visible) return [];
          if (o.type === 'Text') return [{ text: o.text, x: x0 + o.x, y: y0 + o.y }];
          return o.list ? collect(o.list, x0 + o.x, y0 + o.y) : [];
        });
      return collect(scenes.getScene(key).children.list, 0, 0);
    }, scene);
  }

  /** Waits for a line of text in a scene and returns it. */
  shown(scene, text) {
    return eventually(async () => {
      const all = await this.texts(scene);
      const found = all.find((t) => t.text === text);
      assert.ok(found, `The ${this.name} should show "${text}" in ${scene}, but shows: ${all.map((t) => t.text).join(' | ')}`);
      return found;
    });
  }

  async tap({ x, y }) {
    // Phaser takes new buttons into account on its next frame.
    await this.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await this.page.mouse.click(x, y);
  }

  /** Waits until the hub is fully drawn, and reads the badge: who is playing, their stars and rank. */
  hub() {
    return eventually(async () => {
      const texts = (await this.texts('Hub')).map((t) => t.text);
      const line = texts.findIndex((t) => /^\d+ {3}\D+$/.test(t));
      assert.ok(
        line > 0 && texts.some((t) => t.startsWith('Family stars')),
        `The ${this.name} should show the hub, but shows: ${texts.join(' | ')}`,
      );
      const [stars, rank] = texts[line].split('   ');
      return { tag: texts[line - 1], stars: Number(stars), rank };
    });
  }

  /** All the voice has said since the game was opened. A recording is in it as "(recording)". */
  spoken() {
    return this.page.evaluate(() => window.spoken);
  }

  /** Waits until the voice has said this, word for word. */
  hears(line) {
    return eventually(async () => {
      const spoken = await this.spoken();
      assert.ok(spoken.includes(line), `The ${this.name} should say "${line}", but said: ${spoken.join(' | ')}`);
    });
  }

  /** The badge patches a scene shows now: each with its name, its place, and whether it is earned or an outline. */
  badges(scene) {
    return this.page.evaluate((key) => {
      const all = (objects) => objects.flatMap((o) => [o, ...all(o.list ?? [])]);
      return all(window.__wallE.game.scene.getScene(key).children.list)
        .filter((o) => o.getData?.('earned') !== undefined)
        .map((o) => ({ name: o.list.find((part) => part.type === 'Text').text, earned: o.getData('earned'), x: o.x, y: o.y }));
    }, scene);
  }

  // ---- Players

  /** From the hub: opens the card of whoever is playing. */
  async openPlayerCard() {
    await this.tap(await this.shown('Hub', (await this.hub()).tag));
    await this.shown('Hub', 'Switch player');
  }

  async closePlayerCard() {
    await this.tap({ x: 898, y: 78 });
    await eventually(async () => assert.deepEqual(await this.badges('Hub'), [], 'The card should close'));
  }

  /** From the hub: back to "Who is playing?", through the player's card. */
  async switchPlayer() {
    await this.openPlayerCard();
    await this.tap(await this.shown('Hub', 'Switch player'));
  }

  /** Makes a player from the "New player" form, which a new device opens by itself. */
  async makePlayer(tag, age) {
    const { page } = this;
    await page.waitForSelector('#tag');
    await page.type('#tag', tag);
    await this.pickAge(age);
    await page.click('#create');
    assert.equal((await this.hub()).tag, tag);
  }

  /** On the form for a new player or an edit: one tap on an age. */
  pickAge(age) {
    return this.page.click(`button.age:nth-child(${age - 3})`);
  }

  /** From the hub: back to "Who is playing?" and on to the form. */
  async makeAnotherPlayer(tag, age) {
    await this.switchPlayer();
    await this.tapCard('New player');
    await this.makePlayer(tag, age);
  }

  /** From the hub and back to it: the tags on "Who is playing?". */
  async whoIsPlaying() {
    // A sync can redraw the hub once more.
    await this.page.waitForNetworkIdle({ idleTime: 300 });
    const { tag } = await this.hub();
    await this.switchPlayer();
    // The last card drawn.
    await this.shown('Profile', 'New player');
    // Under each tag are the rank and, on a line of their own, the stars.
    const texts = (await this.texts('Profile')).map((t) => t.text);
    const ranks = texts.filter((_, i) => texts[i + 1]?.startsWith('★'));
    const tags = texts.filter((t) => !ranks.includes(t) && !/^(Who is playing\?|New player|Version .*|★.*)$/.test(t));
    await this.tapCard(tag);
    await this.hub();
    return tags;
  }

  /** Taps a picture on "Who is playing?". Its name is written 104 pixels below it. */
  async tapCard(name) {
    const { x, y } = await this.shown('Profile', name);
    await this.tap({ x, y: y - 104 });
  }

  // ---- The parent page

  async openParentPage() {
    await this.hub();
    await this.tap({ x: 980, y: 44 });
    await this.passGate();
  }

  async passGate() {
    await this.page.waitForSelector('#gate');
    const question = await this.page.$eval('#parent p', (p) => p.textContent);
    const [a, b] = question.match(/\d+/g).map(Number);
    await this.page.type('#gate', String(a * b));
    await this.page.click('#go');
    await this.page.waitForSelector('#family-msg');
  }

  /** On the parent page: opens a player's form, changes what is given there, and taps "Save". */
  async editPlayer(tag, { tag: newTag, age, character }) {
    const { page } = this;
    await page.click(`button.edit[aria-label="Edit ${tag}"]`);
    await page.waitForSelector('#tag');
    if (newTag) {
      await page.$eval('#tag', (input) => input.select());
      await page.type('#tag', newTag);
    }
    if (age) await this.pickAge(age);
    if (character) await page.click(`.swatch[aria-label="${character}"]`);
    await page.click('#create');
  }

  /** On the parent page: makes a family code and returns it as the parent sees it. */
  async makeFamilyCode() {
    await this.page.click('#family-make');
    assert.equal(await this.familyAnswer(), 'This device is linked.');
    return this.page.$eval('#family-code', (e) => e.textContent);
  }

  /** On the parent page: types a code and returns what the page says about it. */
  async enterFamilyCode(code) {
    await this.page.type('#family-input', code);
    await this.page.click('#family-join');
    return this.familyAnswer();
  }

  familyAnswer() {
    return eventually(async () => {
      const answer = await this.page.$eval('#family-msg', (e) => e.textContent);
      assert.ok(answer && answer !== 'One moment...', `The parent page should answer, but says: "${answer}"`);
      return answer;
    });
  }

  /** On the parent page: writes a building's treat and moves on, which is what saves it. */
  async writeTreat(building, text) {
    await this.page.type(`input.treat[aria-label="Treat for ${building}"]`, text);
    await this.page.keyboard.press('Tab');
    await eventually(async () => assert.deepEqual(await this.treatFor(building), { text, state: 'wrapped' }));
  }

  /** On the parent page: a building's treat and where it stands. */
  treatFor(building) {
    return this.page.$eval(`input.treat[aria-label="Treat for ${building}"]`, (input) => ({
      text: input.value,
      state: input.closest('tr').lastElementChild.textContent.trim(),
    }));
  }

  /** On the parent page: taps something that asks first, and returns the box: its words, and the button in focus. */
  async askedAfter(button) {
    await this.page.click(button);
    await this.page.waitForSelector('#parent dialog[open]');
    return this.page.$eval('#parent dialog', (box) => ({
      text: box.innerText,
      focus: document.activeElement.textContent,
    }));
  }

  /** On the parent page: switches the sound effects or the voice off. */
  async switchSoundOff(button) {
    await this.page.click(button);
    await eventually(async () => assert.match(await this.page.$eval(button, (e) => e.textContent), /: off$/));
  }

  /**
   * Closing it redraws the screen underneath. Waits for that: for a few milliseconds
   * the old screen is still there to be read, and a tap on it is lost.
   */
  async closeParentPage() {
    const old = await this.page.evaluateHandle(() => window.__wallE.game.scene.getScenes(true)[0].children.list[0]);
    await this.page.click('#back');
    await this.page.waitForFunction((drawn) => !drawn.scene, {}, old);
  }

  // ---- Playing

  /** From the hub: starts Make 10's first level, and returns how many blocks are in the tank when the child may move. */
  async startMake10() {
    await this.tap(await this.shown('Hub', 'Make 10'));
    await this.tap(await this.shown('Make10', '1'));
    return (await this.make10Round()).have;
  }

  /** In a Make 10 level: waits until the child may move, and returns what is on screen. */
  make10Round() {
    return eventually(async () => {
      const round = await this.page.evaluate(() => {
        const game = window.__wallE.game.scene.getScene('Make10');
        if (game.busy) return null;
        const { have, need, target } = game.round.item;
        const stacks = game.stacks.map((s) => ({ n: s.n, x: s.homeX, y: s.homeY }));
        const images = game.rocket.list.filter((o) => o.type === 'Image');
        const full = images.filter((o) => o.texture.key === 'block-fuel').length;
        return { have, need, target, places: images.length, full, stacks, launches: game.launches };
      });
      assert.ok(round, 'The rocket should arrive');
      return round;
    });
  }

  /** Drags one of the offered stacks to the rocket: the one that fits, or one that does not. */
  async dragStack(fits = true) {
    const { need, stacks } = await this.make10Round();
    const { x, y } = stacks.find((s) => (s.n === need) === fits);
    await sleep(500); // The stacks pop in.
    await this.page.mouse.move(x, y);
    await this.page.mouse.down();
    await this.page.mouse.move(600, 500, { steps: 6 });
    await this.page.mouse.move(300, 480, { steps: 8 });
    await this.page.mouse.up();
  }

  /**
   * In a Make 10 level: plays it to its stars, and returns the rockets that came. The first
   * try of the first `misses` launches is wrong.
   */
  async finishMake10Level(misses = 0) {
    const rockets = [];
    for (;;) {
      const launches = rockets.length;
      const round = await this.make10Round();
      assert.equal(round.launches, launches, 'Each drag should count once');
      if (launches < misses) {
        await this.dragStack(false);
        await this.make10Round();
      }
      await this.dragStack();
      rockets.push(round);
      const done = await eventually(async () => {
        const game = await this.page.evaluate(() => {
          const s = window.__wallE.game.scene.getScene('Make10');
          return { launches: s.launches, busy: s.busy, tick: s.children.list.some((o) => o.list?.[1]?.text === '\u2713') };
        });
        assert.ok(game.tick || (game.launches === launches + 1 && !game.busy), 'The rocket should launch');
        return game.tick;
      });
      if (done) return rockets;
    }
  }

  /** The stops of a game's level path, by the number written on them: whether each pulses, and can be tapped. */
  pathStops(scene = 'Make10') {
    return this.page.evaluate((key) => {
      const s = window.__wallE.game.scene.getScene(key);
      const path = s.children.getByName('path');
      const stops = path?.list.filter((o) => o.name.startsWith('stop-')) ?? [];
      return stops.map((o) => ({ level: o.list[1].text, pulses: s.tweens.getTweensOf(o).length > 0, open: Boolean(o.input?.enabled) }));
    }, scene);
  }

  // ---- Push and Roll

  /** In a Push and Roll level: waits until the cart can be pulled, and returns what is on screen. */
  pushRound() {
    return eventually(async () => {
      const round = await this.page.evaluate(() => {
        const game = window.__wallE.game.scene.getScene('PushRoll');
        if (game.phase !== 'ready') return null;
        const pad = game.pads[game.padIndex];
        return { pad: game.padIndex, tries: game.tries, distance: pad.distance, right: game.solutions() };
      });
      assert.ok(round, 'The cart should be ready');
      return round;
    }, 30_000);
  }

  /** Pulls the cart back by so many clicks and lets go. Returns where it came to rest, in posts. */
  async pullCart(clicks) {
    await this.pushRound();
    // Taken hold of where it stands, at the start line.
    await this.page.mouse.move(250, 535);
    await this.page.mouse.down();
    await this.page.mouse.move(250 - clicks * 15.9, 535, { steps: 10 });
    await this.page.mouse.up();
    return eventually(async () => {
      const at = await this.page.evaluate(() => {
        const game = window.__wallE.game.scene.getScene('PushRoll');
        return game.phase === 'rolling' || game.phase === 'ready' ? null : game.cart.x;
      });
      assert.notEqual(at, null, 'The cart should come to rest');
      return at;
    }, 30_000);
  }

  /** From the hub: flies Lunar Lander's first mission to a soft landing. */
  async landMission1() {
    await this.tap(await this.shown('Hub', 'Lunar Lander'));
    await this.shown('Lander', 'Lunar Lander');
    await this.tap(await this.shown('Lander', '1'));
    await this.tap(await this.shown('Lander', 'Launch'));
    // A "brake late" pilot on the same switch the child's finger holds. The lander reads
    // that switch at every physics step, so answering there lands softly even on a machine
    // that draws only a few frames a second. Extra flight time per frame keeps it short.
    await this.page.evaluate(() => {
      const lander = window.__wallE.game.scene.getScene('Lander');
      Object.defineProperty(lander, 'wantBurn', {
        configurable: true,
        set() {},
        get() {
          const { thrust, mass, g } = lander.mission;
          const fall = -lander.s.v;
          return fall > 0.7 && (fall * fall - 0.49) / (2 * (thrust / mass - g)) >= lander.s.h - 0.4;
        },
      });
      const hurry = setInterval(() => {
        if (lander.phase === 'flying') lander.acc += 0.2;
        if (lander.phase !== 'landing' && lander.phase !== 'debrief') return;
        clearInterval(hurry);
        // Hand the switch back, so that the next flight is the child's own.
        Object.defineProperty(lander, 'wantBurn', { value: false, writable: true, configurable: true, enumerable: true });
      }, 50);
    });
    await eventually(async () => {
      const phase = await this.page.evaluate(() => window.__wallE.game.scene.getScene('Lander').phase);
      assert.equal(phase, 'debrief', 'The flight should end');
    }, 30_000);
    await this.shown('Lander', 'Soft landing');
  }

  /** From a game: the round button with the little house. */
  async goHome() {
    await this.tap({ x: 48, y: 48 });
    await this.hub();
  }

  // ---- What is really kept on the device

  /** Every row of one IndexedDB table, read without the game's own code in between. */
  saved(table) {
    return this.page.evaluate(
      (name) =>
        new Promise((resolve, reject) => {
          const opening = indexedDB.open('wall-e');
          opening.onerror = () => reject(opening.error);
          opening.onsuccess = () => {
            const db = opening.result;
            const rows = db.transaction(name).objectStore(name).getAll();
            rows.onerror = () => reject(rows.error);
            rows.onsuccess = () => {
              db.close();
              resolve(rows.result);
            };
          };
        }),
      table,
    );
  }

  /** Writes a skill state into storage, as if the child had practised it here. */
  keepSkill(skill) {
    return this.page.evaluate(
      (row) =>
        new Promise((resolve, reject) => {
          const opening = indexedDB.open('wall-e');
          opening.onerror = () => reject(opening.error);
          opening.onsuccess = () => {
            const db = opening.result;
            const writing = db.transaction('skills', 'readwrite');
            writing.objectStore('skills').put(row);
            writing.onerror = () => reject(writing.error);
            writing.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
      skill,
    );
  }

  /** Writes this many stars into storage for a child, as if earned here, three to a level. */
  keepStars(tag, count) {
    const levels = Array.from({ length: Math.ceil(count / 3) }, (_, i) => [`kept:${i}`, Math.min(3, count - 3 * i)]);
    return this.keepLevelStars(tag, Object.fromEntries(levels));
  }

  /** Adds these stars, by level, to what storage holds for a child. */
  async keepLevelStars(tag, stars) {
    const { id } = (await this.saved('kv')).find((row) => row.key === 'profiles').value.find((p) => p.tag === tag);
    const had = (await this.saved('kv')).find((row) => row.key === `stars.${id}`)?.value;
    await this.page.evaluate(
      (row) =>
        new Promise((resolve, reject) => {
          const opening = indexedDB.open('wall-e');
          opening.onerror = () => reject(opening.error);
          opening.onsuccess = () => {
            const db = opening.result;
            const writing = db.transaction('kv', 'readwrite');
            writing.objectStore('kv').put(row);
            writing.onerror = () => reject(writing.error);
            writing.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
      { key: `stars.${id}`, value: { ...had, ...stars } },
    );
  }

  /** A child's stars, added up from what this device has kept. */
  async starsOf(tag) {
    const kv = new Map((await this.saved('kv')).map((row) => [row.key, row.value]));
    const { id } = kv.get('profiles').find((p) => p.tag === tag && !p.mergedInto);
    return Object.values(kv.get(`stars.${id}`) ?? {}).reduce((a, b) => a + b, 0);
  }
}
