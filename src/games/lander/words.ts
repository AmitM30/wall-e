import { GAME_TOMORROW } from '../../core/endLines';
import { buildingByName, placeOf } from '../../core/stars';
import type { Badge } from '../../core/badges';
import { levelNumber } from '../../core/catalog';
import { nearestFraction } from './fractions';
import { missionKey } from './missions';
import { gentleSpeed, netForce, weight, type LanderState, type Mission, type Outcome } from './physics';
import { shownAt } from './stages';
import { WORLDS } from './worlds';

/**
 * Every word and number the child reads in the Lander, from the brief card to
 * "Look closer". A mission's own goal, hint and paper question are in missions.ts.
 * An empty text is one that this mission does not show.
 * tests/landerWords.test.ts checks that no word or unit comes before its stage,
 * and that the end card stays short.
 */

/** A flight that has ended. */
export interface Flight {
  mission: Mission;
  outcome: Outcome;
  /** Touchdown speed in m/s. */
  speed: number;
  /** The part of the tank that was used, 0 to 1. */
  used: number;
  stars: number;
  /** How many landings of this mission came before, so that its paper questions take turns. */
  turn?: number;
  /** Whether it hung or rose high up for a while, with a lever. */
  hung?: boolean;
}

/** What a flight brought besides its stars. */
export interface News {
  badges: Badge[];
  rankUp: string | null;
  /** A new building, and whether a family treat waits there. */
  opened: string | null;
  treat: boolean;
  /** Whether this landing finished the game, so that a new one opens tomorrow. */
  newGame?: boolean;
}

// ---- Before the flight

export function briefWords(m: Mission) {
  const { newtons, sums } = shownAt(m.stage);
  let facts: string[] = [];
  if (newtons) {
    facts = [
      'We measure forces in newtons, N.',
      `The engine pushes ${m.thrust} N up. ${m.body} pulls ${newtonsOf(weight(m))} down.`,
    ];
  }
  if (sums) {
    facts = [
      "Thrust is the engine's push. Weight is gravity's pull.",
      `${m.body}   mass ${m.mass} kg   thrust ${m.thrust} N   gravity ${m.g} m/s\u00b2`,
    ];
  }
  // Gravity comes as a picture of the three worlds, side by side.
  const worlds = m.stage === 2 ? WORLDS.map((w) => w.name) : [];
  return { title: `${missionName(m)}: ${m.name}`, worlds, goal: m.goal, hint: m.hint, facts };
}

/** "Mission 4", counted along the path. */
const missionName = (m: Mission): string => `Mission ${levelNumber(missionKey(m))}`;

const newtonsOf = (force: number): string => `${Math.round(force)} N`;

// ---- In flight

/** What stays the same all through a flight. */
export function flightWords(m: Mission) {
  const shown = shownAt(m.stage);
  const size = (force: number) => (shown.newtons ? ` ${newtonsOf(force)}` : '');
  return {
    mission: missionName(m),
    name: m.name,
    controls: m.lever
      ? 'Move the lever with your finger, or with the Up and Down keys'
      : 'Hold the screen, or the space bar, to fire the engine',
    speed: 'Speed',
    safe: shown.numbers ? `safe: ${m.safeSpeed} m/s or slower` : '',
    height: shown.numbers ? 'Height' : '',
    fuel: 'Fuel',
    // Fuel is a fraction only on the missions that are about one.
    left: m.fuelLimit === undefined ? '' : 'left',
    keep: m.fuelLimit === undefined ? '' : `keep ${nearestFraction(1 - m.fuelLimit)}`,
    pull: shown.pull ? (shown.sums ? 'weight' : 'pull') + size(weight(m)) : '',
    push: shown.push ? (shown.sums ? 'thrust' : 'push') + size(m.thrust) : '',
  };
}

/** The readouts at one moment of a flight. */
export function readings(m: Mission, s: LanderState) {
  const { numbers, sums } = shownAt(m.stage);
  const net = netForce(m, s.level);
  return {
    height: numbers ? `${s.h.toFixed(1)} m` : '',
    speed: numbers ? metresPerSecond(Math.abs(s.v)) : '',
    net: sums ? `Net force: ${newtonsOf(Math.abs(net))} ${net >= 0 ? 'up' : 'down'}` : '',
    // Rounded down to an eighth, so that it changes just when the tank passes the star or the budget line.
    fuel: m.fuelLimit === undefined ? '' : nearestFraction(Math.floor((s.fuel / m.tank) * 8 + 1e-9) / 8),
  };
}

/** Rounded up, so that a speed just over a limit never reads as if it had kept it. */
const metresPerSecond = (speed: number): string => `${(Math.ceil(speed * 10) / 10).toFixed(1)} m/s`;

// ---- After the flight

/** The end card: a title, how fast the landing was, and one line more, which news takes over. */
export function endWords(f: Flight, news: News, longSession: boolean) {
  const fresh = longSession ? null : newsLine(news);
  const long = longSession ? '15 minutes of flying. A good place to stop for today.' : null;
  // That a new game opens tomorrow takes the place of the next star, and stands under any other news.
  const newGame = news.newGame ? GAME_TOMORROW.text : null;
  const said = [long ?? fresh, newGame].filter(Boolean).join('\n');
  return {
    title: titleOf(f),
    speed: speedLine(f),
    next: said || nextLine(f),
    isNews: fresh !== null || newGame !== null,
  };
}

function titleOf({ mission, outcome, speed }: Flight): string {
  if (outcome === 'crash') return 'Crash';
  if (outcome === 'overfuel') return 'Too much fuel';
  return speed <= gentleSpeed(mission) ? 'Soft landing' : 'Safe landing';
}

function speedLine({ mission, outcome, speed }: Flight): string {
  if (shownAt(mission.stage).numbers) {
    const shown = metresPerSecond(speed);
    return outcome === 'crash' ? `Too fast: ${shown}.` : `You landed at ${shown}.`;
  }
  if (outcome === 'crash') return 'Too fast.';
  return speed <= gentleSpeed(mission) ? 'You landed gently.' : 'A bit of a bump.';
}

function newsLine({ rankUp, opened, treat }: News): string | null {
  if (opened) return `New in ${placeOf(buildingByName(opened)!.id).called}: ${opened}${treat ? '. A family treat is waiting!' : ''}`;
  return rankUp ? `New rank: ${rankUp}` : null;
}

/** What the next star takes. */
function nextLine({ mission: m, outcome, used, stars, hung }: Flight): string {
  const { numbers } = shownAt(m.stage);
  if (outcome === 'overfuel') return `You used more than ${nearestFraction(m.fuelLimit ?? 1)} of the fuel. Burn a little later.`;
  if (outcome === 'crash') {
    if (used >= 1 && hung && m.lever) return 'You hung still until the fuel ran out. Push less to come down.';
    if (used >= 1) return 'The tank ran dry. Save some fuel for the end.';
    if (m.lever) return 'Push more than the pull to slow down. Then match it.';
    return numbers
      ? `Safe is ${m.safeSpeed} m/s or slower. Start the engine sooner.`
      : 'Start the engine sooner, or keep it on longer.';
  }
  if (stars === 1) return numbers ? `Next star: land at ${gentleSpeed(m)} m/s or slower.` : 'Next star: land more gently.';
  if (stars === 2) {
    if (m.lever && !numbers) return 'Next star: use less fuel. Come down a bit faster.';
    return numbers || m.fuelLimit !== undefined
      ? `Next star: use no more than ${nearestFraction(m.par)} of the fuel.`
      : 'Next star: use less fuel. Start the engine later.';
  }
  return 'Three stars. A perfect landing.';
}

/** The "Look closer" card. `topSpeed` and `seconds` are the ends of its graph. */
export function closerWords({ mission: m, used, turn = 0 }: Flight, topSpeed: number, seconds: number) {
  const { numbers, sums } = shownAt(m.stage);
  const w = Math.round(weight(m));
  const paper = m.paper?.[turn % m.paper.length];
  const weightSum = `Weight = mass \u00d7 gravity = ${m.mass} \u00d7 ${m.g} = ${w} N`;
  const netSum = `Net force with the engine on = thrust \u2212 weight = ${m.thrust} \u2212 ${w} = ${m.thrust - w} N up`;
  return {
    title: 'Look closer',
    graph: {
      title: 'Your speed',
      engine: 'engine on',
      safe: 'safe',
      top: numbers ? `${topSpeed} m/s` : 'fast',
      bottom: numbers ? '0' : 'slow',
      start: numbers ? '0 s' : 'start',
      end: numbers ? `${seconds.toFixed(1)} s` : 'end',
    },
    fuel: `You used ${partOf(used)} of the fuel.`,
    // A question about the weight finds it in both sums, one about the net force only in the second.
    sums: !sums || paper?.asks === 'weight' ? [] : paper?.asks === 'net' ? [weightSum] : [weightSum, netSum],
    paper,
  };
}

/** A part of the tank in eighths. It says which side it was rounded from: a limit of 1/2 can be broken by very little. */
function partOf(used: number): string {
  const off = used - Math.round(used * 8) / 8;
  const near = nearestFraction(used);
  if (near === '0') return used > 0 ? 'very little' : 'none';
  if (near === '1') return used < 1 ? 'almost all' : 'all';
  // As exact as the rules for stars and limits, so that this never disagrees with the end card.
  if (Math.abs(off) < 1e-9) return near;
  return `a little ${off > 0 ? 'more' : 'less'} than ${near}`;
}
