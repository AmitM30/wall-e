# wall-e: Space-Block Academy

Maths and physics learning games for kids, built as one installable web app.

| Game | Ages | Core verb | Teaches |
| --- | --- | --- | --- |
| Make-10 Block Builder | 5-6 | Drag the stack that fills the rocket's tank | Counting, number bonds to 5 and 10 |
| Lunar Lander | 10-12 | Hold to fire the engine against gravity | Forces, weight, speed, fractions |

## How progress works

| Layer | What the child sees | Where it comes from |
| --- | --- | --- |
| Player | A tag, an age and a pixel character (20 to choose from), picked on "Who is playing?" | Made once per child; no password, no email |
| Stars | 1 to 3 per level | Learning only: right first time (Make 10), gentle and thrifty landings (Lander) |
| Rank | Cadet, Explorer, Pilot, Captain, Commander, Star Legend | The child's own total stars |
| Moon Base | Buildings appear on the hub | The family's stars added together |
| Family treat | A wrapped gift on a locked building, opened when the family earns it | A parent writes one treat per building on the parent page |

Every game is always visible; the ones that fit the player's age come first.
There are no coins, shops, streaks or leaderboards.

## Design rules

1. **The concept is the controller.** If you can win without the maths, redesign the game.
2. **No reading for ages 5-6.** Voice, numerals and animation only.
3. **Failure is cheap.** Make-10 has no fail state; the lander crashes and retries at once.
4. **Symbols beside mechanics.** Every action shows its number sentence or its sum.
5. **Rewards inform, never pay.** No currency, loot or guilt streaks.

## Run it

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests (Elo, mastery, item generation, lander physics)
npm run build      # typecheck + production build into dist/
npm run smoke      # plays one round of each game in headless Chrome (build first)
```

## Layout

```
src/
  main.ts                 Phaser game config
  core/                   shared spine
    elo.ts                mastery model (pure functions)
    progress.ts           mastery gate, spaced review, attempt recording
    skills.ts             skill graph
    catalog.ts            every game and its levels: add a level here
    profiles.ts           players (tag, age, character)
    avatars.ts            the 20 pixel characters, drawn from grids in code
    stars.ts              stars, ranks and Moon Base thresholds
    treats.ts             family treats tied to Moon Base buildings
    store.ts              IndexedDB (Dexie), local-first, with export
    sfx.ts  voice.ts      synthesised sound, speech or recorded clips
    ui.ts                 colours, text, buttons
  scenes/                 Boot (textures), Profile (who is playing), Hub (games + Moon Base)
  games/
    make10/               one folder per game
    lander/
  parent/                 parent page (progress, backup, switches) and the new-player form
tests/                    vitest unit tests
scripts/smoke.mjs         end-to-end smoke test
```

A new level is a line in `core/catalog.ts` plus its definition in the game's folder.
A new game is a folder under `src/games/`, a scene registered in `main.ts`, an
entry in `core/catalog.ts`, and skill nodes in `core/skills.ts`.

## Working on it

`main` is protected. Every change goes on a branch and a pull request, and is
squash-merged once the `build` check (tests and build) is green.

## Play on an iPad

1. Host the `dist/` folder (GitHub Pages workflow included; Cloudflare Pages also works).
2. Open the URL in Safari, then Share > Add to Home Screen.
3. Launch from the icon: full screen, offline, progress kept on the device.

Always install to the Home Screen. Safari can clear a site's storage after seven
days without use; Home Screen apps are exempt. The parent page (top-right menu on
the hub) has a one-tap progress export as a backup.

## Recorded voice

v0 speaks with the device's built-in voice. To use your own recordings, put clips
in `public/voice/` and list them in `CLIPS` in `src/core/voice.ts`.

## Status

Live at https://amitm30.github.io/wall-e/

Done: two games with five levels each, players, stars, ranks, shared Moon Base,
mastery tracking, parent page.
Not yet: progress sync across devices, badges, placeable base, recorded voice.
