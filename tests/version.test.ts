import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION, versionText } from '../src/core/version';

describe('the version line', () => {
  it('is the number of commits and the day, in words that are the same everywhere', () => {
    expect(versionText({ commits: 8, day: '2027-01-02' })).toBe('Version 0.8 · 2 Jan 2027');
    expect(versionText({ commits: 31, day: '2027-09-30' })).toBe('Version 0.31 · 30 Sep 2027');
  });

  it('goes up by one step: 0.9, then 0.10', () => {
    const numbers = [9, 10, 100].map((commits) => versionText({ commits, day: '2027-12-31' }).split(' · ')[0]);
    expect(numbers).toEqual(['Version 0.9', 'Version 0.10', 'Version 0.100']);
  });

  it('says "dev" for a build that is not a release, such as this one', () => {
    expect(versionText(null)).toBe('Version dev');
    expect(VERSION).toBe('Version dev');
  });
});

describe('a newer version on the device', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** The game opens with or without a service worker in charge. Counts the news of a newer version. */
  async function open(controller: object | null) {
    const workers = Object.assign(new EventTarget(), { controller });
    vi.stubGlobal('navigator', { serviceWorker: workers });
    vi.resetModules();
    const { newVersionReady } = await import('../src/core/newVersion');
    const news = vi.fn();
    void newVersionReady.then(news);
    const takesOver = async () => {
      workers.dispatchEvent(new Event('controllerchange'));
      await Promise.resolve();
    };
    return { news, takesOver };
  }

  it('is news when it takes over from the version that is open', async () => {
    const { news, takesOver } = await open({});
    expect(news).not.toHaveBeenCalled();
    await takesOver();
    expect(news).toHaveBeenCalledOnce();
  });

  it('is not news on a first visit, until a second version comes', async () => {
    const { news, takesOver } = await open(null);
    await takesOver();
    expect(news).not.toHaveBeenCalled();
    await takesOver();
    expect(news).toHaveBeenCalledOnce();
  });

  it('never comes where the browser has no service workers', async () => {
    vi.stubGlobal('navigator', {});
    vi.resetModules();
    await expect(import('../src/core/newVersion')).resolves.toBeDefined();
  });
});
