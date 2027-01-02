import { describe, expect, it, vi } from 'vitest';

// The drawings only need the colours: Phaser itself wants a browser.
vi.mock('phaser', () => ({}));

const { gameArt } = await import('../src/scenes/gameArt');

describe('the drawing of Pattern Path on the hub', () => {
  it('has its outline and the block that comes down over the hole in the road', () => {
    const calls: [string, ...number[]][] = [];
    const g: object = new Proxy({}, { get: (_, name: string) => (...a: number[]) => (calls.push([name, ...a]), g) });
    gameArt('pattern-path').draw(g as never);
    const blocks = calls.filter(([name]) => name === 'fillRoundedRect');
    const road = blocks.filter(([, , y]) => y === 13).map(([, x]) => x);
    const hole = road[0] + 48;
    expect(road).toEqual([hole - 48, hole + 48]);
    expect(blocks.filter(([, , y]) => y !== 13).map(([, x]) => x)).toEqual([hole]);
    expect(calls.find(([name]) => name === 'strokeRect')![1]).toBe(hole + 2);
  });
});
