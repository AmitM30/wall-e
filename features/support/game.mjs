import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';

/**
 * Builds the game as it ships and serves it from a folder of its own, so a
 * build in dist/ is never touched or tested by mistake. Its only recorded voice
 * lines are the `clips` given here (file name -> content): a scenario must not
 * change its outcome when the family records one more line.
 */
export async function startGame(clips = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'wall-e-game-'));
  const removeFiles = () => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  const outDir = join(folder, 'dist');
  const publicDir = join(folder, 'public');
  const voice = join(publicDir, 'voice');
  try {
    await cp('public', publicDir, { recursive: true, filter: (from) => resolve(from) !== resolve('public/voice') });
    await mkdir(voice);
    for (const [file, content] of Object.entries(clips)) await writeFile(join(voice, file), content);
    const buildIt = () => build({ logLevel: 'error', publicDir, build: { outDir, emptyOutDir: true } });
    await buildIt();
    // The name matters, not only the address: the game talks to the local Worker only from "localhost".
    const server = await preview({ logLevel: 'error', build: { outDir }, preview: { host: 'localhost', port: 0 } });
    return {
      url: server.resolvedUrls.local[0],
      /** Puts a new version in its place, as the deploy workflow does after a merge. Only its version differs. */
      async release() {
        process.env.RELEASE = 'true';
        try {
          await buildIt();
        } finally {
          delete process.env.RELEASE;
        }
      },
      async stop() {
        await server.close();
        await removeFiles();
      },
    };
  } catch (e) {
    await removeFiles();
    throw e;
  }
}
