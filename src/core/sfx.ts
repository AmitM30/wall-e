/**
 * All sound is synthesised with Web Audio, so there are no audio files to
 * ship or cache. Swap these for recorded samples later if wanted.
 */

import { settings } from './settings';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let thrustNode: { src: AudioBufferSourceNode; gain: GainNode; level: number } | null = null;
let humNode: { oscs: OscillatorNode[]; gain: GainNode } | null = null;
let rollNode: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
let noiseBuf: AudioBuffer | null = null;

/** The game's one audio context. The voice plays through it too, so it is there even with the effects off. */
export function audioContext(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
  }
  return ctx;
}

/** The context for the effects, or null when they are switched off. */
const ac = (): AudioContext | null => (settings.sound ? audioContext() : null);

/**
 * The context for a sound that is over in a moment, or null when it could not be heard now. One
 * set while the sound sleeps would wait, and all that waited would sound at once on waking. The
 * sound is asked to wake all the same: some iPads may only allow that as a finger lifts.
 */
export function playable(): AudioContext | null {
  const c = ac();
  if (!c || c.state === 'running') return c;
  unlockAudio();
  return null;
}

/** Call from the first tap: browsers keep audio locked until a gesture. */
export function unlockAudio(): void {
  const c = audioContext();
  // Not only "suspended": Safari says "interrupted" after the iPad slept.
  // Older Safari may give no promise back.
  if (c && c.state !== 'running') c.resume()?.catch(() => undefined);
}

function noise(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function tone(
  freq: number,
  dur: number,
  type: OscillatorType = 'sine',
  gain = 0.15,
  delay = 0,
  slideTo?: number,
): void {
  const c = playable();
  if (!c || !master) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function burst(dur: number, gain: number, from: number, to: number, delay = 0): void {
  const c = playable();
  if (!c || !master) return;
  const t0 = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(from, t0);
  f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

/** What a wheel sounds like on each ground: the ring of ice, the rumble of grass, the crunch of sand. */
const ROLLING = {
  ice: { type: 'highpass', hz: 5200, loud: 0.07 },
  grass: { type: 'lowpass', hz: 420, loud: 0.3 },
  sand: { type: 'bandpass', hz: 1500, loud: 0.34 },
} as const;

const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];

export const sfx = {
  /** Block clicks into a slot; pitch climbs with each block. */
  snap(i = 0): void {
    tone(330 * 2 ** (SCALE[i % SCALE.length] / 12), 0.09, 'square', 0.07);
  },
  pick(): void {
    tone(520, 0.06, 'triangle', 0.08);
  },
  /** The air pusher letting go. */
  puff(): void {
    burst(0.3, 0.4, 2800, 250);
    tone(150, 0.18, 'sine', 0.1, 0, 60);
  },
  boing(): void {
    tone(320, 0.28, 'sine', 0.16, 0, 110);
  },
  tap(): void {
    tone(660, 0.05, 'triangle', 0.08);
  },
  chime(): void {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, i * 0.09));
  },
  fanfare(): void {
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, i * 0.11));
  },
  launch(): void {
    burst(2.2, 0.5, 300, 2400);
    tone(70, 2.0, 'sawtooth', 0.12, 0, 220);
  },
  crash(): void {
    burst(0.9, 0.6, 3000, 120);
    tone(160, 0.6, 'sawtooth', 0.18, 0, 40);
  },
  touchdown(): void {
    burst(0.35, 0.25, 900, 200);
    tone(196, 0.18, 'sine', 0.14);
  },
  /** The rumble of a rolling cart, on this ground. `speed` is 0 to 1. Call again as either changes. */
  roll(ground: keyof typeof ROLLING, speed: number): void {
    const c = ac();
    if (!c || !master) return;
    if (!rollNode) {
      const src = c.createBufferSource();
      src.buffer = noise(c);
      src.loop = true;
      const filter = c.createBiquadFilter();
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      src.connect(filter).connect(gain).connect(master);
      src.start();
      rollNode = { src, gain, filter };
    }
    const { type, hz, loud } = ROLLING[ground];
    rollNode.filter.type = type;
    rollNode.filter.frequency.value = hz * (0.6 + 0.4 * speed);
    rollNode.gain.gain.setTargetAtTime(Math.max(0.0001, loud * Math.min(1, speed)), c.currentTime, 0.04);
  },
  rollOff(): void {
    const c = ctx;
    if (!c || !rollNode) return;
    const { src, gain } = rollNode;
    rollNode = null;
    gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.03);
    src.stop(c.currentTime + 0.2);
  },
  /** A soft bump: the bale, or a crate set down. */
  thud(): void {
    burst(0.25, 0.3, 500, 90);
    tone(110, 0.2, 'sine', 0.2, 0, 55);
  },
  /** The engine's noise, softer when it pushes less: `level` is 0 to 1. Call again to change it. */
  thrustOn(level = 1): void {
    // Called at every frame of a burn: the volume is only touched when it changes.
    if (thrustNode && ctx && thrustNode.level !== level) {
      thrustNode.level = level;
      thrustNode.gain.gain.setTargetAtTime(0.35 * level, ctx.currentTime, 0.05);
    }
    const c = ac();
    if (!c || !master || thrustNode) return;
    const src = c.createBufferSource();
    src.buffer = noise(c);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 700;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.35 * level, 0.001), c.currentTime + 0.05);
    src.connect(f).connect(gain).connect(master);
    src.start();
    thrustNode = { src, gain, level };
  },
  thrustOff(): void {
    const c = ctx;
    if (!c || !thrustNode) return;
    const { src, gain } = thrustNode;
    thrustNode = null;
    gain.gain.cancelScheduledValues(c.currentTime);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.08);
    src.stop(c.currentTime + 0.1);
  },
  /** A soft hum for as long as two things are in balance. */
  humOn(): void {
    const c = ac();
    if (!c || !master || humNode) return;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.09, c.currentTime + 0.25);
    gain.connect(master);
    // Two notes a fifth apart.
    const oscs = [220, 330].map((freq) => {
      const osc = c.createOscillator();
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start();
      return osc;
    });
    humNode = { oscs, gain };
  },
  humOff(): void {
    const c = ctx;
    if (!c || !humNode) return;
    const { oscs, gain } = humNode;
    humNode = null;
    gain.gain.cancelScheduledValues(c.currentTime);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.12);
    oscs.forEach((osc) => osc.stop(c.currentTime + 0.15));
  },
};
