import { createServer, request } from 'node:http';
import { randomAddress } from './service.mjs';
import { isTaken, startWorker } from './worker.mjs';

/**
 * The sync service as the devices reach it: through a network that has an address. In production
 * Cloudflare writes that address on each request. Here this relay does, because a browser cannot:
 * the game's own CORS rules would refuse the header. A request that has one already keeps it.
 */
export async function startNetwork(port) {
  if (await isTaken(port)) throw new Error(`Port ${port} is already in use by another program`);
  const worker = await startWorker();
  const relay = createServer((incoming, outgoing) => {
    const headers = { 'cf-connecting-ip': network.address, ...incoming.headers };
    const forward = request(worker.url + incoming.url, { method: incoming.method, headers }, (answer) => {
      outgoing.writeHead(answer.statusCode, answer.headers);
      answer.pipe(outgoing);
    });
    forward.on('error', () => outgoing.destroy());
    incoming.pipe(forward);
  });
  const network = {
    url: `http://localhost:${port}`,
    /** Where the devices are calling from. */
    address: randomAddress(),
    /** A new address, as when the family's router is given one: nothing has been sent from it yet. */
    move() {
      network.address = randomAddress();
    },
    async stop() {
      relay.closeAllConnections();
      relay.close();
      await worker.stop();
    },
  };
  await new Promise((listening) => relay.listen(port, 'localhost', listening));
  return network;
}
