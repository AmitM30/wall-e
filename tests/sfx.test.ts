import { afterAll, expect, it, vi } from 'vitest';

/** As much of Web Audio as the engine's noise needs, counting how often its volume is set. */
const volume = { setTargetAtTime: vi.fn(), setValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {}, value: 0 };
const node = () => ({ gain: volume, frequency: { value: 0 }, connect: (to: unknown) => to, start() {}, stop() {} });

class FakeAudio {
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
