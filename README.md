# wall-e: Space-Block Academy

Maths and physics learning games for kids, built as one installable web app.

| Game | Ages | Core verb | Teaches |
| --- | --- | --- | --- |
| Make-10 Block Builder | 5-6 | Drag the stack that fills the rocket's tank | Counting, number bonds to 5 and 10 |
| Lunar Lander | 10-12 | Hold to fire the engine against gravity | Forces, weight, speed, fractions |

Both feed one **Moon Base**: mastering a skill or finishing a mission unlocks a building.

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
    skills.ts             skill graph and Moon Base buildings
    store.ts              IndexedDB (Dexie), local-first, with export
    sfx.ts  voice.ts      synthesised sound, speech or recorded clips
    ui.ts                 colours, text, buttons
  scenes/                 Boot (textures) and Hub (game picker + Moon Base)
  games/
    make10/               one folder per game
    lander/
  parent/                 parent page: progress, backup, switches
tests/                    vitest unit tests
scripts/smoke.mjs         end-to-end smoke test
```

A new game is a new folder under `src/games/`, a scene registered in `main.ts`,
a tile in `HubScene`, and skill nodes in `core/skills.ts`.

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

v0: both games playable, mastery tracking, Moon Base as an unlock strip.
Not yet: placeable base, spaced review across games, cloud sync, recorded voice.
