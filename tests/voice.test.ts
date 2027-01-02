import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** What was heard, in order: spoken words as they are, a recording as its file in brackets. */
let heard: string[];
/** Ends whatever is being spoken or played now. */
let finish: () => void;
/** The recordings being loaded: call one to let it arrive. */
let arrivals: (() => void)[];
let sound: 'running' | 'suspended';
/** Whether the browser lets a sleeping context wake up. */
let wakes: boolean;

class FakeContext {
  destination = {};
  get state() {
    return sound;
  }
  createGain() {
    return { gain: {}, connect() {} };
  }
  resume() {
    if (!wakes) return new Promise(() => undefined);
    sound = 'running';
    return Promise.resolve();
  }
  async decodeAudioData(file: string) {
    if (file.includes('broken')) throw new Error('not audio');
    return file;
  }
  createBufferSource() {
    const source = {
      buffer: '' as string & { duration?: number },
      onended: () => undefined as void,
      connect() {},
      start() {
        heard.push(`[${source.buffer}]`);
        finish = () => source.onended();
      },
      stop() {
        heard.push('stop');
        source.onended();
      },
    };
    return source;
  }
}

const speechSynthesis = {
  getVoices: () => [],
  speak(words: { text: string; onend: () => void }) {
    heard.push(words.text);
    finish = () => words.onend();
  },
  cancel() {},
};

const line = (key: string) => ({ key, text: `${key}.` });
const settle = () => new Promise((done) => setTimeout(done));
async function next() {
  finish();
  await settle();
}

let voice: typeof import('../src/core/voice');
let settings: { sound: boolean; voice: boolean };

beforeEach(async () => {
  heard = [];
  arrivals = [];
  sound = 'running';
  wakes = true;
  vi.stubGlobal('window', { speechSynthesis, AudioContext: FakeContext });
  // As on an iPad that stops at iPadOS 15: no AbortSignal.timeout.
  vi.stubGlobal('AbortSignal', {});
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(readonly text: string) {}
    },
  );
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('missing')) throw new Error('no connection');
    if (url.includes('slow')) await new Promise<void>((arrive) => arrivals.push(arrive));
    return { arrayBuffer: async () => url.replace('voice/', '') };
  });
  const files = ['clip-1', 'clip-2', 'broken', 'missing', 'slow'].map((key) => [key, `${key}.mp3`]);
  vi.stubGlobal('__VOICE_CLIPS__', Object.fromEntries(files));
  // Fresh modules, so that no test inherits what another was saying.
  vi.resetModules();
  voice = await import('../src/core/voice');
  ({ settings } = await import('../src/core/settings'));
});

describe('without recordings', () => {
  it('says all the lines in one breath, at once', () => {
    voice.say(line('a'), line('b'), line('c'));
    expect(heard).toEqual(['a. b. c.']);
  });
});

describe('with recordings', () => {
  it('plays them in their place, each after the one before, and joins the lines between', async () => {
    voice.say(line('a'), line('b'), line('clip-1'), line('clip-2'), line('c'), line('d'));
    await settle();
    expect(heard).toEqual(['a. b.']);
    await next();
    expect(heard).toEqual(['a. b.', '[clip-1.mp3]']);
    await next();
    expect(heard).toEqual(['a. b.', '[clip-1.mp3]', '[clip-2.mp3]']);
    await next();
    expect(heard).toEqual(['a. b.', '[clip-1.mp3]', '[clip-2.mp3]', 'c. d.']);
  });

  it.each(['broken', 'missing'])('speaks a %s one instead, and goes on', async (key) => {
    voice.say(line(key), line('clip-1'));
    await settle();
    expect(heard).toEqual([`${key}.`]);
    await next();
    expect(heard).toEqual([`${key}.`, '[clip-1.mp3]']);
  });

  it('plays them with the sound effects off', async () => {
    settings.sound = false;
    voice.say(line('clip-1'));
    await settle();
    expect(heard).toEqual(['[clip-1.mp3]']);
  });

  it('wakes the sound when it was asleep', async () => {
    sound = 'suspended';
    voice.say(line('clip-1'));
    await settle();
    expect(heard).toEqual(['[clip-1.mp3]']);
  });

  it('speaks them when the sound does not wake', async () => {
    sound = 'suspended';
    wakes = false;
    voice.say(line('clip-1'));
    await vi.waitFor(() => expect(heard).toEqual(['clip-1.']), 2000);
  });
});

describe('telling when it has finished', () => {
  /** Whether what `say` returned has settled. */
  const watch = (said: Promise<void>) => {
    const state = { done: false };
    void said.then(() => (state.done = true));
    return state;
  };

  it('settles after the last line, spoken or played, and not before', async () => {
    const said = watch(voice.say(line('a'), line('clip-1'), line('b')));
    await settle();
    await next();
    await next();
    expect(heard).toEqual(['a.', '[clip-1.mp3]', 'b.']);
    expect(said.done).toBe(false);
    await next();
    expect(said.done).toBe(true);
  });

  it.each(['a', 'clip-1', 'slow'])('settles when hushed during %s, though nothing says it ended', async (key) => {
    const said = watch(voice.say(line(key)));
    await settle();
    expect(said.done).toBe(false);
    voice.hush();
    await settle();
    expect(said.done).toBe(true);
  });

  it('settles when other lines take its place, which are waited for on their own', async () => {
    const first = watch(voice.say(line('a')));
    const second = watch(voice.say(line('b')));
    await settle();
    expect([first.done, second.done]).toEqual([true, false]);
    await next();
    expect(second.done).toBe(true);
  });

  it('settles at once with the voice off', async () => {
    settings.voice = false;
    const said = watch(voice.say(line('a')));
    await settle();
    expect(said.done).toBe(true);
  });

  it('settles, and does not reject, when the device cannot speak', async () => {
    vi.spyOn(speechSynthesis, 'speak').mockImplementationOnce(() => {
      throw new Error('no voice');
    });
    await expect(voice.say(line('a'))).resolves.toBeUndefined();
  });
});

describe('hearing a line of a count out', () => {
  it('waits for a recording as long as it lasts, not as long as a number takes the device', async () => {
    vi.useFakeTimers();
    try {
      const state = { done: false };
      // The fake recording is 3 seconds long, and says it has ended only when told to.
      vi.spyOn(FakeContext.prototype, 'decodeAudioData').mockResolvedValue(
        Object.assign(new String('clip-1.mp3'), { duration: 3 }) as unknown as string,
      );
      void voice.sayThrough(line('clip-1')).then(() => (state.done = true));
      await vi.advanceTimersByTimeAsync(3300);
      expect(state.done).toBe(false);
      await vi.advanceTimersByTimeAsync(300);
      expect(state.done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('how long a line of a count is said to have taken', () => {
  /** A page that can be put out of sight. */
  const page = () => {
    let heard: (() => void) | null = null;
    const doc = {
      hidden: false,
      addEventListener: (_: string, call: () => void) => (heard = call),
      removeEventListener: () => (heard = null),
    };
    vi.stubGlobal('document', doc);
    return {
      away(ms: number) {
        doc.hidden = true;
        heard?.();
        // The clock goes on, and no timer runs: the page is asleep.
        vi.setSystemTime(Date.now() + ms);
        doc.hidden = false;
        heard?.();
      },
    };
  };
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const took = (key: string) => {
    const got: { ms?: number } = {};
    void voice.sayThrough(line(key)).then((ms) => (got.ms = ms));
    return got;
  };

  it('is never more than it was waited under', async () => {
    const got = took('a');
    vi.setSystemTime(Date.now() + 20_000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(got.ms).toBeGreaterThan(0);
    expect(got.ms).toBeLessThan(1200);
  });

  it('is nothing at all when the page was away meanwhile', async () => {
    const sight = page();
    const got = took('a');
    sight.away(20_000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(got.ms).toBe(0);
  });

  it('allows a recording the time to load on top of the time of a line', async () => {
    const got = took('slow');
    // Past what the words alone are given, and still loading.
    await vi.advanceTimersByTimeAsync(3000);
    expect(got.ms).toBeUndefined();
    await vi.advanceTimersByTimeAsync(3000);
    expect(got.ms).toBeDefined();
  });
});

describe('falling silent', () => {
  it('hush stops the device, and the lines after it', async () => {
    const cancel = vi.spyOn(speechSynthesis, 'cancel');
    voice.say(line('a'), line('clip-1'));
    cancel.mockClear();
    voice.hush();
    expect(cancel).toHaveBeenCalled();
    await next();
    expect(heard).toEqual(['a.']);
  });

  it('hush stops a recording, and the lines after it', async () => {
    voice.say(line('clip-1'), line('a'));
    await settle();
    voice.hush();
    await settle();
    expect(heard).toEqual(['[clip-1.mp3]', 'stop']);
  });

  it('hush stops a recording that is still loading', async () => {
    voice.say(line('slow'), line('a'));
    await settle();
    voice.hush();
    arrivals[0]();
    await settle();
    expect(heard).toEqual([]);
  });

  it('a new line takes the place of the old ones, spoken or loading', async () => {
    voice.say(line('a'), line('clip-1'));
    voice.say(line('slow'));
    await next();
    voice.say(line('b'));
    arrivals[0]();
    await settle();
    expect(heard).toEqual(['a.', 'b.']);
  });

  it('says nothing with the voice off', async () => {
    settings.voice = false;
    voice.say(line('a'), line('clip-1'));
    await settle();
    expect(heard).toEqual([]);
  });
});
