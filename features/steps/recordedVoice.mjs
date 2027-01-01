// Steps for a parent's recorded voice. They need a build of the game that has
// recordings. Devices and players come from browser.mjs.

import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { AfterAll, Given, Then, When } from '@cucumber/cucumber';
import { eventually } from '../support/device.mjs';
import { startGame } from '../support/game.mjs';

/** Half a second of silence as an MP3: twenty frames (MPEG-1 Layer III, 128 kbps, 44.1 kHz) with nothing in them. */
function silentMp3() {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  return Buffer.concat(Array(20).fill(frame));
}

const CLIPS = {
  // Said in every round of level 1, whatever the numbers are.
  'how-many-5.mp3': silentMp3(),
  'how-making-5.mp3': Buffer.from('This is not a recording.'),
};

// Built for the first scenario that needs it.
let starting = null;

AfterAll(async () => {
  const game = await starting?.catch(() => null);
  await game?.stop();
});

Given('a parent has recorded only "How many more to make 5?"', async function () {
  starting ??= startGame(CLIPS);
  this.game = await starting;
});

Given('the file they made for "Get 2 stars on Make 10, level 1." is broken', async function () {
  // It is there, so what the device says later is not for want of a file.
  const file = await fetch(`${this.game.url}voice/how-making-5.mp3`);
  assert.equal(await file.text(), 'This is not a recording.');
});

async function switchOff(world, name, button) {
  const device = await world.device(name);
  await device.openParentPage();
  await device.switchSoundOff(button);
  await device.closeParentPage();
  // Opened afresh, so that nothing is left of the sound that was on before.
  await device.reopenHub();
}

Given('a parent has switched the sound effects off on the {word}', async function (name) {
  await switchOff(this, name, '#sound');
});

Given('a parent has switched the voice off on the {word}', async function (name) {
  await switchOff(this, name, '#voice');
});

When('{string} starts Make 10 on the {word}', async function (tag, name) {
  const device = await this.device(name);
  assert.equal((await device.hub()).tag, tag);
  this.blocks = await device.startMake10();
});

/** Waits until the voice has said this, in this order, and nothing else. */
const saysOnly = (device, lines) => eventually(async () => assert.deepEqual(await device.spoken(), lines));

Then(
  'the {word} says "Fill the rocket." and how many blocks there are, and then plays the recording',
  async function (name) {
    await saysOnly(await this.device(name), [`Fill the rocket. We have ${this.blocks}.`, '(recording)']);
  },
);

Then('the {word} says {string} and then {string}', async function (name, first, second) {
  await saysOnly(await this.device(name), [first, second]);
});

Then('the {word} says nothing', async function (name) {
  // Time enough for a voice that would speak: with it on, the first words come at once.
  await sleep(1000);
  assert.deepEqual(await (await this.device(name)).spoken(), []);
});
