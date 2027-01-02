/**
 * Who a request is counted against. Cloudflare writes the address itself, so a caller cannot
 * fake it. An IPv6 connection owns a whole block of addresses and can send from any of them,
 * so there the block counts: the first four of its eight groups.
 */
export function callerOf(address: string | null): string {
  if (!address) return 'unknown';
  if (!address.includes(':')) return address;
  // "2001:db8::1" is short for 2001:db8:0:0:0:0:0:1.
  const [before, after] = address.split('::').map((part) => (part ? part.split(':') : []));
  const groups = after ? [...before, ...Array<string>(8 - before.length - after.length).fill('0'), ...after] : before;
  return groups.slice(0, 4).join(':');
}
