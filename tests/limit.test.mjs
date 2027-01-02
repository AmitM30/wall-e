import { describe, expect, it, vi } from 'vitest';
import { callerOf } from '../worker/src/caller.ts';
import service from '../worker/src/index.ts';

describe('who a request is counted against', () => {
  it('counts an IPv4 address as it is', () => {
    expect(callerOf('203.0.113.7')).toBe('203.0.113.7');
  });

  it('counts a whole IPv6 connection as one, however its addresses are written', () => {
    const home = '2001:db8:1:2';
    for (const end of ['::1', '::abcd:1', ':9:8:7:6', ':0:0:0:1']) expect(callerOf(home + end)).toBe(home);
    expect(callerOf('2001:db8:1:3::1')).not.toBe(home);
    expect(callerOf('2001:db8::1')).toBe('2001:db8:0:0');
    expect(callerOf('::1')).toBe('0:0:0:0');
  });

  it('counts requests without an address together', () => {
    expect(callerOf(null)).toBe('unknown');
  });
});

describe('the limit', () => {
  const ask = (limit) => {
    const request = new Request('https://service.test/v1/nothing', { headers: { 'CF-Connecting-IP': '2001:db8:1:2::1' } });
    // Nothing at this path, so the database is never asked.
    return service.fetch(request, { DB: null, LIMITER: { limit } });
  };

  it('asks about the connection, and lets it through', async () => {
    const limit = vi.fn(async () => ({ success: true }));
    expect((await ask(limit)).status).toBe(404);
    expect(limit).toHaveBeenCalledWith({ key: '2001:db8:1:2' });
  });

  it('turns it away when there were too many', async () => {
    expect((await ask(async () => ({ success: false }))).status).toBe(429);
  });

  it('lets it through when the limit itself is broken: sync matters more', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await ask(async () => Promise.reject(new Error('no limiter')))).status).toBe(404);
    expect(quiet).toHaveBeenCalledOnce();
    quiet.mockRestore();
  });
});
