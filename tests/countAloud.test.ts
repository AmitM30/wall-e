import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** What was said and shown, in order. */
let seen: string[];
/** How long the fake voice takes over a line; Infinity for one that never says it has finished. */
let takes: (text: string) => number;

const line = (n: number) => ({ key: `number-${n}`, text: `${n}.` });
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

let count: typeof import('../src/core/countAloud');
let voice: typeof import('../src/core/voice');

beforeEach(async () => {
  vi.useFakeTimers();
  seen = [];
  takes = () => 650;
  let timer: ReturnType<typeof setTimeout>;
  vi.stubGlobal('__VOICE_CLIPS__', {});
  vi.stubGlobal('window', {
    speechSynthesis: {
      getVoices: () => [],
      speak(words: { text: string; onend: () => void }) {
        seen.push(`say ${words.text} at ${Date.now() - start}`);
        if (takes(words.text) === Infinity) return;
        timer = setTimeout(() => {
          seen.push(`said ${words.text}`);
          words.onend();
        }, takes(words.text));
      },
      // Whatever had not ended is lost.
      cancel: () => clearTimeout(timer),
    },
  });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(readonly text: string) {}
    },
  );
  vi.resetModules();
  count = await import('../src/core/countAloud');
  voice = await import('../src/core/voice');
  start = Date.now();
});
let start = 0;
afterEach(() => void vi.useRealTimers());

const run = async (beat: number, alive = () => true) => {
  const done = count.countAloud([line(1), line(2), line(3)], (i) => seen.push(`show ${i + 1}`), { beat, pause, alive });
  await vi.runAllTimersAsync();
  await done;
};
const times = () => seen.filter((s) => s.startsWith('say ')).map((s) => Number(s.split(' at ')[1]));

describe('counting out loud', () => {
  it('shows each as it is said, and hears it out before the next', async () => {
    await run(420);
    expect(seen.map((s) => s.split(' at ')[0])).toEqual(
      [1, 2, 3].flatMap((n) => [`show ${n}`, `say ${n}.`, `said ${n}.`]),
    );
  });

  it('keeps to its beat when the voice is quicker', async () => {
    await run(900);
    expect(times()).toEqual([0, 900, 1800]);
  });

  it('slows to a slow voice, and stays slow when one number is shorter', async () => {
    takes = (text) => (text === '1.' ? 1000 : 500);
    await run(420);
    expect(times()).toEqual([0, 1000, 2000]);
  });

  it('goes on after about a second when the device never says it has finished', async () => {
    takes = () => Infinity;
    await run(420);
    expect(times()[1]).toBeGreaterThanOrEqual(900);
    expect(times()[1]).toBeLessThan(1300);
  });

  it('stops when it is no longer wanted', async () => {
    await run(420, () => seen.length === 0);
    expect(times()).toEqual([0]);
  });

  it('says how long a line took', async () => {
    const took = voice.sayThrough(line(7));
    await vi.runAllTimersAsync();
    expect(await took).toBe(650);
  });
});
