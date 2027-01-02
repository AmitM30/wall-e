// End-to-end smoke test: plays one round of each game in headless Chrome.
// Usage: npm run build && npm run smoke
// Set CHROME to your Chrome binary if it is not found automatically.
// Set SMOKE_PORT to run it in two folders at the same time.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const PORT = Number(process.env.SMOKE_PORT ?? 4179);
const URL = `http://localhost:${PORT}/`;
const SHOTS = 'scripts/shots';
const chrome =
  process.env.CHROME ??
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ].find((p) => existsSync(p));
if (!chrome) throw new Error('Chrome not found. Set CHROME=/path/to/chrome');

mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Otherwise this would quietly test whatever is already served there, such as another folder's build.
if (await fetch(URL).catch(() => null)) throw new Error(`Something else answers on port ${PORT}. Set SMOKE_PORT to a free one.`);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
let browser;
const errors = [];

function check(cond, label) {
  if (!cond) throw new Error(`FAILED: ${label}`);
  console.log(`ok  ${label}`);
}

/** Moon Hopper, played by touch, with a player of five on a device of its own. */
async function moonHopper() {
  const device = await browser.createBrowserContext();
  const page = await device.newPage();
  await page.setViewport({ width: 1024, height: 768, hasTouch: true });
  page.on('pageerror', (e) => errors.push(String(e)));
  // Phaser tries to stop a touch the system takes back, which Chrome notes as an error. Nothing is wrong by it.
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('cancel a touchcancel') && errors.push(m.text()));
  await page.evaluateOnNewDocument(() => {
    window.spoken = [];
    // A voice that takes as long over a number as a real one, and notes a number that is cut off.
    window.cut = [];
    let speaking = null;
    window.speechSynthesis.speak = (words) => {
      window.spoken.push(words.text);
      const number = /^\d+\.$/.test(words.text);
      const over = () => {
        speaking = null;
        words.dispatchEvent(new Event('end'));
      };
      speaking = { number, text: words.text, timer: setTimeout(over, number ? 650 : 900) };
    };
    window.speechSynthesis.cancel = () => {
      if (!speaking) return;
      clearTimeout(speaking.timer);
      if (speaking.number) window.cut.push(speaking.text);
      speaking = null;
    };
    BaseAudioContext.prototype.decodeAudioData = () => Promise.reject(new Error('No recordings in this test'));
  });
  const S = `window.__wallE.game.scene.getScene('MoonHopper')`;
  const waitFor = async (expr, label) => {
    await page.waitForFunction(expr, { timeout: 40000 }).catch(() => {
      throw new Error(`FAILED (timeout): ${label}`);
    });
    console.log(`ok  ${label}`);
  };
  const shot = (name) => page.screenshot({ path: `${SHOTS}/moon-${name}.png` });
  const read = (expr) => page.evaluate(expr);
  const ready = (label) => waitFor(`${S}.phase === 'ready'`, label);
  const question = () => read(`${S}.question`);
  const tileX = (n) => read(`${S}.children.getByName('tile-${n}').x`);
  const tapTile = async (n) => page.touchscreen.tap(await tileX(n), 590);
  const marks = () => read(`${S}.children.list.filter((o) => o.name.startsWith('mark-') && o.getData('done')).length`);
  const lit = () => read(`${S}.children.list.filter((o) => o.name.startsWith('tile-') && o.getByName('glow')).map((o) => Number(o.name.slice(5)))`);
  const said = () => read(`window.spoken.join(' ')`);
  /** A tile that is neither the right one nor the astronaut's. */
  const wrong = async () => {
    const { answer } = await question();
    const at = await read(`${S}.at`);
    return [answer + 2, answer - 2, answer + 1, answer - 1].find((n) => n >= 0 && n <= 10 && n !== at);
  };
  const stars = () =>
    read(`window.__wallE.store.get('profiles', []).then(([p]) => window.__wallE.store.get('stars.' + p.id, {}))`);
  /** Wins turns until \`upTo\` of them are won. */
  const win = async (upTo) => {
    while ((await marks()) < upTo) {
      await ready('the next turn is asked');
      const { key, answer } = await question();
      const won = await marks();
      await tapTile(answer);
      await waitFor(
        `${S}.phase === 'end' || (${S}.question.key !== '${key}') || ${S}.children.getByName('mark-${won + 1}').getData('done')`,
        `${key}: hops to ${answer}`,
      );
    }
  };
  const open = async (level) => {
    await read(`${S}.scene.restart()`);
    await waitFor(`${S}.children?.getByName('path') != null`, 'back on the level path');
    await sleep(300);
    const at = await read(`(({ x, y }) => [x, y])(${S}.children.getByName('path').getByName('stop-${level}'))`);
    await page.touchscreen.tap(...at);
    await ready(`level ${level} starts`);
    await sleep(500);
    await shot(`${level}-ask`);
  };

  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('#tag');
  await page.type('#tag', 'Nova');
  await page.click('button.age:nth-child(2)');
  await page.click('#create');
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'a player of 5 reaches the hub');
  await sleep(900);
  await shot('hub');
  await tapGame(page, 'Moon Hopper');
  await waitFor(`${S}.children?.getByName('path') != null`, 'the level path of Moon Hopper');
  await sleep(300);
  await shot('path');

  await open(1);
  check(/Hop to \d+\.$/.test(await said()), 'the voice says which tile to hop to');
  await waitFor(`${S}.children.getByName('finger') != null`, 'a child new to it is shown the touch');
  check(
    (await read(`${S}.children.getByName('finger').x`)) === (await tileX((await question()).answer)),
    'by a finger that comes down on the tile, not one that drags from the astronaut',
  );
  await sleep(800);
  await shot('1-finger');
  // Slid off the road, nothing happens; nor when the system takes the touch away.
  const cdp = await page.createCDPSession();
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  await touch('touchStart', await tileX(3), 590);
  await touch('touchMove', await tileX(6), 590);
  await sleep(100);
  await shot('1-finger-down');
  await touch('touchMove', await tileX(6), 250);
  await touch('touchEnd');
  await touch('touchStart', await tileX(4), 590);
  await touch('touchCancel');
  await sleep(300);
  check((await read(`${S}.phase + ${S}.tries + ',' + ${S}.at`)) === 'ready0,0', 'a finger that slid away, or a touch taken back, hops nowhere');

  const first = (await question()).answer;
  await tapTile(first);
  await sleep(850);
  await shot('1-hopping');
  await waitFor(`${S}.at === ${first}`, 'the astronaut hops to the tile asked for');
  await waitFor(`${S}.children.getByName('mark-1').getData('done')`, 'and a mark is filled');
  await shot('1-arrived');

  await waitFor(`${S}.asked.length === 2 && ${S}.phase === 'ready'`, 'the next number is asked');
  const from = await read(`${S}.at`);
  const miss = await wrong();
  await tapTile(miss);
  await waitFor(`${S}.at === ${miss}`, 'a wrong tile is hopped to as well');
  await sleep(300);
  await shot('1-wrong');
  await ready('and hopped back from');
  check((await read(`${S}.at`)) === from && (await lit()).length === 0, 'to where it started, and no tile glows yet');
  await tapTile(miss);
  await waitFor(`${S}.phase === 'help'`, 'after a second miss the tiles are counted');
  await sleep(2600);
  // What is over the tiles is what has been said: the last number shown is the last number heard.
  check(
    await read(`String(${S}.counts.at(-1).text) + '.' === window.spoken.at(-1)`),
    'each number shows as it is said',
  );
  await shot('1-counting');
  await ready('and then the child has another go');
  check((await lit()).join() === String((await question()).answer), 'with the right tile glowing');
  await sleep(500);
  await shot('1-glow');
  const task = `Hop to ${(await question()).answer}.`;
  /** The gold of the right tile, which the light's rim is no stand-in for. */
  const gold = async () => read(`${S}.children.getByName('tile-${(await question()).answer}').getByName('lit').visible`);
  check(await gold(), 'and gold');
  await read('window.spoken.length = 0');
  await page.touchscreen.tap(await tileX(from), 430);
  check((await said()) === task && (await lit()).length === 1, 'a tap on the astronaut says the task again, and the light stays');
  check(await gold(), 'gold and all');
  check((await read('window.cut.join()')) === '', 'no number of a count has been cut off');

  await win(6);
  check((await stars())['moon-hopper:1'] === 2, 'one turn missed of six is 2 stars, saved as the last is won');
  await waitFor(`${S}.phase === 'end'`, 'level 1 ends');
  await sleep(2600);
  await shot('1-stars');
  check((await said()).includes('Moon hopper.'), 'and names the new badge');

  await read(`window.__wallE.store.get('profiles', []).then(([p]) => window.__wallE.store.set('stars.' + p.id, { 'moon-hopper:1': 2, 'moon-hopper:2': 2, 'moon-hopper:3': 2, 'moon-hopper:4': 2 }))`);
  await open(2);
  check((await read(`${S}.tiles.filter((t) => t.dusty).length`)) === 4, 'level 2 lays dust over four numbers');
  await win(2);
  await ready('level 2: before or after');
  await sleep(400);
  await shot('2-third');

  // How long a miss keeps a child waiting, 7 tiles out: the first, and the second and third with the count.
  await open(1);
  let out;
  for (;;) {
    const at = await read(`${S}.at`);
    const { answer } = await question();
    out = [at + 7, at - 7].find((n) => n >= 0 && n <= 10 && n !== answer);
    if (out !== undefined) break;
    const won = await marks();
    await tapTile(answer);
    await waitFor(`${S}.asked.length === ${won + 2} && ${S}.phase === 'ready'`, 'a turn with room for a far miss');
  }
  for (const miss of ['first', 'second', 'third']) {
    const began = Date.now();
    await tapTile(out);
    await waitFor(`${S}.phase !== 'ready'`, `the ${miss} miss, 7 tiles out`);
    await ready('and the child may go on');
    check(Date.now() - began < 8500, `after ${Date.now() - began} ms`);
  }

  // A child who counts the tile they stand on taps it for "1 more".
  await open(3);
  const own = await read(`${S}.at`);
  await tapTile(own);
  await sleep(200);
  check((await read(`${S}.phase`)) === 'ready', 'a tap on the own tile says the task again');
  await tapTile(own);
  await waitFor(`${S}.phase === 'help'`, 'the second one shows how to count');
  await ready('and then the child goes on');
  check((await read(`${S}.tries`)) === 0 && (await lit()).length === 1, 'with no miss, and the right tile glowing');
  // A drag from the astronaut down to a tile is a press on it: a palm that lands after does not block it.
  const goal = (await question()).answer;
  const marked = await marks();
  await touch('touchStart', await tileX(own), 440);
  await touch('touchMove', await tileX(goal), 590);
  const [gx, px] = [await tileX(goal), await tileX(goal > 5 ? 0 : 10)];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gx, y: 590, id: 0 }, { x: px, y: 640, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: gx, y: 590, id: 0 }] });
  await waitFor(`${S}.children.getByName('mark-${marked + 1}').getData('done')`, 'dragged from the astronaut, with a palm after, it still hops');
  await touch('touchEnd');
  check((await read('window.cut.join()')) === '', 'and the last number of the count was heard');

  for (const level of [3, 4]) {
    await open(level);
    const q = await question();
    check((await read(`${S}.at`)) === q.from, `level ${level}: the astronaut stands where the count starts`);
    await tapTile(q.answer);
    await waitFor(`${S}.children.getByName('mark-1').getData('done')`, `level ${level}: counted and landed`);
    await sleep(300);
    await shot(`${level}-sentence`);
    const sentence = level === 3 ? `${q.from} and ${q.hops} make ${q.answer}.` : `${q.from} take away ${q.hops} leaves ${q.answer}.`;
    check((await said()).endsWith(sentence), `and says "${sentence}"`);
  }

  await open(5);
  check((await read(`${S}.road.last`)) === 20, 'level 5 goes to 20');
  await touch('touchStart', await tileX(13), 590);
  await sleep(100);
  check(await read(`${S}.peek.visible && ${S}.peek.text === '13' && ${S}.peek.y < 400`), 'the number under a finger shows large above it');
  await shot('5-finger-down');
  await touch('touchCancel');
  await read('window.spoken.length = 0');
  await page.touchscreen.tap((await read(`${S}.astro.c.x`)) + 30, 490);
  check((await read(`${S}.phase`)) === 'ready' && (await said()).startsWith('You are on'), 'a touch on the boots says the task again');
  // A wrong tile far away is not hopped to.
  const end = (await read(`${S}.at`)) > 10 ? 0 : 20;
  const began = Date.now();
  const far2 = end === (await question()).answer ? end + (end ? -1 : 1) : end;
  await read('window.spoken.length = 0');
  await tapTile(far2);
  await waitFor(`${S}.phase !== 'ready'`, 'a miss far away');
  await ready('is soon over');
  check(Date.now() - began < 8500, `in ${Date.now() - began} ms`);
  check((await said()).startsWith(`${far2}.`), 'one glide there, and the number it went to');
  const far = (await question()).answer;
  await tapTile(far);
  await sleep(1000);
  await shot('5-hopping');
  await win(5);
  await ready('level 5: the last turn');
  await tapTile((await question()).answer);
  await sleep(100);
  await page.mouse.click(48, 48);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'home in the middle of the last hop');
  check((await stars())['moon-hopper:5'] === 2, 'and the stars are kept');
  await device.close();
}

/** Every text the hub shows, with where it stands on the screen. */
const hubTexts = (page) =>
  page.evaluate(() => {
    const collect = (objects, x0, y0) =>
      objects.flatMap((o) => (o.visible ? (o.type === 'Text' ? [{ text: o.text, x: x0 + o.x, y: y0 + o.y }] : collect(o.list ?? [], x0 + o.x, y0 + o.y)) : []));
    return collect(window.__wallE.game.scene.getScene('Hub').children.list, 0, 0);
  });

/** Taps a game on the hub, by its name. */
async function tapGame(page, title) {
  const at = (await hubTexts(page)).find((t) => t.text === title);
  check(at, `the hub shows ${title}`);
  await page.mouse.click(at.x + 20, at.y);
}

/** The games marked "Next for you": the pill stands above and to the right of a tile's name. */
async function marked(page) {
  const texts = await hubTexts(page);
  const pills = texts.filter((t) => t.text === 'Next for you');
  return texts
    .filter((t) => ['Make 10', 'Moon Hopper', 'Push and Roll', 'Lunar Lander'].includes(t.text))
    .filter((g) => pills.some((p) => Math.abs(p.x - g.x - 71) < 20 && p.y < g.y && g.y - p.y < 80))
    .map((g) => g.text)
    .join(', ');
}

/** The learning paths, on a device of their own: a new child, one halfway and one with every star. */
async function learningPaths() {
  const device = await browser.createBrowserContext();
  const page = await device.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('#tag');
  await page.type('#tag', 'Pip');
  await page.click('button.age:nth-child(5)');
  await page.click('#create');
  const hub = () => page.waitForFunction(`window.__wallE.game.scene.isActive('Hub')`);
  await hub();
  await sleep(900);
  check((await marked(page)) === 'Make 10, Push and Roll', 'a new child of 8 has one next game on each path');
  await page.screenshot({ path: `${SHOTS}/30-hub-new-child.png` });
  /** Gives every level of these games so many stars, and draws the hub again. */
  const give = async (games) => {
    await page.evaluate(async (games) => {
      const levels = { make10: [1, 2, 3, 4, 5, 6, 7, 8, 9], 'moon-hopper': [1, 2, 3, 4, 5], 'push-roll': [1, 2, 3, 4, 5], lander: [1, 2, 3, 4, 5, 6, 7, 8, 9] };
      const st = window.__wallE.store;
      const [p] = await st.get('profiles', []);
      await st.set('stars.' + p.id, Object.fromEntries(Object.entries(games).flatMap(([g, n]) => levels[g].map((l) => [`${g}:${l}`, n]))));
      window.__wallE.game.scene.getScene('Hub').scene.restart();
    }, games);
    await sleep(900);
  };
  await give({ make10: 1, 'push-roll': 2 });
  check((await marked(page)) === 'Make 10, Lunar Lander', 'two thirds of Push and Roll marks the lander');
  await page.screenshot({ path: `${SHOTS}/31-hub-halfway.png` });

  await page.mouse.click(980, 44);
  await page.waitForSelector('#gate');
  const [a, b] = (await page.$eval('#parent p', (p) => p.textContent)).match(/\d+/g).map(Number);
  await page.type('#gate', String(a * b));
  await page.click('#go');
  await page.waitForSelector('#parent .ideas');
  const ideas = await page.$$eval('#parent .ideas li', (all) => all.map((li) => `${li.querySelector('span').textContent}: ${li.querySelector('em').textContent}`));
  check(ideas.length === 17 && ideas[0] === 'Making 5: practising' && ideas[5] === 'Number order: not met' && ideas[9] === 'Push: learned' && ideas[13] === 'Gravity: not met', 'the parent page lists the ideas in order, each with its state');
  await page.$eval('#parent .ideas', (e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${SHOTS}/33-parent-ideas.png` });
  await page.click('#back');
  await hub();

  await give({ make10: 3, 'moon-hopper': 3, 'push-roll': 3, lander: 3 });
  check((await marked(page)) === '', 'with every star nothing is marked');
  await page.screenshot({ path: `${SHOTS}/32-hub-everything.png` });
  await device.close();
}

/** Push and Roll, with a player of its own on a device of its own, so that nothing above is changed by it. */
async function pushAndRoll() {
  const device = await browser.createBrowserContext();
  const page = await device.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const S = `window.__wallE.game.scene.getScene('PushRoll')`;
  const waitFor = async (expr, label) => {
    await page.waitForFunction(expr, { timeout: 30000 }).catch(() => {
      throw new Error(`FAILED (timeout): ${label}`);
    });
    console.log(`ok  ${label}`);
  };
  const ready = (label) => waitFor(`${S}.phase === 'ready'`, label);
  const path = () => waitFor(`${S}.children?.getByName('path') != null`, 'the level path of Push and Roll');
  const tapStop = async (n) => {
    const at = await page.evaluate(`(({ x, y }) => [x, y])(${S}.children.getByName('path').getByName('stop-${n}'))`);
    await page.mouse.click(...at);
  };
  /** Drags the cart back along its rail, or up the ramp, by so many clicks. */
  const pull = async (clicks, letGo = true) => {
    const up = await page.evaluate(`${S}.level.start === 'ramp' ? 15 : 0`);
    await page.mouse.move(250, 535);
    await page.mouse.down();
    await page.mouse.move(250 - clicks * 15.9, 535 - clicks * up, { steps: 10 });
    check((await page.evaluate(`${S}.clicks`)) === clicks, `a drag pulls the cart ${clicks} clicks`);
    if (letGo) {
      await page.mouse.up();
      await waitFor(`!['ready', 'rolling'].includes(${S}.phase)`, 'and the cart rolls to a stop');
    }
  };
  const right = () => page.evaluate(`${S}.solutions()[0]`);
  const ghost = () => page.evaluate(`${S}.children.getByName('ghost')?.list.filter((o) => o.type === 'Text').map((o) => o.text)`);

  // Counts the sounds that loop, and have not been told to stop: the rumble of the cart.
  await page.evaluateOnNewDocument(() => {
    const make = AudioContext.prototype.createBufferSource;
    window.loops = [];
    AudioContext.prototype.createBufferSource = function () {
      const src = make.call(this);
      const stop = src.stop.bind(src);
      src.stop = (at) => {
        src.off = true;
        stop(at);
      };
      window.loops.push(src);
      return src;
    };
  });
  const rumbling = `window.loops.filter((s) => s.loop && !s.off).length`;
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('#tag');
  await page.type('#tag', 'Pip');
  await page.click('button.age:nth-child(5)');
  await page.click('#create');
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'a player of 8 reaches the hub');
  await sleep(900);
  await page.screenshot({ path: `${SHOTS}/push-hub-age-8.png` });
  await tapGame(page, 'Push and Roll');
  await path();
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/push-path.png` });
  await tapStop(1);
  await ready('level 1 starts');
  await sleep(2700);
  await page.screenshot({ path: `${SHOTS}/push-1-rest.png` });
  // A tap is not a pull, and a press away from the cart's side does nothing.
  await page.mouse.click(200, 500);
  await page.mouse.move(600, 500);
  await page.mouse.down();
  await page.mouse.move(400, 500, { steps: 5 });
  await page.mouse.up();
  check((await page.evaluate(`${S}.phase + ${S}.tries`)) === 'ready0', 'a tap, and a drag on the right side, launch nothing');
  await pull((await right()) - 2);
  await ready('a cart that stops short rolls back by itself');
  check(await ghost(), 'and leaves a ghost mark where it stopped');
  await sleep(200);
  await page.screenshot({ path: `${SHOTS}/push-1-ghost.png` });
  await pull(12, false);
  await page.screenshot({ path: `${SHOTS}/push-1-full-pull.png` });
  await page.mouse.up();
  await waitFor(`${S}.children.getByName('puff') != null`, 'letting go puffs air out of the pusher');
  await sleep(120);
  await page.screenshot({ path: `${SHOTS}/push-1-puff.png` });
  await waitFor(`${S}.cart.x > 1 && ${rumbling} === 1`, 'the rolling cart rumbles');
  check(
    (await page.evaluate(`(window.__wallE.game.events.emit('hidden'), ${rumbling})`)) === 0,
    'a hidden game stops the rumble',
  );
  await waitFor(`${rumbling} === 1`, 'and the next frame brings it back');
  await waitFor(`${S}.phase === 'stopped'`, 'the cart stops');
  check(
    await page.evaluate(`${S}.mark.visible && Math.abs(${S}.mark.x - ${S}.art.c.x) < 1`),
    'with the small triangle under its middle',
  );
  await page.screenshot({ path: `${SHOTS}/push-1-past.png` });
  await ready('too strong a push rolls past, and the cart comes back');
  for (let pad = 0; pad < 3; pad++) {
    await waitFor(`${S}.phase === 'ready' && ${S}.padIndex === ${pad}`, `pad ${pad + 1} is ready`);
    await pull(await right());
    check((await page.evaluate(`${S}.phase`)) === 'landed', `and stands on pad ${pad + 1}`);
    if (pad === 0) {
      await sleep(800);
      await page.screenshot({ path: `${SHOTS}/push-1-landed.png` });
      check((await page.evaluate(`${S}.pips.getData('stars').join()`)) === '2', 'the mark at the top shows the 2 stars of that pad');
    }
  }
  await waitFor(`${S}.children.list.some((o) => o.list?.[1]?.text === '\\u2713' && o.alpha === 1)`, 'three pads end the level');
  await sleep(1200);
  await page.screenshot({ path: `${SHOTS}/push-1-stars.png` });
  const kept = () =>
    page.evaluate(async () => {
      const st = window.__wallE.store;
      const [p] = await st.get('profiles', []);
      return st.get('stars.' + p.id, {});
    });
  check((await kept())['push-roll:1'] === 3, 'the middle of 2, 3 and 3 stars is 3');

  // Every level open, to see each at rest.
  await page.evaluate(async () => {
    const st = window.__wallE.store;
    const [p] = await st.get('profiles', []);
    await st.set('stars.' + p.id, { 'push-roll:1': 3, 'push-roll:2': 1, 'push-roll:3': 1, 'push-roll:4': 1 });
  });
  const open = async (level) => {
    await page.evaluate(`${S}.scene.restart()`);
    await path();
    await sleep(300);
    await tapStop(level);
    await ready(`level ${level} starts`);
    await sleep(900);
    await page.screenshot({ path: `${SHOTS}/push-${level}-rest.png` });
  };
  await open(2);
  await pull(12);
  const emitters = await page.evaluate(`${S}.children.list.filter((o) => o.type === 'ParticleEmitter').length`);
  check(emitters <= 2, `grit comes from one emitter for each colour, not one a frame: ${emitters}`);
  await waitFor(`${S}.cart.bale`, 'on ice the strongest push ends in the soft bale');
  await sleep(200);
  await page.screenshot({ path: `${SHOTS}/push-2-bale.png` });
  await ready('and the cart comes back from it');
  for (const level of [3, 5]) await open(level);
  await pull((await right()) - 2);
  await ready('level 5: short of the pad');
  await page.screenshot({ path: `${SHOTS}/push-5-ghost.png` });
  await open(4);
  await pull((await right()) - 1);
  await ready('level 4: a lower start stops short');
  check(/^\d+ m$/.test((await ghost()).join()), `its ghost says how far, in metres: ${await ghost()}`);
  await page.screenshot({ path: `${SHOTS}/push-4-ghost.png` });
  for (let pad = 0; pad < 3; pad++) {
    await waitFor(`${S}.phase === 'ready' && ${S}.padIndex === ${pad}`, `pad ${pad + 1} is ready`);
    await pull(await right());
    check((await page.evaluate(`${S}.phase`)) === 'landed', `and stands on pad ${pad + 1}`);
  }
  await waitFor(`${S}.phase === 'end'`, 'level 4 ends too');
  await sleep(2500);
  await page.screenshot({ path: `${SHOTS}/push-4-stars.png` });
  await page.mouse.click(48, 48);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'and home');
  await device.close();
}

try {
  // However long the server takes to start, which is longer on a busy machine.
  for (let n = 0; n < 100 && !(await fetch(URL).catch(() => null)); n++) await sleep(200);
  browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--mute-audio', '--no-proxy-server', '--window-size=1024,768'],
    defaultViewport: { width: 1024, height: 768 },
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // On localhost the sync service is http://localhost:8797. No Worker runs here, and none should be needed.
  const syncCalls = [];
  page.on('request', (r) => r.url().includes(':8797') && syncCalls.push(r.url()));
  await page.evaluateOnNewDocument(() => {
    window.spoken = [];
    window.speechSynthesis.speak = (words) => {
      window.spoken.push(words.text);
      // The counting takes a while to say, as it does on a device: the glow has to wait for it.
      setTimeout(() => words.dispatchEvent(new Event('end')), words.text.startsWith('Count') ? 2500 : 0);
    };
    // Whatever the family has recorded, the device says every line here, so the words can be checked.
    BaseAudioContext.prototype.decodeAudioData = () => Promise.reject(new Error('No recordings in this test'));
  });
  await page.goto(URL, { waitUntil: 'load' });

  const scene = (key) => `window.__wallE.game.scene.getScene('${key}')`;
    const waitFor = async (expr, label, ms = 15000) => {
    await page.waitForFunction(expr, { timeout: ms }).catch(() => {
      throw new Error(`FAILED (timeout): ${label}`);
    });
    console.log(`ok  ${label}`);
  };

  const makePlayer = async (tag, age, character) => {
    await page.waitForSelector('#tag');
    await page.type('#tag', tag);
    await page.click(`.swatch[aria-label="${character}"]`);
    await page.click(`button.age:nth-child(${age - 3})`);
    await page.click('#create');
    await waitFor(`window.__wallE.game.scene.isActive('Hub')`, `player "${tag}" (age ${age}) reaches the hub`);
    await sleep(700);
  };
  const starsOf = (tag) =>
    page.evaluate(async (t) => {
      const st = window.__wallE.store;
      const p = (await st.get('profiles', [])).find((k) => k.tag === t && !k.mergedInto);
      const map = await st.get('stars.' + p.id, {});
      return Object.values(map).reduce((a, b) => a + b, 0);
    }, tag);
  /** Every text and badge patch a scene shows, wherever it sits inside other objects. What is hidden is left out. */
  const shownIn = (key) =>
    page.evaluate((k) => {
      const all = (objects) => objects.filter((o) => o.visible).flatMap((o) => [o, ...all(o.list ?? [])]);
      const objects = all(window.__wallE.game.scene.getScene(k).children.list);
      return {
        texts: objects.filter((o) => o.type === 'Text').map((o) => o.text),
        badges: objects.filter((o) => o.getData?.('earned') !== undefined).map((o) => ({ id: o.name, earned: o.getData('earned') })),
      };
    }, key);
  /** "Version 0.8 · 2 Jan 2027", or "Version dev" when the build was made on this machine. */
  const VERSION = /^Version (dev|0\.\d+ · \d{1,2} [A-Z][a-z]{2} \d{4})$/;
  /** All that was said since the page opened. */
  const spoken = () => page.evaluate(() => window.spoken.join(' '));

  // ---- First launch: making a player is step one
  await waitFor(`window.__wallE && window.__wallE.game.scene.isActive('Profile')`, 'first launch opens "Who is playing?"');
  await page.waitForSelector('#tag');
  check(await page.$('#have-code'), 'a new device offers "I have a family code"');
  check(!(await page.$('button.age[aria-pressed="true"]')), 'no age is chosen for a new player');
  check(await page.$eval('#create', (b) => b.disabled), 'and "Start playing" is off until one is');
  await page.screenshot({ path: `${SHOTS}/1-new-player.png` });
  await page.click('button.age');
  await page.click('#create');
  check((await page.$eval('#err', (e) => e.textContent)).length > 0, 'an empty tag is refused with a message');
  await makePlayer('Comet', 5, 'Dragon');
  await page.screenshot({ path: `${SHOTS}/2-hub-age-5.png` });

  // ---- Make-10. One wrong stack, then a whole level.
  await tapGame(page, 'Make 10');
  await waitFor(`window.__wallE.game.scene.isActive('Make10')`, 'its tile opens Make 10');
  await sleep(500);
  await page.screenshot({ path: `${SHOTS}/3-make10-levels.png` });
  /** Taps a level on the path. */
  const tapStop = async (n) => {
    const at = await page.evaluate(`(({ x, y }) => [x, y])(${scene('Make10')}.children.getByName('path').getByName('stop-${n}'))`);
    await page.mouse.click(...at);
  };
  // The real size of the names, which the unit test of the layout can only guess.
  const names = await page.evaluate(`${scene('Make10')}.children.getByName('path').list.filter((o) => o.type === 'Text').slice(1).map((o) => {
    const { left, right, top, bottom } = o.getBounds();
    return { text: o.text, left, right, top, bottom };
  })`);
  check(names.map((n) => n.text).join() === 'Make 5,Make 6 and 7,Make 8 and 9,Nearly full,Half way,Nearly empty,All mixed,Take away,Make 20', 'the path has nine stops, in order');
  const clash = names.find((a, i) => a.left < 0 || a.right > 1024 || names.some((b, k) => k > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
  check(!clash, `no name on it runs into another${clash ? `: ${clash.text}` : ''}`);
  await tapStop(1);
  await waitFor(`${scene('Make10')}.busy === false && ${scene('Make10')}.stacks.length === 3`, 'level 1 starts');
  const readRound = () =>
    page.evaluate(`(() => {
      const s = ${scene('Make10')};
      return { have: s.round.item.have, need: s.round.item.need, target: s.round.item.target,
               stacks: s.stacks.map((k) => ({ n: k.n, x: k.homeX, y: k.homeY })) };
    })()`);
  const drag = async (st) => {
    await page.mouse.move(st.x, st.y);
    await page.mouse.down();
    await page.mouse.move(600, 500, { steps: 6 });
    await page.mouse.move(300, 480, { steps: 8 });
    await page.mouse.up();
  };
  let round = await readRound();
  check(round.target === 5 && round.have + round.need === 5, `level 1 is a bond to 5: ${round.have} + ${round.need}`);
  const firstWords = `Fill the rocket. We have ${round.have}. How many more to make 5?`;
  check((await spoken()) === firstWords, `the first thing said is "${firstWords}"`);
  await sleep(600);
  const wrong = round.stacks.find((k) => k.n !== round.need).n;
  await drag(round.stacks.find((k) => k.n === wrong));
  await sleep(900);
  await page.screenshot({ path: `${SHOTS}/4-make10-wrong.png` });
  check((await page.evaluate(`${scene('Make10')}.launches`)) === 0, 'a wrong stack does not launch');
  const sentence = `${round.have} and ${wrong} make ${round.have + wrong}. ${wrong > round.need ? 'Too many!' : 'Not full yet.'}`;
  check((await spoken()) === `${firstWords} ${sentence}`, `and the voice says why: "${sentence}"`);
  await waitFor(`${scene('Make10')}.busy === false`, 'the wrong stack bounces back');
  const glowing = () => page.evaluate(`${scene('Make10')}.stacks.filter((k) => k.c.getByName('glow')).map((k) => k.n).join()`);
  check((await glowing()) === '', 'and no stack glows after one miss');
  // A second miss on the same rocket: the spaces are counted, and then the right stack glows.
  await drag(round.stacks.find((k) => k.n === wrong));
  await waitFor(`${scene('Make10')}.rocket.list.some((o) => o.type === 'Text' && o.alpha === 1)`, 'a second miss counts the empty spaces');
  check((await glowing()) === '', 'with no glow while they are counted');
  await page.screenshot({ path: `${SHOTS}/4b-make10-counting.png` });
  await waitFor(`${scene('Make10')}.busy === false`, 'the counting ends');
  check((await glowing()) === '', 'no glow yet: the voice is still counting');
  await waitFor(
    `${scene('Make10')}.stacks.filter((k) => k.c.getByName('glow')).map((k) => k.n).join() === '${round.need}'`,
    `and then the right stack, ${round.need}, glows`,
  );
  await sleep(650);
  await page.screenshot({ path: `${SHOTS}/4c-make10-glow.png` });
  for (let n = 0; n < 6; n++) {
    await waitFor(`${scene('Make10')}.busy === false && ${scene('Make10')}.launches === ${n}`, `launch ${n + 1} is ready`);
    round = await readRound();
    await sleep(150);
    await drag(round.stacks.find((k) => k.n === round.need));
    if (n === 0) {
      await sleep(1300);
      await page.screenshot({ path: `${SHOTS}/5-make10-right.png` });
    }
  }
  await waitFor(`${scene('Make10')}.launches === 6`, 'six launches finish the level', 20000);
  await sleep(2600);
  await page.screenshot({ path: `${SHOTS}/6-make10-stars.png` });
  check((await starsOf('Comet')) === 2, 'five of six right first time earns 2 stars');
  check((await shownIn('Make10')).texts.includes('Making 5'), 'the end screen shows the new badge, Making 5');
  check((await spoken()).includes('You earned 2 stars! New badge! Making 5.'), 'and the voice names it');
  // ---- The tick goes to the level path, and the next level is played straight from there
  const pulsing = () =>
    page.evaluate(`(() => {
      const s = ${scene('Make10')};
      return s.children.getByName('path').list.filter((o) => o.name.startsWith('stop-') && s.tweens.getTweensOf(o).length).map((o) => o.name).join();
    })()`);
  const attempts = () =>
    page.evaluate(
      () =>
        new Promise((done) => {
          indexedDB.open('wall-e').onsuccess = (e) => {
            const count = e.target.result.transaction('attempts').objectStore('attempts').count();
            count.onsuccess = () => {
              e.target.result.close();
              done(count.result);
            };
          };
        }),
    );
  const paths = () => page.evaluate(`${scene('Make10')}.children.list.filter((o) => o.name === 'path').length`);
  // Two fingers that lift from the tick together: its pointerup fires twice in one frame.
  await page.evaluate(`(() => {
    const tick = ${scene('Make10')}.children.list.find((o) => o.list?.[1]?.text === '\\u2713');
    const fingers = [{ id: 1 }, { id: 2 }];
    for (const event of ['pointerdown', 'pointerup']) fingers.forEach((finger) => tick.emit(event, finger));
  })()`);
  await waitFor(`${scene('Make10')}.children.getByName('path') !== null`, 'the tick goes to the level path');
  await sleep(900);
  check((await paths()) === 1, 'two fingers on the tick draw the path once');
  check((await pulsing()) === 'stop-2', 'level 2 is the one that pulses');
  await page.screenshot({ path: `${SHOTS}/6b-make10-path.png` });
  const before = await attempts();
  const breathing = await page.evaluateHandle(`${scene('Make10')}.children.getByName('path').getByName('stop-2')`);
  await tapStop(4);
  await waitFor(`${scene('Make10')}.busy === false && ${scene('Make10')}.stacks.length === 3`, 'level 4, open beside it, starts from the path');
  check((await readRound()).target === 10, 'making 10');
  check(await page.evaluate((stop) => window.__wallE.game.scene.getScene('Make10').tweens.getTweensOf(stop).length === 0, breathing), 'and level 2 no longer breathes behind it');
  await page.evaluate(`${scene('Make10')}.scene.restart()`);
  await waitFor(`${scene('Make10')}.children.getByName('path') !== null`, 'back on the path');
  await sleep(300);
  await tapStop(2);
  await waitFor(`${scene('Make10')}.busy === false && ${scene('Make10')}.stacks.length === 3`, 'level 2 starts from the path');
  round = await readRound();
  check((await paths()) === 0, 'and nothing of the path is left behind the level');
  check([6, 7].includes(round.target) && (await page.evaluate(`${scene('Make10')}.launches`)) === 0, `with a fresh count, making ${round.target}`);
  const listeners = await page.evaluate(`['dragstart', 'drag', 'dragend'].map((e) => ${scene('Make10')}.input.listenerCount(e)).join()`);
  check(listeners === '1,1,1', 'and nothing left listening from level 1');
  await sleep(700);
  await drag(round.stacks.find((k) => k.n === round.need));
  await waitFor(`${scene('Make10')}.launches === 1`, 'one drag launches one rocket', 20000);
  check((await attempts()) === before + 1, 'and is counted once');
  await page.screenshot({ path: `${SHOTS}/6c-make10-level-2.png` });
  // ---- A rocket that makes 7. Never three of a size in a row, so one is among the next two at the latest.
  for (let n = 1; ; n++) {
    await waitFor(`${scene('Make10')}.busy === false && ${scene('Make10')}.launches === ${n}`, `launch ${n + 1} is ready`);
    round = await readRound();
    await sleep(700);
    if (round.target === 7 || n === 3) break;
    await drag(round.stacks.find((k) => k.n === round.need));
  }
  check(round.target === 7 && round.have + round.need === 7, `a rocket makes 7: ${round.have} + ${round.need}`);
  const tank = await page.evaluate(`${scene('Make10')}.rocket.list.filter((o) => o.type === 'Image').map((o) => o.texture.key)`);
  check(
    tank.length === 7 && tank.filter((t) => t === 'block-fuel').length === round.have,
    `its tank has seven places, ${round.have} of them full`,
  );
  check((await spoken()).endsWith(` ${round.have}. How many more to make 7?`), 'and the voice asks for 7');
  await page.screenshot({ path: `${SHOTS}/6d-make10-make-7.png` });
  // A bigger stack if one is offered, which spills. Both wrong ones may be smaller.
  const other7 = [...round.stacks].sort((a, b) => b.n - a.n).find((k) => k.n !== round.need);
  await drag(other7);
  await sleep(260 + other7.n * 110 + 500);
  await page.screenshot({ path: `${SHOTS}/6e-make10-make-7-wrong.png` });
  const why = other7.n > round.need ? 'Too many!' : 'Not full yet.';
  check((await spoken()).endsWith(` ${round.have} and ${other7.n} make ${round.have + other7.n}. ${why}`), `a wrong stack says "${why}"`);
  await waitFor(`${scene('Make10')}.busy === false`, 'and bounces back');
  const launched = await page.evaluate(`${scene('Make10')}.launches`);
  await drag(round.stacks.find((k) => k.n === round.need));
  await sleep(260 + round.need * 110 + 600);
  await page.screenshot({ path: `${SHOTS}/6f-make10-make-7-right.png` });
  check((await spoken()).endsWith(` ${round.have} and ${round.need} make 7.`), `the right one is said as "${round.have} and ${round.need} make 7."`);
  await waitFor(`${scene('Make10')}.launches === ${launched + 1}`, 'and the rocket launches', 20000);

  // ---- Take away: the rocket arrives full, and a crate takes out what may not stay.
  // A star of its own opens the level. It is taken back at once, so that no count below changes.
  const setStars = (change) =>
    page.evaluate(async (more) => {
      const st = window.__wallE.store;
      const key = 'stars.' + (await st.get('profiles', [])).find((k) => k.tag === 'Comet').id;
      const was = await st.get(key, {});
      await st.set(key, more.all ?? { ...was, ...more.add });
      return was;
    }, change);
  const realStars = await setStars({ add: { 'make10:8': 1 } });
  await page.evaluate(`${scene('Make10')}.scene.restart()`);
  await waitFor(`${scene('Make10')}.children.getByName('path') !== null`, 'back on the path again');
  await sleep(300);
  await tapStop(8);
  await setStars({ all: realStars });
  await waitFor(`${scene('Make10')}.busy === false && ${scene('Make10')}.stacks.length === 3`, 'the take-away level starts');
  const take = await page.evaluate(`(() => {
    const s = ${scene('Make10')};
    return { full: s.round.item.target, need: s.round.item.need, stacks: s.stacks.map((k) => ({ n: k.n, x: k.homeX, y: k.homeY })) };
  })()`);
  const stay = take.full - take.need;
  const inTank = () => page.evaluate(`${scene('Make10')}.tank.blocks.filter((b) => b.texture.key === 'block-fuel').length`);
  check((await inTank()) === take.full, `its tank is full, with ${take.full} blocks`);
  check((await spoken()).endsWith(` Too heavy! Keep ${stay}.`), `and the voice says "Too heavy! Keep ${stay}."`);
  await sleep(700);
  await page.screenshot({ path: `${SHOTS}/6g-take-rest.png` });
  check(take.full === 5, 'the first rocket to take from has a tank of 5');
  await waitFor(`${scene('Make10')}.children.list.some((o) => o.type === 'Arc')`, 'and a finger shows the drag');
  await sleep(550);
  await page.screenshot({ path: `${SHOTS}/6g2-take-finger.png` });
  // The crate that takes the most, if it is not the right one, so that the picture shows a lot of it.
  const other = [...take.stacks].sort((a, b) => b.n - a.n).find((k) => k.n !== take.need);
  const takeSentence = `${take.full} take away ${other.n} leaves ${take.full - other.n}. ${other.n > take.need ? 'Not enough left.' : 'Too many left.'}`;
  await drag(other);
  await sleep(260 + (other.n - 1) * 95);
  await page.screenshot({ path: `${SHOTS}/6h-take-hop.png` });
  await sleep((other.n - 1) * 95 + 800);
  await page.screenshot({ path: `${SHOTS}/6i-take-wrong.png` });
  check((await spoken()).endsWith(` ${takeSentence}`), `the wrong crate is said as "${takeSentence}"`);
  await waitFor(`${scene('Make10')}.busy === false`, 'and the blocks hop back');
  check((await inTank()) === take.full, 'into a tank that is full again');
  await drag(other);
  await waitFor(`${scene('Make10')}.rocket.list.filter((o) => o.type === 'Text' && o.alpha === 1).length === ${take.need}`, 'a second miss counts what has to go');
  await page.screenshot({ path: `${SHOTS}/6j-take-counting.png` });
  check((await spoken()).includes(' Count what has to go. 1.'), 'out loud');
  await waitFor(
    `${scene('Make10')}.stacks.filter((k) => k.c.getByName('glow')).map((k) => k.n).join() === '${take.need}'`,
    `and then the right crate, ${take.need}, glows`,
  );
  await sleep(650);
  await page.screenshot({ path: `${SHOTS}/6k-take-glow.png` });
  const gone = await page.evaluate(`${scene('Make10')}.launches`);
  await drag(take.stacks.find((k) => k.n === take.need));
  await sleep(200 + take.need * 190 + 800);
  await page.screenshot({ path: `${SHOTS}/6l-take-right.png` });
  check((await spoken()).endsWith(` ${take.full} take away ${take.need} leaves ${stay}.`), 'the right crate is said as a number sentence');
  check((await inTank()) === stay, `and ${stay} blocks stay`);
  await waitFor(`${scene('Make10')}.launches === ${gone + 1}`, 'so the rocket launches', 20000);

  // ---- Make 20: two tanks side by side, a full ten and one to fill. One wrong stack, then the right one.
  // Opened and taken back like the take-away level, so that no count below changes.
  const starsThen = await setStars({ add: { 'make10:9': 1 } });
  await page.evaluate(`${scene('Make10')}.scene.restart()`);
  await waitFor(`${scene('Make10')}.children.getByName('path') !== null`, 'and back on the path');
  await sleep(300);
  await tapStop(9);
  await setStars({ all: starsThen });
  await waitFor(`${scene('Make10')}.busy === false && ${scene('Make10')}.stacks.length === 3`, 'the Make 20 level starts');
  round = await readRound();
  const ones = round.have - 10;
  check(round.target === 20 && ones >= 1 && ones <= 9 && round.have + round.need === 20, `it makes 20: ${round.have} + ${round.need}`);
  const twoTanks = await page.evaluate(`(() => {
    const { slots, blocks } = ${scene('Make10')}.tank;
    return { xs: [...new Set(slots.map((p) => p.x))].sort((a, b) => a - b), full: blocks.map((b) => b.texture.key === 'block-fuel' ? 1 : 0).join('') };
  })()`);
  check(twoTanks.xs.length === 4 && twoTanks.xs[2] - twoTanks.xs[1] > twoTanks.xs[1] - twoTanks.xs[0] + 20, 'its two tanks stand apart, each two wide');
  check(twoTanks.full === '1'.repeat(round.have) + '0'.repeat(round.need), `the left tank is full and the right one holds ${ones}`);
  const standing = () => page.evaluate(`(({ text, alpha }) => alpha === 1 ? text : '')(${scene('Make10')}.eq)`);
  const ten = `10 + ${ones} = ${round.have}`;
  check((await standing()) === ten, `the rocket stands as "${ten}"`);
  check((await spoken()).endsWith(` 10 and ${ones} make ${round.have}. How many more to make 20?`), 'which is said, and 20 asked for');
  await sleep(700);
  await page.screenshot({ path: `${SHOTS}/6m-make20.png` });
  // The biggest wrong stack, which spills the furthest beside the wide rocket.
  const other20 = [...round.stacks].sort((a, b) => b.n - a.n).find((k) => k.n !== round.need);
  await drag(other20);
  await sleep(260 + other20.n * 110 + 500);
  await page.screenshot({ path: `${SHOTS}/6n-make20-wrong.png` });
  const why20 = other20.n > round.need ? 'Too many!' : 'Not full yet.';
  check((await spoken()).endsWith(` ${round.have} and ${other20.n} make ${round.have + other20.n}. ${why20}`), `a wrong stack says its own sum, and "${why20}"`);
  await waitFor(`${scene('Make10')}.busy === false`, 'and bounces back');
  await waitFor(`${scene('Make10')}.eq.text === '${ten}' && ${scene('Make10')}.eq.alpha === 1`, 'the sentence of the rocket comes back');
  const made = await page.evaluate(`${scene('Make10')}.launches`);
  await drag(round.stacks.find((k) => k.n === round.need));
  await sleep(260 + round.need * 110 + 600);
  await page.screenshot({ path: `${SHOTS}/6o-make20-right.png` });
  const twenty = `${round.have} + ${round.need} = 20`;
  check((await standing()) === twenty && (await spoken()).endsWith(` ${round.have} and ${round.need} make 20.`), `the right one makes "${twenty}"`);
  await sleep(900);
  await page.screenshot({ path: `${SHOTS}/6p-make20-launch.png` });
  await waitFor(`${scene('Make10')}.launches === ${made + 1}`, 'and the rocket launches', 20000);
  await page.mouse.click(48, 48);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'the home button returns to the hub');
  await sleep(1200);
  await page.screenshot({ path: `${SHOTS}/7-hub-after-level.png` });

  // ---- The player's card: the sash of badges, and the way to switch player
  await page.mouse.click(160, 60);
  await sleep(600);
  const { badges } = await shownIn('Hub');
  check(badges.length === 12, 'tapping the player opens their card, with all twelve badges on the sash');
  const lowest = await page.evaluate(() => {
    const all = (objects) => objects.flatMap((o) => [o, ...all(o.list ?? [])]);
    const patches = all(window.__wallE.game.scene.getScene('Hub').children.list).filter((o) => o.getData?.('earned') !== undefined);
    return Math.max(...patches.flatMap((p) => p.list.filter((o) => o.type === 'Text').map((t) => t.getBounds().bottom)));
  });
  // The bottom hem of the sash begins 596 down the screen.
  check(lowest <= 596, `the names in the lowest row clear the hem: ${lowest}`);
  check(badges.filter((b) => b.earned).map((b) => b.id).join() === 'making-5', 'only Making 5 is earned, the rest are outlines');
  await page.screenshot({ path: `${SHOTS}/8-player-card.png` });
  await page.mouse.click(344, 296);
  await sleep(400);
  const howTo = 'Making 10. Get 2 stars on Make 10, level 7.';
  check((await spoken()).endsWith(` ${howTo}`) && (await shownIn('Hub')).texts.includes(howTo), 'an outlined badge says how to earn it');
  await page.screenshot({ path: `${SHOTS}/9-player-card-how-to.png` });
  // An empty part of the card, with a game's tile under it.
  await page.mouse.click(350, 190);
  await sleep(400);
  check((await shownIn('Hub')).badges.length === 12, 'a tap on the card itself leaves it open, and starts no game under it');
  await page.mouse.click(40, 400);
  await sleep(400);
  check((await shownIn('Hub')).badges.length === 0, 'a tap beside the card closes it');
  await page.mouse.click(160, 60);
  await sleep(600);
  await page.mouse.click(726, 148);
  await waitFor(`window.__wallE.game.scene.isActive('Profile')`, '"Switch player" opens "Who is playing?"');

  // ---- Second player, age 11
  await sleep(700);
  await page.screenshot({ path: `${SHOTS}/10-who-is-playing.png` });
  check((await shownIn('Profile')).texts.some((t) => VERSION.test(t)), '"Who is playing?" shows the version');
  await page.mouse.click(612, 360);
  await makePlayer('Orbit', 11, 'Robot');
  await page.screenshot({ path: `${SHOTS}/11-hub-age-11.png` });
  check((await marked(page)) === 'Make 10, Lunar Lander', 'at 11 the physics path starts at the lander');
  await tapGame(page, 'Lunar Lander');
  await waitFor(`window.__wallE.game.scene.isActive('Lander') && ${scene('Lander')}.phase === 'select'`, 'its tile opens Lunar Lander');
  await sleep(300);
  /** All a child reads in the Lander now, in one line. */
  const landerText = async () => (await shownIn('Lander')).texts.filter(Boolean).join(' | ');
  /** What the first missions have not taught yet. The fuel fraction and a mission's own number are not in it. */
  const TOO_EARLY = /newton|\bN\b|m\/s|gravity|force|thrust|weight|mass|%/i;
  /** Taps a button of a Lander card, by its words: news on a card moves its buttons. */
  const tapButton = async (label) => {
    const at = await page.evaluate(`(() => {
      const find = (objects) => objects.flatMap((o) => (o.list ? (o.list.some((t) => t.text === '${label}') ? [o] : find(o.list)) : []));
      const { x, y } = find(${scene('Lander')}.overlay).pop();
      return [x, y];
    })()`);
    await page.mouse.click(...at);
  };
  /** Taps a mission on the path, by the number written on it. */
  const tapMission = async (n) => {
    await sleep(200);
    const at = await page.evaluate(`(() => {
      const path = ${scene('Lander')}.overlay.find((o) => o.name === 'path');
      const { x, y } = path.getByName('stop-${n}');
      return [x, y];
    })()`);
    await page.mouse.click(...at);
  };
  await page.screenshot({ path: `${SHOTS}/14-lander-missions-new.png` });
  await tapMission(1);
  await waitFor(`${scene('Lander')}.phase === 'brief'`, 'mission brief opens');
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/lander-1-brief.png` });
  check(!TOO_EARLY.test(await landerText()), 'the first brief has no physics words or units');
  await page.mouse.click(512, 491);
  await waitFor(`${scene('Lander')}.phase === 'flying'`, 'flight starts');

  await sleep(800);
  await page.mouse.move(512, 300);
  await page.mouse.down();
  await sleep(350);
  check(await page.evaluate(`${scene('Lander')}.s.burning`), 'holding the screen fires the engine');
  await page.screenshot({ path: `${SHOTS}/12-lander-burning.png` });
  const inFlight = await landerText();
  check(inFlight === 'Mission 1 | First landing | Hold the screen, or the space bar, to fire the engine | Speed | Fuel', `the first flight has two bars and no other readouts: ${inFlight}`);
  /** What is drawn of the speed: the colour of the bar or the number, and whether its star is filled. */
  const speedShown = () =>
    page.evaluate(`(() => {
      const s = ${scene('Lander')};
      const colours = { green: 0x6ee7a8, gold: 0xffd27a, red: 0xff6b6b };
      const text = { '#6ee7a8': 'green', '#ffd27a': 'gold', '#ff8f8f': 'red' };
      return {
        colour: s.shown.numbers ? text[s.tSpeed.style.color] : Object.keys(colours).find((k) => s.speedFill.commandBuffer.includes(colours[k])),
        star: s.speedStar.commandBuffer.includes(colours.gold),
        tick: s.shown.numbers ? s.safeTick.visible : null,
      };
    })()`);
  /** After a landing: the speed's colour and star say what the stars then given say. */
  const speedAgrees = async (n) => {
    const given = await page.evaluate(async (key) => {
      const st = window.__wallE.store;
      const p = (await st.get('profiles', [])).find((k) => k.tag === 'Orbit');
      return (await st.get('stars.' + p.id, {}))[key] ?? 0;
    }, `lander:${n}`);
    const shown = await speedShown();
    check(
      given >= 1 && shown.star === given >= 2 && shown.colour === (given >= 2 ? 'gold' : 'green') && shown.tick !== false,
      `at touchdown on mission ${n} the speed shows what got ${given} stars: ${JSON.stringify(shown)}`,
    );
  };
  /** What the flight shows of the star targets. */
  const targets = () => page.evaluate(`${scene('Lander')}.targets`);
  check((await targets()).tank === 'none', 'a first flight has no star on the fuel tank');
  await page.mouse.up();
  await sleep(100);
  check(!(await page.evaluate(`${scene('Lander')}.s.burning`)), 'letting go stops the engine');

  // Fly the rest with a "brake late" pilot in place of the flag the input sets. The lander asks it at
  // every step of the flight, so it brakes in time however few frames a busy machine draws.
  const pilot = () =>
    page.evaluate(`(() => {
    const sc = ${scene('Lander')};
    const byHand = (value) => Object.defineProperty(sc, 'wantBurn', { value, writable: true, configurable: true, enumerable: true });
    Object.defineProperty(sc, 'wantBurn', {
      configurable: true,
      enumerable: true,
      get: () => {
        const m = sc.mission, st = sc.s, fall = -st.v;
        const a = m.thrust / m.mass - m.g;
        return sc.phase === 'flying' && fall > 0.7 && (fall * fall - 0.49) / (2 * a) >= st.h - 0.4;
      },
      // The game lets go of the engine when the flight is over: the next one is flown by hand again.
      set: (on) => { if (!on && sc.phase !== 'flying') byHand(false); },
    });
  })()`);
  await pilot();
  // A finger that goes on holding the engine, right where "Next mission" will come up.
  await page.mouse.move(512, 609);
  await page.mouse.down();
  await waitFor(`${scene('Lander')}.phase === 'debrief'`, 'flight ends in a debrief', 30000);
  await sleep(1300);
  await page.mouse.up();
  await sleep(200);
  check((await page.evaluate(`${scene('Lander')}.phase`)) === 'debrief', 'a finger that lifts from the engine presses nothing on the card');
  await page.screenshot({ path: `${SHOTS}/13-lander-debrief.png` });
  const landerStars = await starsOf('Orbit');
  check(landerStars >= 1, `a soft landing earns stars (${landerStars})`);
  await speedAgrees(1);
  check((await shownIn('Lander')).badges.some((b) => b.id === 'first-landing'), 'the debrief shows the new badge, First landing');
  check((await spoken()).includes('New badge! First landing.'), 'and the voice names it');
  const endCard = await landerText();
  check(!/\d/.test(endCard) && !endCard.includes('Speed'), `the end card has no numbers, and no readouts behind it: ${endCard}`);
  await page.mouse.click(512, 518);
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/lander-1-look-closer.png` });
  const closer = await landerText();
  check(closer.includes('Your speed') && /of the fuel/.test(closer) && !TOO_EARLY.test(closer), '"Look closer" has the graph and the fuel, and no sums yet');
  await page.mouse.click(800, 564);
  await sleep(300);
  check((await landerText()) === endCard, 'and its Back button returns to the same end card');
  await page.keyboard.press('r');
  await waitFor(`${scene('Lander')}.phase === 'flying'`, 'R on the keyboard retries');
  await sleep(4500);
  await page.screenshot({ path: `${SHOTS}/lander-1-too-fast.png` });
  await waitFor(`${scene('Lander')}.phase === 'debrief'`, 'a lander that never brakes ends its flight too');
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/lander-1-crash.png` });
  check((await landerText()).startsWith('Crash | Too fast. | Start the engine sooner'), 'a crash says what to do about it');
  const crashed = await speedShown();
  check(crashed.colour === 'red' && !crashed.star, `and its speed was red, with no star: ${JSON.stringify(crashed)}`);
  // A mission landed before has a star on the tank. It goes out when too much fuel is used.
  const tankStarShots = async (n) => {
    await page.keyboard.press('r');
    await waitFor(`${scene('Lander')}.phase === 'flying'`, `mission ${n} flies again`);
    await sleep(1200);
    check((await targets()).tank === 'lit', `mission ${n}, flown again, has a lit star on the tank`);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-star-lit.png` });
    await page.mouse.move(512, 300);
    await page.mouse.down();
    await waitFor(`${scene('Lander')}.targets.tank === 'out'`, 'the star goes out as the fuel passes it');
    await sleep(300);
    await page.mouse.up();
    await page.screenshot({ path: `${SHOTS}/lander-${n}-star-out.png` });
    await waitFor(`${scene('Lander')}.phase === 'debrief'`, `and mission ${n} ends`, 30000);
    await sleep(300);
  };
  await tankStarShots(1);
  await page.mouse.click(624, 564);
  await waitFor(`${scene('Lander')}.phase === 'select'`, 'back to the mission list');
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/14-lander-missions.png` });

  await page.mouse.click(48, 48);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'back at the hub');
  await sleep(1200);
  await page.screenshot({ path: `${SHOTS}/15-hub-family.png` });

  // ---- Parent page
  const openParentPage = async () => {
    await page.mouse.click(980, 44);
    await page.waitForSelector('#gate');
    const sum = await page.$eval('#parent p', (p) => p.textContent);
    const [a, b] = sum.match(/\d+/g).map(Number);
    await page.type('#gate', String(a * b));
    await page.click('#go');
    await page.waitForSelector('#export');
    await sleep(200);
  };
  await openParentPage();
  await page.screenshot({ path: `${SHOTS}/16-parent.png`, fullPage: true });
  const parentText = await page.$eval('#parent', (e) => e.textContent);
  check(parentText.includes('Comet') && parentText.includes('Orbit'), 'the parent page lists both players');
  const byGame = await page.$$eval('#parent .by-game tbody tr', (rows) => rows.map((r) => r.cells[0].textContent));
  check(byGame.join() === 'Make 10,Lunar Lander', `and what each played this week, by game: ${byGame}`);
  const notPlayed = await page.$$eval('#parent .not-played', (lines) => lines.map((l) => l.textContent));
  check(notPlayed.join(' ') === 'Not played on this device this week: Moon Hopper, Push and Roll, Lunar Lander. Not played on this device this week: Make 10, Moon Hopper, Push and Roll.', 'and what they did not');
  const version = await page.$eval('#parent .version', (e) => e.textContent);
  check(VERSION.test(version), `the parent page shows the version: "${version}"`);
  check((await page.$eval('#new-version', (e) => e.textContent)) === '', 'and no news of another one');

  // ---- A parent edits a player
  const openEdit = async (tag) => {
    await page.click(`button.edit[aria-label="Edit ${tag}"]`);
    await page.waitForSelector('#tag');
  };
  await openEdit('Comet');
  const form = await page.evaluate(() => ({
    title: document.querySelector('#parent h1').textContent,
    tag: document.querySelector('#tag').value,
    age: document.querySelector('button.age[aria-pressed="true"]').textContent,
    character: document.querySelector('.swatch[aria-pressed="true"]').getAttribute('aria-label'),
  }));
  check(Object.values(form).join() === 'Edit player,Comet,5,Dragon', `the form opens with what is there: ${Object.values(form).join(', ')}`);
  await page.screenshot({ path: `${SHOTS}/16a-edit-player.png` });
  await page.$eval('#tag', (input) => (input.value = 'orbit'));
  await page.click('#create');
  await waitFor(`document.querySelector('#err').textContent.includes('already in use')`, "another player's tag is refused");
  await page.click('#cancel');
  await page.waitForSelector('#export');
  check((await page.$eval('#parent', (e) => e.textContent)).includes('Comet age 5'), '"Back" leads to the parent page and changes nothing');
  await openEdit('Comet');
  await page.click('button.age:nth-child(3)');
  await page.click('.swatch[aria-label="Cat"]');
  await page.click('#create');
  await page.waitForSelector('#export');
  check((await page.$eval('#parent', (e) => e.textContent)).includes('Comet age 6'), '"Save" does too, and it shows the new age');
  check((await starsOf('Comet')) === 2, 'and the stars are still there');
  // What a family code would send later: every player made or changed here, each once.
  const toSend = () =>
    page.evaluate(async () => {
      const st = window.__wallE.store;
      const ids = await st.get('unsentPlayers', []);
      return (await st.get('profiles', [])).filter((p) => ids.includes(p.id)).map((p) => p.tag);
    });
  check((await toSend()).sort().join() === 'Comet,Orbit', 'and the player waits to be sent with the next sync');
  await page.screenshot({ path: `${SHOTS}/16b-parent-edited.png` });
  check(await page.$('#family-make'), 'the parent page offers to make a family code');
  await page.type('#family-input', 'abc');
  await page.click('#family-join');
  await waitFor(`document.querySelector('#family-msg').textContent.includes('8 letters')`, 'a malformed family code is refused with a message');
  await page.$eval('#family-make', (e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${SHOTS}/17-parent-family-code.png` });

  // ---- Family treats: a parent writes one, it stays wrapped, then the family earns it
  await page.type('input.treat[data-id="rocket-pad"]', 'Pizza night');
  await page.keyboard.press('Tab');
  await waitFor(
    `document.querySelector('input.treat[data-id="rocket-pad"]').closest('tr').lastElementChild.textContent.trim() === 'wrapped'`,
    'the parent page shows the new treat as wrapped',
    5000,
  );
  const saved = await page.evaluate(() => window.__wallE.store.get('treats', {}));
  check(saved['rocket-pad'] && saved['rocket-pad'].text === 'Pizza night', 'a treat written on the parent page is saved');
  await page.screenshot({ path: `${SHOTS}/18-parent-treats.png`, fullPage: true });
  await page.click('#back');
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'back at the hub');
  await sleep(900);
  const running = await page.evaluate(() => window.__wallE.game.scene.getScenes(true).map((s) => s.scene.key));
  check(running.join() === 'Hub', `taps on the parent page do not start a game under it (running: ${running})`);
  await page.screenshot({ path: `${SHOTS}/19-hub-gift-wrapped.png` });
  await page.evaluate(async () => {
    const st = window.__wallE.store;
    const p = (await st.get('profiles', [])).find((k) => k.tag === 'Orbit');
    await st.set('stars.' + p.id, { 'lander:1': 3, 'lander:2': 3, 'lander:3': 2 });
    window.__wallE.game.scene.start('Hub');
  });
  await sleep(1500);
  await page.mouse.click(171, 512);
  await sleep(500);
  await page.screenshot({ path: `${SHOTS}/20-hub-gift-open.png` });
  await page.mouse.click(512, 522);
  await sleep(300);

  // ---- A first and a second flight of mission 3, which has a fuel budget
  await page.evaluate(async () => {
    const st = window.__wallE.store;
    const p = (await st.get('profiles', [])).find((k) => k.tag === 'Orbit');
    await st.set('stars.' + p.id, { 'lander:1': 3, 'lander:2': 3 });
  });
  await tapGame(page, 'Lunar Lander');
  await waitFor(`${scene('Lander')}.phase === 'select'`, 'Lunar Lander again, with three missions open');
  await sleep(300);
  await tapMission(3);
  await waitFor(`${scene('Lander')}.phase === 'brief' && ${scene('Lander')}.mission.id === 3`, 'mission 3 opens');
  await sleep(300);
  await page.mouse.click(512, 491);
  await waitFor(`${scene('Lander')}.phase === 'flying'`, 'mission 3 starts');
  await sleep(1200);
  check((await targets()).tank === 'none', 'its first flight has the budget line and no star');
  await page.screenshot({ path: `${SHOTS}/lander-3-first-flight.png` });
  await pilot();
  await waitFor(`${scene('Lander')}.phase === 'debrief'`, 'mission 3 is landed', 30000);
  await sleep(1300);
  await speedAgrees(3);
  await tankStarShots(3);

  // A gentle landing over the fuel budget: the speed keeps its colour, but no star is promised.
  await page.keyboard.press('r');
  await waitFor(`${scene('Lander')}.phase === 'flying'`, 'mission 3 flies once more');
  await page.mouse.move(512, 300);
  await page.mouse.down();
  await waitFor(`${scene('Lander')}.s.fuel < ${scene('Lander')}.mission.tank * 0.47`, 'more fuel than the budget is used');
  await page.mouse.up();
  await pilot();
  await waitFor(`${scene('Lander')}.phase !== 'flying'`, 'it touches down', 30000);
  const over = await speedShown();
  await page.screenshot({ path: `${SHOTS}/lander-3-over-budget.png` });
  await waitFor(`${scene('Lander')}.phase === 'debrief'`, 'over the budget ends in a card');
  await sleep(300);
  check((await landerText()).startsWith('Too much fuel'), 'the card says too much fuel');
  check(over.colour === 'gold' && !over.star, `a gentle speed over the budget is gold, with an empty star: ${JSON.stringify(over)}`);

  // ---- Stage 2: some worlds pull harder. A picture on the card, a pull arrow in flight.
  await page.mouse.click(624, 564);
  await waitFor(`${scene('Lander')}.phase === 'select'`, 'the mission list');
  await tapMission(4);
  for (const [n, id, world] of [[4, 6, 'Mars'], [5, 7, 'Earth']]) {
    await waitFor(`${scene('Lander')}.phase === 'brief' && ${scene('Lander')}.mission.id === ${id}`, `mission ${n}, ${world}, opens`);
    /** How far down each world's ball is. */
    const balls = () => page.evaluate(`['Moon', 'Mars', 'Earth'].map((w) => ${scene('Lander')}.overlay.map((o) => o.getByName?.('ball-' + w)).find(Boolean).y)`);
    // The Earth's ball has landed after a second, the Moon's after two and a half.
    await page.waitForFunction(`${scene('Lander')}.cardMs % 3400 > 700 && ${scene('Lander')}.cardMs % 3400 < 900`, { polling: 'raf' });
    const [moon, mars, earth] = await balls();
    check(moon < mars && mars < earth, `the same ball falls fastest on Earth and slowest on the Moon: ${[moon, mars, earth].map(Math.round)}`);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-brief-${world}.png` });
    const card = await landerText();
    check(card.includes('Moon | Mars | Earth') && card.includes(`${world} pulls`) && !/\bN\b|m\/s|push|force|weight|mass/.test(card), `its card is the three worlds and one line: ${card}`);
    await tapButton('Launch');
    await waitFor(`${scene('Lander')}.phase === 'flying'`, `mission ${n} starts`);
    await sleep(900);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-flight-${world}.png` });
    const flight = await landerText();
    check(flight.includes('| pull') && !/\d m\/s|\d N|push|thrust/.test(flight), `in flight there is the pull and no number: ${flight}`);
    await pilot();
    await waitFor(`${scene('Lander')}.s.burning && ${scene('Lander')}.s.h < 10`, 'its engine fires near the ground', 30000);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-landing-${world}.png` });
    await waitFor(`${scene('Lander')}.phase === 'debrief'`, `mission ${n} ends`, 30000);
    await sleep(1300);
    check((await landerText()).startsWith('Soft landing'), 'softly');
    await speedAgrees(id);
    await tapButton('Next mission');
  }

  // ---- Stage 3: push against pull, with a lever. A real mouse drags it.
  /** Where the mouse has to be for the lever to stand at `level`. */
  const leverY = (level) => 610 - level * 360;
  for (const [n, id] of [[6, 8], [7, 9]]) {
    await waitFor(`${scene('Lander')}.phase === 'brief' && ${scene('Lander')}.mission.id === ${id}`, `mission ${n}, with a lever, opens`);
    await page.waitForFunction(`${scene('Lander')}.cardMs % 4200 > 3000`);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-brief-lever.png` });
    const card = await landerText();
    check(/a force\. Make the engine's push match the pull/.test(card) && !/newton|\d N|m\/s|weight|mass|thrust/i.test(card), `its card says what a force is, and no number: ${card}`);
    await tapButton('Launch');
    await waitFor(`${scene('Lander')}.phase === 'flying'`, `mission ${n} starts`);
    await sleep(900);
    check((await page.evaluate(`${scene('Lander')}.s.t`)) === 0, 'the lander waits for the lever');
    await page.screenshot({ path: `${SHOTS}/lander-${n}-waiting.png` });
    const match = await page.evaluate(`(({ mass, g, thrust }) => (mass * g) / thrust)(${scene('Lander')}.mission)`);
    await page.mouse.move(104, leverY(0));
    await page.mouse.down();
    if (n === 7) {
      // Too fast at the start: more push than pull, until the speed is safe.
      await page.mouse.move(104, leverY(0.85), { steps: 6 });
      await sleep(400);
      await page.screenshot({ path: `${SHOTS}/lander-${n}-braking.png` });
      await waitFor(`-${scene('Lander')}.s.v < 1.2`, 'a longer push than pull slows the fall', 30000);
    }
    await page.mouse.move(104, leverY(match * 1.03), { steps: 6 });
    await waitFor(`${scene('Lander')}.matched && ${scene('Lander')}.s.level === ${match}`, 'close to the pull, the push clicks into place');
    await sleep(500);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-matched.png` });
    const flight = await landerText();
    check(flight.includes('push') && flight.includes('pull') && !/\d m\/s|\d N|thrust|weight/.test(flight), `two arrows to compare, and no numbers: ${flight}`);
    await waitFor(`${scene('Lander')}.phase === 'debrief'`, `mission ${n} ends`, 60000);
    await sleep(1300);
    await page.mouse.up();
    await sleep(200);
    check((await page.evaluate(`${scene('Lander')}.phase`)) === 'debrief', 'a finger that lifts from the lever presses nothing on the card');
    await page.screenshot({ path: `${SHOTS}/lander-${n}-end.png` });
    check(/^(Soft|Safe) landing/.test(await landerText()), 'matching the pull lands it');
    await speedAgrees(id);
    if (n === 6) await tapButton('Next mission');
  }

  // ---- A child who pushes a little too long: the lander hangs, and the screen shows what to do
  for (const [n, id] of [[6, 8], [7, 9]]) {
    await tapButton('Missions');
    await waitFor(`${scene('Lander')}.phase === 'select'`, 'the mission list');
    await sleep(300);
    // The path names stay inside the boards of the stages that have one stop.
    if (n === 6) {
      const names = await page.evaluate(`[8, 9].map((i) => {
        const path = ${scene('Lander')}.overlay.find((o) => o.name === 'path');
        const at = path.list.findIndex((o) => o.name === 'stop-' + i);
        return { name: path.list[at + 2].text, width: path.list[at + 2].getBounds().width, board: 2 * (path.list[at].width / 2 + 3) };
      })`);
      for (const { name, width, board } of names) check(width <= board - 6, `"${name.replace('\n', ' ')}" is inside its board: ${Math.round(width)} of ${Math.round(board)}`);
    }
    await tapMission(n);
    await waitFor(`${scene('Lander')}.phase === 'brief' && ${scene('Lander')}.mission.id === ${id}`, `mission ${n} opens again`);
    // A button that has just come up is heard from the next frame on.
    await sleep(300);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-brief-again.png` });
    check(/push less/i.test(await landerText()), 'its card says how to come down');
    await tapButton('Launch');
    await waitFor(`${scene('Lander')}.phase === 'flying'`, `mission ${n} starts again`);
    const match = await page.evaluate(`(({ mass, g, thrust }) => (mass * g) / thrust)(${scene('Lander')}.mission)`);
    await page.mouse.move(104, leverY(0));
    await page.mouse.down();
    await page.mouse.move(104, leverY(0.9), { steps: 6 });
    await waitFor(`${scene('Lander')}.s.v > 0`, 'too long a push stops the fall', 30000);
    await page.mouse.move(104, leverY(match), { steps: 3 });
    await waitFor(`${scene('Lander')}.matched`, 'matched, and for a moment that looks right');
    await waitFor(`!${scene('Lander')}.matched && ${scene('Lander')}.s.hung >= 2`, 'hanging for two seconds, the light and the hum go', 30000);
    await sleep(700);
    check(!(await page.evaluate(`${scene('Lander')}.speedStar.commandBuffer.includes(0xffd27a)`)), 'and so does the star');
    await page.screenshot({ path: `${SHOTS}/lander-${n}-hanging.png` });
    await page.mouse.move(104, leverY(match * 0.7), { steps: 3 });
    await waitFor(`${scene('Lander')}.s.hung === 0`, 'pushing less ends the sign');
    await sleep(900);
    await page.mouse.move(104, leverY(match), { steps: 3 });
    await waitFor(`${scene('Lander')}.matched`, 'and matched on the way down, the light is back');
    if (n === 6) {
      // Push too long once more, and stay: the tank runs dry.
      await page.mouse.move(104, leverY(0.9), { steps: 3 });
      await waitFor(`${scene('Lander')}.phase === 'debrief'`, 'a lander left hanging runs dry', 60000);
      await page.mouse.up();
      await sleep(1300);
      await page.screenshot({ path: `${SHOTS}/lander-${n}-hung-end.png` });
      check((await landerText()).includes('You hung still until the fuel ran out. Push less to come down.'), 'and the card says so');
    } else {
      await waitFor(`${scene('Lander')}.phase === 'debrief'`, `mission ${n} ends`, 60000);
      await page.mouse.up();
      await sleep(1300);
    }
  }

  // ---- A hasty and a slow child, and one with the keys, on "Hold steady"
  await tapButton('Missions');
  await waitFor(`${scene('Lander')}.phase === 'select'`, 'the mission list');
  await tapMission(6);
  await waitFor(`${scene('Lander')}.phase === 'brief'`, 'mission 6 opens');
  await sleep(300);
  await tapButton('Launch');
  for (const how of ['drag 0.5', 'drag 1.5', 'keys']) {
    await waitFor(`${scene('Lander')}.phase === 'flying'`, `"Hold steady", ${how}`);
    await sleep(300);
    if (how === 'keys') {
      // Up is held all the way down.
      await page.keyboard.down('ArrowUp');
    } else {
      const seconds = Number(how.split(' ')[1]);
      await page.mouse.move(104, leverY(0));
      await page.mouse.down();
      const from = Date.now();
      for (let part = 0; part < 1; ) {
        part = Math.min(1, (Date.now() - from) / (seconds * 1000));
        await page.mouse.move(104, leverY(0.6 * part));
        await sleep(30);
      }
    }
    await waitFor(`${scene('Lander')}.phase === 'debrief'`, 'it comes down', 60000);
    if (how === 'keys') await page.keyboard.up('ArrowUp');
    else await page.mouse.up();
    await sleep(1300);
    check(/^(Soft|Safe) landing/.test(await landerText()), `and lands: ${how}`);
    await page.keyboard.press('r');
  }

  // ---- Put away in mid-flight, the engine and the hum are silent, and they come back with the game
  await waitFor(`${scene('Lander')}.phase === 'flying'`, '"Hold steady" once more');
  await page.evaluate(() => {
    // Every sound that goes on until it is stopped: the engine's noise and the two notes of the hum.
    window.sounding = new Set();
    for (const proto of [AudioBufferSourceNode.prototype, OscillatorNode.prototype]) {
      const { start, stop } = proto;
      proto.start = function (...args) {
        if (this.loop || this.constructor === OscillatorNode) window.sounding.add(this);
        return start.apply(this, args);
      };
      proto.stop = function (...args) {
        window.sounding.delete(this);
        return stop.apply(this, args);
      };
    }
  });
  const putAway = (hidden) =>
    page.evaluate((away) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => away });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (away ? 'hidden' : 'visible') });
      // A hidden page gets no frames, which the browser here goes on giving.
      const { loop } = window.__wallE.game;
      if (away) loop.sleep();
      document.dispatchEvent(new Event('visibilitychange'));
      if (!away) loop.wake();
    }, hidden);
  await page.keyboard.down('ArrowUp');
  await waitFor(`${scene('Lander')}.matched && window.sounding.size === 3`, 'the engine and the hum sound');
  await putAway(true);
  await sleep(300);
  check((await page.evaluate('window.sounding.size')) === 0, 'put away, both are silent');
  await putAway(false);
  await waitFor('window.sounding.size === 3', 'and back again, both sound');
  await page.keyboard.up('ArrowUp');
  await waitFor(`${scene('Lander')}.phase === 'debrief'`, 'and it lands', 120000);
  await sleep(1300);

  // ---- The later missions: measured, and then worked out
  await tapButton('Missions');
  await waitFor(`${scene('Lander')}.phase === 'select'`, 'the mission list');
  await page.mouse.click(48, 48);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'back at the hub');
  await sleep(900);
  await tapGame(page, 'Lunar Lander');
  await waitFor(`${scene('Lander')}.phase === 'select'`, 'Lunar Lander again, with the measured mission open, as it was before');
  await sleep(300);
  await tapMission(8);
  for (const n of [4, 5]) {
    await waitFor(`${scene('Lander')}.phase === 'brief' && ${scene('Lander')}.mission.id === ${n}`, `mission ${n} opens`);
    await sleep(300);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-brief.png` });
    await page.mouse.click(512, 536);
    await waitFor(`${scene('Lander')}.phase === 'flying'`, `mission ${n} starts`);
    await pilot();
    if (n === 4) {
      await waitFor(`-${scene('Lander')}.s.v >= 10`, 'it falls at 10 m/s');
      await page.screenshot({ path: `${SHOTS}/lander-4-fast.png` });
    }
    await waitFor(`${scene('Lander')}.s.burning && ${scene('Lander')}.s.h < 12`, 'its engine fires');
    await page.screenshot({ path: `${SHOTS}/lander-${n}-flight.png` });
    const flight = await landerText();
    check(/\d m\/s/.test(flight) && /\d N/.test(flight), `mission ${n} has its speed and its forces as numbers`);
    check(flight.includes('Net force') === (n === 5), `${n === 5 ? 'and' : 'but not'} the net force`);
    await waitFor(`${scene('Lander')}.phase === 'debrief'`, `mission ${n} ends`, 30000);
    await sleep(1300);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-end.png` });
    check(/You landed at \d\.\d m\/s/.test(await landerText()), 'its end card gives the speed as a number');
    await speedAgrees(n);
    await page.mouse.click(512, 518);
    await sleep(300);
    await page.screenshot({ path: `${SHOTS}/lander-${n}-look-closer.png` });
    check((await landerText()).includes('Net force') === (n === 5), `"Look closer" ${n === 5 ? 'has the sums' : 'has no sums yet'}`);
    if (n === 5) {
      await page.mouse.click(232, 624);
      await sleep(300);
      check((await landerText()).includes('0.88 m/s^2'), 'and the paper question shows its answer when asked');
      await page.screenshot({ path: `${SHOTS}/lander-5-answer.png` });
    }
    await page.mouse.click(800, 664);
    await sleep(300);
    await page.mouse.click(512, 610);
  }
  await page.mouse.click(48, 48);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'back at the hub');

  // ---- The places: Moon Base, Mars Camp, Ring Station, and the longest rank name
  const keep = (tag, count) =>
    page.evaluate(
      async (t, n) => {
        const st = window.__wallE.store;
        const p = (await st.get('profiles', [])).find((k) => k.tag === t);
        const levels = Array.from({ length: Math.ceil(n / 3) }, (_, i) => [`kept:${i}`, Math.min(3, n - 3 * i)]);
        await st.set('stars.' + p.id, Object.fromEntries(levels));
        window.__wallE.game.scene.start('Hub');
      },
      tag,
      count,
    );
  const orbitStars = await page.evaluate(async () => {
    const st = window.__wallE.store;
    const all = await st.get('profiles', []);
    const map = (tag) => st.get('stars.' + all.find((k) => k.tag === tag).id, {});
    return { orbit: await map('Orbit'), comet: await map('Comet') };
  });
  const cometStars = await starsOf('Comet');
  const seen = async () => (await shownIn('Hub')).texts;
  await page.evaluate(() => window.__wallE.store.set('treats', {}));
  const arrowNamed = (name) =>
    page.evaluate((wanted) => {
      const hub = window.__wallE.game.scene.getScene('Hub');
      const all = (objects) => objects.flatMap((o) => [o, ...all(o.list ?? [])]);
      const found = all(hub.children.list).find((o) => o.name === wanted);
      return found && { gift: Boolean(found.getByName('arrow-gift')), pulses: hub.tweens.getTweensOf(found).length > 0 };
    }, name);
  const reopen = async () => {
    await page.evaluate(() => window.__wallE.game.scene.getScene('Hub').scene.restart());
    await sleep(1500);
  };
  for (const [family, place, name] of [
    [30, 'Moon Base', '24-moon-base-half'],
    [51, 'Moon Base', '24b-moon-base-nearly'],
    [52, 'Moon Base', '24d-moon-base-just-completed'],
    [106, 'Mars Camp', '25-mars-camp-half'],
    [202, 'Ring Station', '26-ring-station-half'],
    [242, 'Ring Station', '26b-ring-station-complete'],
  ]) {
    await keep('Orbit', family - cometStars);
    await sleep(1500);
    // A place completed on the way here is shown once before the one being built.
    if (family === 106 || family === 202) await reopen();
    check((await seen()).includes(place), `${family} family stars show ${place}`);
    if (family === 52) check((await arrowNamed('place-next'))?.pulses, 'a place just completed is shown, and the arrow on pulses');
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
  await page.evaluate(() => window.__wallE.store.set('treats', { 'rocket-pad': { text: 'Pizza night', given: false } }));
  await reopen();
  check((await seen()).includes('Ring Station') && (await arrowNamed('place-back'))?.gift, 'a gift on the arrow says a treat waits that way');
  await page.screenshot({ path: `${SHOTS}/25c-gift-on-arrow.png` });
  await page.evaluate(() => window.__wallE.store.set('treats', {}));
  await reopen();
  await page.mouse.click(40, 606);
  await sleep(1200);
  check((await seen()).includes('Mars Camp') && !(await seen()).includes('Ring Station'), 'the arrow leads back to Mars Camp');
  await page.screenshot({ path: `${SHOTS}/25b-mars-camp-complete.png` });
  await page.mouse.click(40, 606);
  await sleep(1200);
  check((await seen()).includes('Moon Base'), 'and again to the Moon Base');
  await page.screenshot({ path: `${SHOTS}/24c-moon-base-complete.png` });
  check((await seen()).some((t) => t.endsWith('Universe Legend')), 'the badge shows the top rank');
  await keep('Orbit', 68);
  await sleep(1500);
  check((await seen()).some((t) => t.endsWith('Cosmic Commander')), 'and the longest rank name');
  await page.mouse.click(160, 60);
  await sleep(600);
  await page.screenshot({ path: `${SHOTS}/27-card-longest-rank.png` });
  await page.mouse.click(40, 400);
  await sleep(400);
  await page.mouse.click(160, 60);
  await sleep(600);
  await page.mouse.click(726, 148);
  await waitFor(`window.__wallE.game.scene.isActive('Profile')`, '"Who is playing?" with a long rank name');
  await sleep(700);
  await page.screenshot({ path: `${SHOTS}/27b-who-is-playing-long-rank.png` });
  await page.mouse.click(512, 360);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'back at the hub as Orbit');
  await sleep(700);
  await openParentPage();
  const rows = await page.$$eval('input.treat', (all) => all.length);
  check(rows === 15 && (await page.$$eval('th.place', (h) => h.map((e) => e.textContent).join())) === 'Moon Base,Mars Camp,Ring Station', 'the parent page lists every place with its five buildings');
  await (await page.$('th.place')).evaluate((e) => e.closest('table').scrollIntoView());
  await page.screenshot({ path: `${SHOTS}/28-parent-places.png`, fullPage: true });
  await page.click('#back');
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'back at the hub');
  // As it was before.
  await page.evaluate(async (was) => {
    const st = window.__wallE.store;
    const all = await st.get('profiles', []);
    for (const [tag, map] of [['Orbit', was.orbit], ['Comet', was.comet]]) await st.set('stars.' + all.find((k) => k.tag === tag).id, map);
    window.__wallE.game.scene.start('Hub');
  }, orbitStars);
  await sleep(900);

  // ---- A second "Comet", as if made on another device: a parent joins the two
  await page.evaluate(async () => {
    const st = window.__wallE.store;
    const twin = { id: 'twin', tag: 'comet', age: 6, avatar: 7, createdAt: Date.now() };
    await st.set('profiles', [...(await st.get('profiles', [])), twin]);
    await st.set('stars.twin', { 'make10:2': 3 });
  });
  await openParentPage();
  check((await page.$eval('#join', (e) => e.textContent)).includes('Comet is here twice'), 'the parent page asks about two players with one tag');
  await page.$eval('#join', (e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${SHOTS}/21-parent-join.png` });
  await page.click('#join-go');
  await page.waitForSelector('#parent dialog[open]');
  await page.screenshot({ path: `${SHOTS}/22-parent-join-box.png` });
  await page.keyboard.press('Escape');
  await waitFor(`!document.querySelector('#parent dialog')`, 'Escape closes the box');
  check((await starsOf('comet')) === 3, 'and joins nobody');
  await page.click('button.edit[data-id="twin"]');
  await page.click('#create');
  await page.waitForSelector('#join-go');
  check(true, 'a player can be saved with their own tag, even one that another player has too');
  await page.click('#join-go');
  await page.click('#box-yes');
  await waitFor(`document.querySelector('#family-msg').textContent.startsWith('Comet is one player now')`, 'the two players become one');
  check((await starsOf('Comet')) === 5, 'with the stars of both');
  check((await toSend()).includes('comet'), 'and the join waits to be sent too');
  await page.click('#back');

  // ---- Progress page, as a parent would open it on a phone
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`${URL}progress.html`, { waitUntil: 'load' });
  await page.waitForSelector('#code', { visible: true });
  check(true, 'the progress page asks for the family code');
  await page.type('#code', 'abc');
  await page.click('#open');
  await waitFor(`document.querySelector('#msg').textContent.includes('8 letters')`, 'the progress page refuses a malformed code');
  await page.screenshot({ path: `${SHOTS}/23-progress-page.png` });
  check((await page.$eval('.version', (e) => e.textContent)) === version, 'the progress page shows the same version');

  check(syncCalls.length === 0, 'without a family code nothing was sent to the sync service');

  // ---- The week by game on a phone, from made-up answers: the service of today, then one from before it sent games
  const showFamily = async (withGame) => {
    const phone = await browser.newPage();
    await phone.setViewport({ width: 390, height: 844 });
    phone.on('pageerror', (e) => errors.push(String(e)));
    await phone.evaluateOnNewDocument((games) => {
      const ts = Date.now() - 1000;
      const attempt = (gameId, itemKey) => ({ childId: 'a', ts, responseMs: 900, ...(games ? { gameId, itemKey } : {}) });
      const family = {
        profiles: [
          { id: 'a', tag: 'Comet', age: 6, avatar: 0, createdAt: 1, mergedInto: null },
          { id: 'b', tag: 'Nova', age: 5, avatar: 1, createdAt: 2, mergedInto: null },
        ],
        stars: { a: { 'make10:1': 3, 'make10:6': 1 } },
        skills: [],
        treats: null,
        attempts: [attempt('make10', 'make10:have7'), attempt('make10', 'make10:have8'), attempt('lander', 'lander:m1')],
      };
      window.fetch = async () => new Response(JSON.stringify(family), { headers: { 'Content-Type': 'application/json' } });
    }, withGame);
    await phone.goto(`${URL}progress.html`, { waitUntil: 'load' });
    await phone.waitForSelector('#code', { visible: true });
    await phone.type('#code', 'ABCD-EFGH');
    await phone.click('#open');
    await phone.waitForSelector('#children article');
    return phone;
  };
  const phone = await showFamily(true);
  check((await phone.$$('.by-game tbody tr')).length === 2, 'the progress page shows a row for each game played');
  const states = await phone.$$eval('#children article:first-child .ideas li em', (all) => all.map((e) => e.textContent));
  check(states.length === 17 && states.slice(0, 3).join() === 'learned,practising,not met', 'and each child\'s ideas in order, with their state');
  const unplayed = await phone.$$eval('.not-played', (lines) => lines.map((l) => l.textContent));
  check(unplayed.join(' ') === 'Not played this week: Moon Hopper, Push and Roll.', 'with no list of games for the child who has never played');
  check(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'and it fits a phone');
  await phone.screenshot({ path: `${SHOTS}/24-progress-by-game.png`, fullPage: true });
  // Forget the code, so the next page asks for it again.
  await phone.evaluate(() => localStorage.clear());
  await phone.close();
  const old = await showFamily(false);
  check(!(await old.$('.by-game')) && !(await old.$('.not-played')), 'with no game in the answer, the table is left out');
  check(await old.$('.week'), 'and the minutes each day are still there');
  await old.evaluate(() => localStorage.clear());
  await old.close();

  await learningPaths();
  await pushAndRoll();
  await moonHopper();

  check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  console.log('\nSmoke test passed. Screenshots are in scripts/shots/.');
} catch (e) {
  console.error(String(e));
  if (errors.length) console.error('console errors:', errors.join(' | '));
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
