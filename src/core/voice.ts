/**
 * Voice for the non-reading band.
 *
 * What is said at one moment is a few lines in a row, and a line is a whole sentence:
 * words spliced into the middle of a sentence sound like a robot. A line plays a parent's
 * recording if there is one, public/voice/<key>.m4a or .mp3, and is otherwise spoken by
 * the device (works offline on iPad and Mac). `npm run voice:list` lists them all.
 */

import { settings } from './settings';
import { audioContext } from './sfx';

export interface Line {
  /** Also the name of the recording, without its .m4a or .mp3. */
  key: string;
  text: string;
}

/** key -> file under public/voice/. vite.config.ts fills this in from the folder. */
declare const __VOICE_CLIPS__: Record<string, string>;

/** How long a child waits for a recording to load, or for the sound to wake up, before the device speaks. */
const LOAD_MS = 3000;
const WAKE_MS = 500;

let voice: SpeechSynthesisVoice | null = null;

/** How long a count waits for the device to say it has finished: this, and a little for each letter. */
const SAID_MS = 850;
const LETTER_MS = 80;
/** And how much longer than a recording lasts. */
const AFTER_CLIP_MS = 500;

/** Told how long a recording lasts, as it starts. */
let clipStarts: ((ms: number) => void) | null = null;

/** Goes up with every `say` and `hush`: what was started under an older number has to stop. */
let turn = 0;
let playing: AudioBufferSourceNode | null = null;
/** Kept while it is spoken: Safari can drop the end event of one that nobody holds. */
let speaking: SpeechSynthesisUtterance | null = null;

function pickVoice(): void {
  if (!('speechSynthesis' in window)) return;
  const all = window.speechSynthesis.getVoices();
  voice =
    all.find((v) => v.lang === 'en-IN') ??
    all.find((v) => v.lang === 'en-GB') ??
    all.find((v) => v.lang.startsWith('en')) ??
    null;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  pickVoice();
  window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

/** Settles what the last `say` returned. */
let settle: (() => void) | null = null;

/**
 * Says these lines one after another, in place of whatever was being said. What it returns
 * settles when the last line has been spoken, or when this is hushed or replaced, and at once
 * with the voice off. It never rejects. Safari can lose the end of a line, so nobody may
 * wait for this without a time limit of their own.
 */
export function say(...lines: Line[]): Promise<void> {
  hush();
  if (!settings.voice) return Promise.resolve();
  return new Promise((done) => {
    settle = done;
    const over = () => done();
    void tell(stretches(lines), turn).then(over, over);
  });
}

/**
 * Says one line of a count, and settles with how long that took, in ms, or with 0 if the page
 * was out of sight meanwhile: that time says nothing about the voice. What comes next in the
 * count waits for this, so that it does not cut the line off. It does not wait for ever for a
 * device that never says it has finished: about a second for a number, and for a recording as
 * long as it lasts.
 */
export function sayThrough(line: Line): Promise<number> {
  const from = Date.now();
  const words = SAID_MS + LETTER_MS * line.text.length;
  return new Promise((done) => {
    let limit: ReturnType<typeof setTimeout>;
    /** What is waited under now: never more than this is reported. */
    let most = 0;
    const page = typeof document === 'undefined' ? null : document;
    let away = page?.hidden ?? false;
    const gone = () => (away = true);
    page?.addEventListener('visibilitychange', gone);
    const over = () => {
      clearTimeout(limit);
      page?.removeEventListener('visibilitychange', gone);
      done(away ? 0 : Math.min(Date.now() - from, most));
    };
    const wait = (ms: number) => {
      clearTimeout(limit);
      most = ms;
      limit = setTimeout(over, ms);
    };
    const said = say(line);
    // A recording has to load first, and then its own length is the measure.
    wait(__VOICE_CLIPS__[line.key] ? LOAD_MS + WAKE_MS + words : words);
    clipStarts = (ms) => wait(ms + AFTER_CLIP_MS);
    void said.then(over);
  });
}

export function hush(): void {
  turn += 1;
  settle?.();
  settle = null;
  playing?.stop();
  playing = null;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

/** One recording, or the words of the lines between two recordings. */
interface Stretch {
  text: string;
  clip?: Promise<AudioBuffer | null>;
}

/** Lines without a recording are joined, so that the device says them in one breath. */
function stretches(lines: Line[]): Stretch[] {
  const all: Stretch[] = [];
  for (const { key, text } of lines) {
    const file = __VOICE_CLIPS__[key];
    const last = all.at(-1);
    // Every recording starts loading now, so that there is no gap before the later ones.
    if (file) all.push({ text, clip: load(file) });
    else if (last && !last.clip) last.text += ` ${text}`;
    else all.push({ text });
  }
  return all;
}

async function tell(all: Stretch[], mine: number): Promise<void> {
  for (const { text, clip } of all) {
    // Nothing is awaited before the device speaks: some browsers only let it start straight from a tap.
    const heard = clip ? await play(clip, mine) : false;
    if (mine !== turn) return;
    if (!heard) await speak(text);
    if (mine !== turn) return;
  }
}

/** A recording, decoded; null if that fails. */
async function load(file: string): Promise<AudioBuffer | null> {
  // Not AbortSignal.timeout, which iPads that stop at iPadOS 15 do not have: see sync.ts.
  const tooSlow = new AbortController();
  setTimeout(() => tooSlow.abort(), LOAD_MS);
  try {
    const response = await fetch(`voice/${file}`, { signal: tooSlow.signal });
    return (await audioContext()?.decodeAudioData(await response.arrayBuffer())) ?? null;
  } catch {
    return null;
  }
}

/** Plays a recording until it ends or is stopped. False if it cannot be heard, and then the device says the line. */
async function play(clip: Promise<AudioBuffer | null>, mine: number): Promise<boolean> {
  const buffer = await clip;
  const ctx = audioContext();
  if (!buffer || !ctx || !(await awake(ctx)) || mine !== turn) return false;
  try {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    // Not through the effects' volume: the voice has its own switch.
    source.connect(ctx.destination);
    const ended = new Promise((done) => (source.onended = done));
    source.start();
    playing = source;
    if (buffer.duration) clipStarts?.(buffer.duration * 1000);
    await ended;
    return true;
  } catch {
    return false;
  }
}

/** Whether the sound is on, after trying to wake it: it stops when the iPad sleeps. */
async function awake(ctx: AudioContext): Promise<boolean> {
  if (ctx.state !== 'running') {
    // Without a tap the browser may leave this unanswered for ever.
    await Promise.race([ctx.resume().catch(() => undefined), new Promise((done) => setTimeout(done, WAKE_MS))]);
  }
  return ctx.state === 'running';
}

/** Until the device has said it, or cannot. */
function speak(text: string): Promise<void> {
  return new Promise((done) => {
    if (!('speechSynthesis' in window)) return done();
    speaking = new SpeechSynthesisUtterance(text);
    if (voice) speaking.voice = voice;
    speaking.rate = 0.9;
    speaking.pitch = 1.1;
    speaking.onend = speaking.onerror = () => done();
    window.speechSynthesis.speak(speaking);
  });
}
