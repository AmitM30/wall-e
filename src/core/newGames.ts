/**
 * A new game opens the next day: which games a child may play, and which are still wrapped.
 * The hub, the end of a level and the parent page all go by this one rule. Pure: no storage,
 * and no clock; today is handed in.
 */
import { ageDistance, gameStars, hasEnoughStars, type GameEntry } from './catalog';
import type { StarMap } from './stars';

/** What this device remembers of one child's games. It is never synced. Days are "2027-01-02". */
export interface Kept {
  /** The day a game was first seen with two thirds of its stars. */
  reached?: Record<string, string>;
  /** Games opened here: by the next day, by a parent, or as the child's first. They stay open. */
  open?: string[];
  /** Games shown or noted as wrapped. One that is open by now still has to unwrap on the hub. */
  wrapped?: string[];
  /** The game that unwrapped here last by the next-day rule. */
  latest?: string;
  /** The game said to open tomorrow, and the day that was said. It opens on any later day. */
  promised?: { game: string; day: string };
}

export interface Facts {
  /** Every game, in the order of the catalogue. */
  games: GameEntry[];
  age: number;
  stars: StarMap;
  /** The last day each game was practised, on any device. */
  practised: Record<string, string>;
  kept: Kept;
  today: string;
}

export interface Gate {
  /** The ids of the games that may be played. Every other one is wrapped. */
  open: ReadonlySet<string>;
  /** The wrapped game whose turn is next, or null. */
  next: string | null;
  /** Whether that one opens tomorrow. */
  tomorrow: boolean;
  /** The games whose two thirds the next one waits for. */
  after: string[];
  /** What to remember from now on. */
  kept: Kept;
}

/** The date on this device's own calendar. Two of them compare as text. */
export function dayOf(ts: number): string {
  const at = new Date(ts);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

const earlier = (a: string, b: string): string => (a < b ? a : b);

export function gameGate({ games, age, stars, practised, kept, today }: Facts): Gate {
  const fits = (g: GameEntry) => ageDistance(g, age) === 0;
  // By the key's game, so that a star on a level that only a newer version has counts too.
  const starred = (g: GameEntry) => Object.entries(stars).some(([key, n]) => n > 0 && key.startsWith(`${g.id}:`));
  const played = games.filter((g) => starred(g) || practised[g.id] !== undefined);
  const remembered = new Set(kept.open);

  const open = new Set<string>();
  /** Opens a game, and with it every game before it on its path. */
  const unlock = (game: GameEntry) => {
    for (const g of games) if (g.path === game.path && g.order <= game.order) open.add(g.id);
  };
  for (const g of games) {
    // A game for younger children than this one is an easier game: it is never wrapped.
    if (played.includes(g) || remembered.has(g.id) || age > g.maxAge) unlock(g);
  }

  // A child always has a game of their own age to play, and a brand new child has the first of them.
  const first = games.find(fits);
  if (first && (played.length === 0 || !games.some((g) => fits(g) && open.has(g.id)))) {
    unlock(first);
    remembered.add(first.id);
  }

  // A game this device has something on record for. What opens for such a child comes in its paper.
  const known = Object.keys(kept).length > 0;
  const owed = new Set(kept.wrapped);
  let latest = kept.latest;
  /** Opens a game by the next-day rule. */
  const give = (game: GameEntry) => {
    const before = new Set(open);
    unlock(game);
    remembered.add(game.id);
    latest = game.id;
    if (known) for (const id of open) if (!before.has(id)) owed.add(id);
  };

  // A promise is kept, whatever has happened since. A day after today means the clock was set back.
  let promised = kept.promised && { ...kept.promised, day: earlier(kept.promised.day, today) };
  const due = games.find((g) => g.id === promised?.game);
  // Only for the age it was made for: a parent may have put a wrong age right since.
  if (due && fits(due) && !open.has(due.id) && promised!.day < today) give(due);
  if (promised && open.has(promised.game)) promised = undefined;

  const reached = { ...kept.reached };
  for (const g of games) {
    if (!hasEnoughStars(g, stars) || gameStars(g, stars) === 0) continue;
    // The earlier of what this device saw and what was practised. A day after today means the clock was set back.
    reached[g.id] = [reached[g.id] ?? today, practised[g.id] ?? today].reduce(earlier, today);
  }

  const wrappedNext = () => games.find((g) => fits(g) && !open.has(g.id));
  // A promise still to be kept is about the same game all day.
  const pending = games.find((g) => g.id === promised?.game && fits(g));
  let next = pending ?? wrappedNext();
  let tomorrow = pending !== undefined;
  // The last open game of this age, and the one that unwrapped last, which in an odd case is another.
  const last = [...games].reverse().find((g) => fits(g) && open.has(g.id));
  const newest = games.find((g) => g.id === latest && fits(g));
  const after = [...new Set([last, newest].flatMap((g) => (g ? [g.id] : [])))];
  if (!pending && next && after.length > 0 && after.every((id) => reached[id] !== undefined)) {
    if (after.every((id) => reached[id] < today)) {
      // One at a time: the new one has no stars, so nothing follows it today.
      give(next);
      next = wrappedNext();
    } else {
      tomorrow = true;
      promised = { game: next.id, day: today };
    }
  }

  const wrapped = new Set([...owed, ...games.filter((g) => !open.has(g.id)).map((g) => g.id)]);
  return {
    open,
    next: next?.id ?? null,
    tomorrow,
    after,
    kept: { reached, open: [...remembered], wrapped: [...wrapped], ...(latest && { latest }), ...(promised && { promised }) },
  };
}

/** The games that were wrapped when last seen here, and are open now. */
export const toUnwrap = ({ open, kept }: Gate): string[] => (kept.wrapped ?? []).filter((id) => open.has(id));

/** What two players who turned out to be one child remember, as one. */
export function mergeKept(a: Kept, b: Kept): Kept {
  const reached = { ...a.reached };
  for (const [game, day] of Object.entries(b.reached ?? {})) reached[game] = earlier(reached[game] ?? day, day);
  const union = (x: string[] = [], y: string[] = []) => [...new Set([...x, ...y])];
  // Open for one and not waiting to unwrap there: the child has seen it.
  const seen = [a, b].flatMap((k) => (k.open ?? []).filter((id) => !k.wrapped?.includes(id)));
  const latest = a.latest ?? b.latest;
  const opened = union(a.open, b.open);
  // Of two promises the older one, unless the other player had that game open already.
  const [promised] = [a.promised, b.promised]
    .flatMap((p) => (p && !opened.includes(p.game) ? [p] : []))
    .sort((x, y) => (x.day < y.day ? -1 : 1));
  return {
    reached,
    open: opened,
    wrapped: union(a.wrapped, b.wrapped).filter((id) => !seen.includes(id)),
    ...(latest && { latest }),
    ...(promised && { promised }),
  };
}
