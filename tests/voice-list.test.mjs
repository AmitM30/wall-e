import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { strayFiles, voiceList } from '../scripts/voice-list.mjs';
import { lineGroups } from '../src/games/make10/lines';

describe('voice-lines.md and public/voice/', () => {
  it('lists the lines as they are in the code', () => {
    const file = readFileSync('voice-lines.md', 'utf8').replaceAll('\r\n', '\n');
    expect(file === voiceList(lineGroups()), 'voice-lines.md is out of date: run "npm run voice:list"').toBe(true);
  });

  it('holds no recording that would never play', () => {
    const files = existsSync('public/voice') ? readdirSync('public/voice') : [];
    const stray = strayFiles(lineGroups(), __VOICE_CLIPS__, files);
    expect(stray, `No line in voice-lines.md plays these files in public/voice/: ${stray.join(', ')}`).toEqual([]);
  });

  it('finds a file with a wrong name, a wrong ending, or a double', () => {
    const clips = { 'too-many': 'too-many.mp3', 'fil-rocket': 'fil-rocket.m4a' };
    const files = ['.DS_Store', 'fil-rocket.m4a', 'have-1.wav', 'too-many.m4a', 'too-many.mp3'];
    expect(strayFiles(lineGroups(), clips, files)).toEqual(['fil-rocket.m4a', 'have-1.wav', 'too-many.m4a']);
  });
});
