import { describe, expect, it } from 'vitest';
import { BUILDINGS, PLACES, RANKS, buildingsOpened, hubPlace, nextBuildingAt, placeAt, placeOf, rankFor } from '../src/core/stars';
import { readyPlaces } from '../src/core/treats';

const shown = (stars: number) => PLACES[placeAt(stars)].name;

describe('the ladders past the first two games', () => {
  it('keeps every old rank and building where it was', () => {
    expect(RANKS.slice(0, 6).map((r) => [r.name, r.stars])).toEqual([
      ['Cadet', 0],
      ['Explorer', 3],
      ['Pilot', 7],
      ['Captain', 11],
      ['Commander', 15],
      ['Star Legend', 24],
    ]);
    expect(PLACES[0].buildings.map((b) => [b.id, b.stars])).toEqual([
      ['rocket-pad', 8],
      ['fuel-depot', 16],
      ['landing-dock', 26],
      ['mars-hangar', 38],
      ['cargo-bay', 52],
    ]);
  });

  it('gives a child at the old top rank a next one to reach', () => {
    expect(rankFor(24)).toMatchObject({ name: 'Star Legend', nextName: 'Nova Pilot', nextAt: 36 });
    expect([36, 50, 68, 90].map((n) => rankFor(n).name)).toEqual([
      'Nova Pilot',
      'Galaxy Captain',
      'Cosmic Commander',
      'Universe Legend',
    ]);
    expect(rankFor(89).name).toBe('Cosmic Commander');
  });

  it('has three places of five buildings, each dearer than the one before, with ids of their own', () => {
    expect(PLACES.map((p) => p.buildings.length)).toEqual([5, 5, 5]);
    expect(PLACES.slice(1).map((p) => p.buildings.map((b) => b.stars))).toEqual([
      [70, 88, 106, 124, 142],
      [162, 182, 202, 222, 242],
    ]);
    for (let i = 1; i < BUILDINGS.length; i++) expect(BUILDINGS[i].stars).toBeGreaterThan(BUILDINGS[i - 1].stars);
    expect(new Set(BUILDINGS.map((b) => b.id)).size).toBe(15);
    expect(new Set(BUILDINGS.map((b) => b.name)).size).toBe(15);
    expect(placeOf('greenhouse').name).toBe('Mars Camp');
  });

  it('shows the place being built: the next one as soon as a place is complete', () => {
    expect([0, 51, 52, 69, 70, 141, 142, 241, 242, 1000].map(shown)).toEqual([
      'Moon Base',
      'Moon Base',
      'Mars Camp',
      'Mars Camp',
      'Mars Camp',
      'Mars Camp',
      'Ring Station',
      'Ring Station',
      'Ring Station',
      'Ring Station',
    ]);
    expect(nextBuildingAt(52)).toBe(70);
    expect(nextBuildingAt(142)).toBe(162);
    expect(nextBuildingAt(242)).toBeNull();
  });

  it('opens everything the family stars jump over, even into the next place', () => {
    expect(buildingsOpened(38, 88)).toEqual(['Cargo bay', 'Habitat dome', 'Rover garage']);
    expect(buildingsOpened(141, 162)).toEqual(['Radio mast', 'Docking arm']);
    expect(buildingsOpened(52, 69)).toEqual([]);
    expect(buildingsOpened(0, 242)).toHaveLength(15);
  });

  it('says which places have a treat ready to open', () => {
    const treat = { text: 'pizza night', given: false };
    expect(readyPlaces({}, 70)).toEqual([]);
    expect(readyPlaces({ 'rocket-pad': treat }, 70)).toEqual([0]);
    expect(readyPlaces({ 'rocket-pad': { ...treat, given: true } }, 70)).toEqual([]);
    // Wrapped is not ready.
    expect(readyPlaces({ greenhouse: treat }, 70)).toEqual([]);
    expect(readyPlaces({ 'rocket-pad': treat, 'docking-arm': treat }, 162)).toEqual([0, 2]);
  });

  it('goes straight to the place being built when nothing is remembered, as at the update', () => {
    expect(hubPlace(1, null, null)).toEqual({ show: 1, justDone: false, seen: 1 });
  });

  it('shows a completed place once, and then the next one', () => {
    expect(hubPlace(0, 0, null)).toEqual({ show: 0, justDone: false, seen: 0 });
    expect(hubPlace(1, 0, null)).toEqual({ show: 0, justDone: true, seen: 1 });
    expect(hubPlace(1, 1, null)).toEqual({ show: 1, justDone: false, seen: 1 });
  });

  it('never swaps places in front of the child on a redraw', () => {
    // The completing star arrived by sync.
    expect(hubPlace(1, 0, 0)).toEqual({ show: 0, justDone: true, seen: 1 });
    // Looking back at a finished place.
    expect(hubPlace(1, 1, 0)).toEqual({ show: 0, justDone: false, seen: 1 });
    // Looking back while another place is completed: that one is still to be shown.
    expect(hubPlace(2, 1, 0)).toEqual({ show: 0, justDone: false, seen: 1 });
  });

  it('copes with stars that went down', () => {
    expect(hubPlace(0, 1, null)).toEqual({ show: 0, justDone: false, seen: 0 });
  });
});
