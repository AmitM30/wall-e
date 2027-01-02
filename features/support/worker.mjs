import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { unstable_startWorker } from 'wrangler';

const CONFIG = 'worker/wrangler.jsonc';
const WRANGLER = 'node_modules/wrangler/bin/wrangler.js';

/**
 * Runs the real sync Worker on this machine with its own empty database, and
 * resolves once it answers. Port 0 picks a free port.
 *
 * It runs inside this process, not as a spawned `wrangler dev`: that is a tree
 * of processes, and on Windows killing the top one does not stop the others.
 */
export async function startWorker(port = 0) {
  if (port && (await isTaken(port))) throw new Error(`Port ${port} is already in use by another program`);
  const data = await mkdtemp(join(tmpdir(), 'wall-e-d1-'));
  const removeData = () => rm(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  let worker;
  try {
    // The same command a deploy uses, so the migration files are tested too.
    await promisify(execFile)(
      process.execPath,
      [WRANGLER, 'd1', 'migrations', 'apply', 'DB', '--local', '--config', CONFIG, '--persist-to', data],
      { env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } },
    );
    worker = await unstable_startWorker({
      config: CONFIG,
      sendMetrics: false,
      dev: {
        server: { hostname: 'localhost', port },
        persist: data,
        inspector: false,
        watch: false,
        logLevel: 'error',
      },
    });
    await worker.ready;
    const { origin } = await worker.url;
    return {
      url: origin,
      readDatabase: () => readDatabase(join(data, 'v3/d1/miniflare-D1DatabaseObject')),
      async stop() {
        await worker.dispose();
        await removeData();
      },
    };
  } catch (e) {
    await worker?.dispose();
    await removeData();
    throw e;
  }
}

/**
 * Every row of every table of ours, by table name, read from the file behind the
 * local D1 without the Worker in between. The names come from the database, so a
 * table added by a later migration is in here by itself.
 */
function readDatabase(dir) {
  const [file] = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  const db = new DatabaseSync(join(dir, file), { readOnly: true });
  try {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map(({ name }) => name)
      .filter((name) => !/^(sqlite_|_cf_|d1_migrations$)/.test(name));
    return Object.fromEntries(tables.map((name) => [name, db.prepare(`SELECT * FROM "${name}"`).all()]));
  } finally {
    db.close();
  }
}

/**
 * Asked first, because wrangler does not say: on a taken port it restarts for
 * ever, or on Windows quietly takes localhost over from the other program.
 */
export function isTaken(port) {
  return new Promise((resolve) => {
    const socket = connect(port, 'localhost');
    socket.once('error', () => resolve(false));
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
  });
}
