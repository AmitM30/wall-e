import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';

/**
 * Builds the game as it ships and serves it from a folder of its own, so a
 * build in dist/ is never touched or tested by mistake.
 */
export async function startGame() {
  const outDir = await mkdtemp(join(tmpdir(), 'wall-e-game-'));
  const removeFiles = () => rm(outDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  try {
    await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } });
    // The name matters, not only the address: the game talks to the local Worker only from "localhost".
    const server = await preview({ logLevel: 'error', build: { outDir }, preview: { host: 'localhost', port: 0 } });
    return {
      url: server.resolvedUrls.local[0],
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
