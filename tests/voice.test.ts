import { beforeEach, describe, expect, it, vi } from 'vitest';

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
      buffer: '',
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
