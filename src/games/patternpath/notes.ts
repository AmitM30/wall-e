import { settings } from '../../core/settings';
import { audioContext } from '../../core/sfx';
import { KINDS, type Cell } from './pattern';

/**
 * Each kind of block has a note, and a stack sounds higher the taller it is, so that a road
 * plays as a little tune and a wrong block is heard.
 */

/** In the order of KINDS: circle, star, wave, triangle. */
const KIND_HZ = [523, 880, 392, 659];
/** A five-note scale, for stacks of 1 to 9. */
const STACK_HZ = [392, 440, 523, 587, 659, 784, 880, 1047, 1175];

export const noteOf = (cell: Cell): number => (typeof cell === 'number' ? STACK_HZ[cell - 1] : KIND_HZ[KINDS.indexOf(cell)]);

function voice(hz: number, type: OscillatorType, peak: number, dur: number, slideTo?: number): void {
  const c = settings.sound ? audioContext() : null;
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function playNote(cell: Cell): void {
  voice(noteOf(cell), 'triangle', 0.16, 0.32);
}

/** A block in the wrong place: its note, sagging, with another a little off beside it. */
export function playSour(cell: Cell): void {
  const hz = noteOf(cell);
  voice(hz, 'sawtooth', 0.07, 0.55, hz * 0.7);
  voice(hz * 1.07, 'square', 0.05, 0.55, hz * 0.72);
}
