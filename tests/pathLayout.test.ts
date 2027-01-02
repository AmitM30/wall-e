import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/core/catalog';
import { pathLayout } from '../src/core/pathLayout';

const SCREEN = 1024;
/** Under the title, and above the ground of Make 10. */
const TOP = 150;
const BOTTOM = 690;
const COUNTS = [3, 4, 5, 6, 7, 8, 9, 10];

interface Box {
  what: string;
  stop: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const LINE = 1.3;
/** Wider than these letters are in the system's own font. */
const LETTER = 0.58;

/** The room each stop, its three stars and its name take; a name may have two lines. */
function boxes(count: number): Box[] {
  const { stops, r, starR, starsY, nameY, nameW, nameSize } = pathLayout(count, SCREEN);
  return stops.flatMap(({ x, y }, stop) => {
    const box = (what: string, w: number, top: number, h: number): Box => ({
      what,
      stop,
      left: x - w / 2,
      right: x + w / 2,
      top: y + top,
      bottom: y + top + h,
    });
    return [
      // The ring is 6 wide, half of it outside.
      box('stop', 2 * r + 6, -r - 3, 2 * r + 6),
      box('stars', 6.8 * starR, starsY - starR, 2 * starR),
      box('name', nameW, nameY, 2 * LINE * nameSize),
    ];
  });
}

const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

describe('a level path', () => {
  it.each(COUNTS)('of %i stops has nothing on top of anything else', (count) => {
    const all = boxes(count);
    expect(all).toHaveLength(3 * count);
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) expect(apart(a, b), `${a.what} ${a.stop + 1} and ${b.what} ${b.stop + 1}`).toBe(true);
    });
  });

  it.each(COUNTS)('of %i stops is all on the screen, between the title and the ground', (count) => {
    for (const b of boxes(count)) {
      const label = `${b.what} ${b.stop + 1}`;
      expect(b.left, label).toBeGreaterThanOrEqual(0);
      expect(b.right, label).toBeLessThanOrEqual(SCREEN);
      expect(b.top, label).toBeGreaterThanOrEqual(TOP);
      expect(b.bottom, label).toBeLessThanOrEqual(BOTTOM);
    }
  });

  it.each(COUNTS)('of %i stops has stops wide enough to tap, in order from left to right', (count) => {
    const { stops, r } = pathLayout(count, SCREEN);
    expect(stops).toHaveLength(count);
    expect(2 * r).toBeGreaterThanOrEqual(84);
    for (let i = 1; i < count; i++) expect(stops[i].x - stops[i - 1].x).toBeGreaterThanOrEqual(84);
  });

  it.each(COUNTS)('of %i stops draws its line past the stars and the names', (count) => {
    const { stops } = pathLayout(count, SCREEN);
    const words = boxes(count).filter((b) => b.what !== 'stop');
    stops.slice(1).forEach((to, i) => {
      for (let part = 0; part <= 1; part += 0.01) {
        const x = stops[i].x + (to.x - stops[i].x) * part;
        const y = stops[i].y + (to.y - stops[i].y) * part;
        for (const b of words) {
          const clear = x < b.left - 3 || x > b.right + 3 || y < b.top - 3 || y > b.bottom + 3;
          expect(clear, `the line from ${i + 1} to ${i + 2} and the ${b.what} of ${b.stop + 1}`).toBe(true);
        }
      }
    });
  });

  it('has room for the names there are, on two lines at most, also when more levels come', () => {
    // The Lander's path is one of nine in groups, and has a test of its own below.
    const names = CATALOG.filter((g) => g.id !== 'lander').flatMap((g) => g.levels.map((l) => l.name));
    for (const count of COUNTS) {
      const { nameW, nameSize } = pathLayout(count, SCREEN);
      const fits = (text: string) => text.length * LETTER * nameSize <= nameW;
      for (const name of names) {
        const words = name.split(' ');
        const two = words.some((_, i) => fits(words.slice(0, i + 1).join(' ')) && fits(words.slice(i + 1).join(' ')));
        expect(two, `"${name}" on a path of ${count}`).toBe(true);
      }
    }
  });
});

describe('a level path in groups', () => {
  // The Lander's five stages: 3, 2, 2, 1 and 1 stops.
  const breaks = [3, 5, 7, 8];
  const { stops, r } = pathLayout(9, SCREEN, breaks);

  it('is all on the screen, with stops wide enough to tap', () => {
    expect(2 * r).toBeGreaterThanOrEqual(84);
    expect(stops[0].x - r).toBeGreaterThanOrEqual(0);
    expect(stops[8].x + r).toBeLessThanOrEqual(SCREEN);
    expect(stops[0].x + stops[8].x).toBeCloseTo(SCREEN);
  });

  it('sets each group apart from the one before', () => {
    const steps = stops.slice(1).map((s, i) => s.x - stops[i].x);
    const within = steps.filter((_, i) => !breaks.includes(i + 1));
    const between = steps.filter((_, i) => breaks.includes(i + 1));
    expect(Math.min(...within)).toBeGreaterThanOrEqual(2 * r + 8);
    expect(Math.min(...between)).toBeGreaterThanOrEqual(Math.max(...within) + 16);
  });

  it("has room for the Lander's names, on two lines at most", () => {
    const { nameW, nameSize } = pathLayout(9, SCREEN, breaks);
    // The system font's letters, about: the smoke test measures the real names.
    const fits = (text: string) => text.length * 0.52 * nameSize <= nameW;
    for (const { name } of CATALOG.find((g) => g.id === 'lander')!.levels) {
      const words = name.split(' ');
      const two = words.some((_, i) => fits(words.slice(0, i + 1).join(' ')) && fits(words.slice(i + 1).join(' ')));
      expect(two, name).toBe(true);
    }
  });
});
