// Writes voice-lines.md, the list of lines a parent can record for Make 10 and the
// badges, and says how many are recorded so far.
// Usage: npm run voice:list

import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveConfig, runnerImport } from 'vite';

/** The list as it is written to voice-lines.md. It holds no progress, so a new clip never changes it. */
export function voiceList(groups) {
  const tables = groups.map(({ title, lines }, i) =>
    [
      `## ${i + 1}. ${title} (${lines.length})\n`,
      '| Key | Say this | File name |',
      '| --- | --- | --- |',
      ...lines.map(({ key, text }) => `| ${key} | ${text} | \`${key}.m4a\` |`),
    ].join('\n'),
  );
  return `# Voice lines to record

<!-- Made by "npm run voice:list" from the lines in the code. Do not change it by hand. -->

Record each line as a clip of its own, and trim the silence at both ends: lines are played one after another.
Voice Memos on an iPhone gives .m4a files, and .mp3 works too. Name each file exactly as the table says and put it in \`public/voice/\`.
The device speaks every line without a clip, so you can stop whenever you like; the end of a group is the best place.
To hear your clips, run \`npm run dev\` and play. If it was already running, start it again so that it finds new files.

${tables.join('\n\n')}
`;
}

/** Files that will never play, because they are not named after a line (or the same line has another file). */
export function strayFiles(groups, clips, files) {
  const used = groups.flatMap((g) => g.lines).map((l) => clips[l.key]);
  return files.filter((f) => !f.startsWith('.') && !used.includes(f));
}

async function main() {
  const { module } = await runnerImport('./src/games/make10/lines.ts');
  const groups = module.lineGroups();
  writeFileSync('voice-lines.md', voiceList(groups));

  // The same map the game is built with.
  const { define, publicDir } = await resolveConfig({}, 'build');
  const clips = JSON.parse(define.__VOICE_CLIPS__);
  const folder = join(publicDir, 'voice');
  const done = (lines) => lines.filter((l) => l.key in clips).length;
  const all = groups.flatMap((g) => g.lines);
  console.log(`voice-lines.md lists ${all.length} lines. Recorded so far: ${done(all)}.\n`);
  groups.forEach(({ title, lines }, i) => {
    const count = done(lines);
    console.log(`${i + 1}. ${title}: ${count === lines.length ? 'complete' : `${count} of ${lines.length}`}`);
  });
  const stray = strayFiles(groups, clips, existsSync(folder) ? readdirSync(folder) : []);
  if (stray.length > 0) {
    console.log(`\nThese files in public/voice/ never play. Check their names against voice-lines.md:\n  ${stray.join('\n  ')}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
