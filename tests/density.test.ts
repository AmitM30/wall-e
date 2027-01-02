import { describe, expect, it } from 'vitest';
import { MAX_DENSITY, densityFor } from '../src/core/density';

describe('how sharp to draw', () => {
  it('draws as many pixels as the screen shows, rounded up to a quarter', () => {
    expect(densityFor(1112, 834, 2)).toBe(2.25); // his iPad
    expect(densityFor(1024, 768, 2)).toBe(2); // an iPad Air 2
    expect(densityFor(1920, 1080, 1)).toBe(1.5); // a laptop
    expect(densityFor(1024, 768, 1)).toBe(1);
  });

  it('is the same however the screen is held', () => {
    expect(densityFor(834, 1112, 2)).toBe(densityFor(1112, 834, 2));
  });

  it('stays between 1 and the limit', () => {
    expect(densityFor(390, 844, 1)).toBe(1);
    expect(densityFor(3840, 2160, 2)).toBe(MAX_DENSITY);
  });

  it('is 1 where there is nothing to measure', () => {
    expect(densityFor(0, 0, 2)).toBe(1);
    expect(densityFor(NaN, NaN, 2)).toBe(1);
    expect(densityFor(undefined as unknown as number, 768, 2)).toBe(1);
    expect(densityFor(1024, 768, 0)).toBe(1);
    expect(densityFor(1024, 768, undefined as unknown as number)).toBe(1);
  });
});
