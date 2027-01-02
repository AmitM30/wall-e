import { afterAll, expect, it, vi } from 'vitest';

/** As much of Web Audio as the engine's noise needs, counting how often its volume is set. */
const volume = { setTargetAtTime: vi.fn(), setValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {}, value: 0 };
const started = vi.fn();
const node = () => ({
  gain: volume,
  frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
  connect: (to: unknown) => to,
  start: started,
  stop() {},
});

let asleep: FakeAudio;

class FakeAudio {
  state = 'running';
  constructor() {
    asleep = this;
  }
  createOscillator = node;
  resume = vi.fn((): Promise<void> | undefined => Promise.resolve());
  currentTime = 0;
  sampleRate = 10;
  destination = {};
  createGain = node;
  createBiquadFilter = node;
  createBufferSource = node;
  createBuffer = () => ({ getChannelData: () => new Float32Array(20) });
}

vi.stubGlobal('window', { AudioContext: FakeAudio });
vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
afterAll(() => vi.unstubAllGlobals());

it('sets the volume of the engine only when its level changes', async () => {
  const { sfx } = await import('../src/core/sfx');
  for (const level of [0.6, 0.6, 0.6, 0.6]) sfx.thrustOn(level);
  expect(volume.setTargetAtTime).toHaveBeenCalledTimes(0);
  for (const level of [0.8, 0.8, 0.8, 0.6]) sfx.thrustOn(level);
  expect(volume.setTargetAtTime).toHaveBeenCalledTimes(2);
  sfx.thrustOff();
});

it('makes no short sound while the sound is asleep: they would all sound at once on waking', async () => {
  const { sfx, audioContext } = await import('../src/core/sfx');
  audioContext();
  for (const state of ['suspended', 'interrupted']) {
    asleep.state = state;
    started.mockClear();
    sfx.tap();
    sfx.thud();
    sfx.chime();
    expect(started, state).not.toHaveBeenCalled();
  }
  asleep.state = 'running';
  sfx.tap();
  expect(started).toHaveBeenCalled();
});

it('wakes the sound when a short sound finds it asleep, and drops that one', async () => {
  const { sfx, audioContext } = await import('../src/core/sfx');
  audioContext();
  for (const state of ['suspended', 'interrupted']) {
    asleep.state = state;
    asleep.resume.mockClear();
    started.mockClear();
    sfx.tap();
    expect(asleep.resume, state).toHaveBeenCalled();
    expect(started, state).not.toHaveBeenCalled();
  }
  // Older Safari gives no promise back.
  asleep.resume.mockReturnValueOnce(undefined);
  expect(() => sfx.tap()).not.toThrow();
  asleep.state = 'running';
});
