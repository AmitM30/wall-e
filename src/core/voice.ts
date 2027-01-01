/**
 * Voice for the non-reading band.
 *
 * v0 uses the device's built-in speech (works offline on iPad and Mac).
 * To use a parent's recorded voice instead, drop clips in `public/voice/`
 * and list them in CLIPS: a clip wins over speech whenever its key matches.
 */

import { settings } from './settings';

/** key -> file under public/voice/. Example: 'make-6-4-10': 'make-6-4-10.m4a' */
const CLIPS: Record<string, string> = {};

let voice: SpeechSynthesisVoice | null = null;
let current: HTMLAudioElement | null = null;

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

export function say(text: string, key?: string): void {
  if (!settings.voice) return;
  const clip = key ? CLIPS[key] : undefined;
  if (clip) {
    current?.pause();
    current = new Audio(`voice/${clip}`);
    void current.play().catch(() => undefined);
    return;
  }
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.rate = 0.9;
  u.pitch = 1.1;
  window.speechSynthesis.speak(u);
}

export function hush(): void {
  current?.pause();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
