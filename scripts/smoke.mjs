// End-to-end smoke test: plays one round of each game in headless Chrome.
// Usage: npm run build && npm run smoke
// Set CHROME to your Chrome binary if it is not found automatically.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const PORT = 4179;
const URL = `http://localhost:${PORT}/`;
const SHOTS = 'scripts/shots';
const chrome =
  process.env.CHROME ??
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find((p) => existsSync(p));
if (!chrome) throw new Error('Chrome not found. Set CHROME=/path/to/chrome');

mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
let browser;
const errors = [];

function check(cond, label) {
  if (!cond) throw new Error(`FAILED: ${label}`);
  console.log(`ok  ${label}`);
}

try {
  await sleep(1500);
  browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--mute-audio', '--no-proxy-server', '--window-size=1024,768'],
    defaultViewport: { width: 1024, height: 768 },
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL, { waitUntil: 'load' });

  const scene = (key) => `window.__wallE.game.scene.getScene('${key}')`;
  const active = (key) => page.evaluate(`window.__wallE.game.scene.isActive('${key}')`);
  const waitFor = async (expr, label, ms = 15000) => {
    await page.waitForFunction(expr, { timeout: ms }).catch(() => {
      throw new Error(`FAILED (timeout): ${label}`);
    });
    console.log(`ok  ${label}`);
  };

  // ---- Hub
  await waitFor(`window.__wallE && window.__wallE.game.scene.isActive('Hub')`, 'hub opens');
  await sleep(600);
  await page.screenshot({ path: `${SHOTS}/1-hub.png` });

  // ---- Make-10: one wrong stack, then the right one
  await page.mouse.click(282, 290);
  await waitFor(`${scene('Make10')}.busy === false`, 'make-10 round is ready');
  check(await active('Make10'), 'make-10 scene is active');
  const round = await page.evaluate(`(() => {
    const s = ${scene('Make10')};
    return { have: s.round.item.have, need: s.round.item.need, target: s.round.item.target,
             stacks: s.stacks.map((k) => ({ n: k.n, x: k.homeX, y: k.homeY })) };
  })()`);
  check(round.have + round.need === round.target, `round is a bond: ${round.have} + ${round.need} = ${round.target}`);
  check(round.stacks.some((k) => k.n === round.need), 'the right stack is on offer');
  await sleep(700);
  await page.screenshot({ path: `${SHOTS}/2-make10-round.png` });

  const drag = async (st) => {
    await page.mouse.move(st.x, st.y);
    await page.mouse.down();
    await page.mouse.move(600, 500, { steps: 6 });
    await page.mouse.move(300, 480, { steps: 8 });
    await page.mouse.up();
  };
  const wrong = round.stacks.find((k) => k.n !== round.need);
  await drag(wrong);
  await sleep(900);
  await page.screenshot({ path: `${SHOTS}/3-make10-wrong.png` });
  check((await page.evaluate(`${scene('Make10')}.launches`)) === 0, 'a wrong stack does not launch');
  await waitFor(`${scene('Make10')}.busy === false`, 'wrong stack bounces back');

  await drag(round.stacks.find((k) => k.n === round.need));
  await sleep(1300);
  await page.screenshot({ path: `${SHOTS}/4-make10-right.png` });
  await waitFor(`${scene('Make10')}.launches === 1`, 'the right stack launches the rocket');
  await sleep(2200);
  await page.screenshot({ path: `${SHOTS}/5-make10-next.png` });

  // ---- Lander: input path, then a full landing
  await page.mouse.click(48, 48);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'home button returns to the hub');
  await sleep(300);
  await page.mouse.click(742, 290);
  await waitFor(`${scene('Lander')}.phase === 'select'`, 'lander mission select opens');
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/6-lander-select.png` });
  await page.mouse.click(170, 390);
  await waitFor(`${scene('Lander')}.phase === 'brief'`, 'mission brief opens');
  await sleep(200);
  await page.screenshot({ path: `${SHOTS}/7-lander-brief.png` });
  await page.mouse.click(512, 520);
  await waitFor(`${scene('Lander')}.phase === 'flying'`, 'flight starts');

  await sleep(800);
  await page.mouse.move(512, 300);
  await page.mouse.down();
  await sleep(350);
  check(await page.evaluate(`${scene('Lander')}.s.burning`), 'holding the screen fires the engine');
  await page.screenshot({ path: `${SHOTS}/8-lander-burning.png` });
  await page.mouse.up();
  await sleep(100);
  check(!(await page.evaluate(`${scene('Lander')}.s.burning`)), 'letting go stops the engine');

  // Fly the rest with a "brake late" pilot driving the same flag the input sets.
  await page.evaluate(`(() => {
    const sc = ${scene('Lander')};
    const id = setInterval(() => {
      if (sc.phase !== 'flying') { clearInterval(id); sc.wantBurn = false; return; }
      const m = sc.mission, st = sc.s, fall = -st.v;
      const a = m.thrust / m.mass - m.g;
      sc.wantBurn = fall > 1 && (fall * fall - 1) / (2 * a) >= st.h - 0.6;
    }, 4);
  })()`);
  await waitFor(`${scene('Lander')}.phase === 'debrief'`, 'flight ends in a debrief', 30000);
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/9-lander-debrief.png` });
  const done = await page.evaluate(`${scene('Lander')}.completed`);
  check(done.includes(1), 'a soft landing completes mission 1');

  await page.mouse.click(48, 48);
  await waitFor(`window.__wallE.game.scene.isActive('Hub')`, 'back at the hub');
  await sleep(1200);
  await page.screenshot({ path: `${SHOTS}/10-hub-after.png` });

  // ---- Parent page
  await page.mouse.click(980, 44);
  await page.waitForSelector('#gate');
  const sum = await page.$eval('#parent p', (p) => p.textContent);
  const [a, b] = sum.match(/\d+/g).map(Number);
  await page.type('#gate', String(a * b));
  await page.click('#go');
  await page.waitForSelector('#export');
  await sleep(200);
  await page.screenshot({ path: `${SHOTS}/11-parent.png` });
  console.log('ok  parent page opens behind the maths gate');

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
