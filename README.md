# wall-e: Space-Block Academy

Maths and physics learning games for kids, built as one installable web app.

| Game | Ages | Core verb | Teaches |
| --- | --- | --- | --- |
| Make-10 Block Builder | 5-6 | Drag the stack that fills the rocket's tank, or the crate that takes blocks out of it | Counting, number bonds to 5, to 6 to 9, to 10 and to 20, taking away within 10 |
| Pixel Plotter | 9-12 | Read a point and put a block there; later drag runs, double a picture and slide one | Coordinates, also below zero, twice the size, sliding |
| Push and Roll | 7-10 | Pull a cart back, or up a ramp, and let go | Push, friction, heavy and light, slopes |
| Lunar Lander | 10-12 | Fire the engine against gravity: hold it on, or set its push with a lever | Gravity, forces, newtons, net force, fractions |

## How progress works

| Layer | What the child sees | Where it comes from |
| --- | --- | --- |
| Player | A tag, an age and a pixel character (20 to choose from), picked on "Who is playing?" | Made once per child, and changed with "Edit" on the parent page; no password, no email |
| Stars | 1 to 3 per level | Learning only: right first time (Make 10: six launches a level, 2 stars allows one miss; Push and Roll: the middle one of three pads), misses over the level (Pixel Plotter: at most one for 3 stars, at most four for 2), gentle and thrifty landings (Lander) |
| Rank | Cadet, Explorer, Pilot, Captain, Commander, Star Legend, Nova Pilot, Galaxy Captain, Cosmic Commander, Universe Legend | The child's own total stars |
| Badges | Twelve round patches on a sash, on the card that opens when the child taps their player on the hub. One still to be earned is an outline, and says how to earn it when tapped | The child's own stars, such as 2 stars on Make 10 level 7 for "Making 10". Worked out from the stars, never stored or sent |
| Places | Buildings appear on the hub: Moon Base, then Mars Camp, then Ring Station, five in each. A place starts when the one before is complete: the full one is shown once more, and arrows lead back to it, with a gift on the arrow while a treat waits that way. The later ones wait for games still to come | The family's stars added together |
| Family treat | A wrapped gift on a locked building, opened when the family earns it | A parent writes one treat per building on the parent page |

In Make 10 a wrong stack bounces back. After a second miss the empty spaces are counted
aloud, and then the right stack glows until the child drops a stack in the rocket; it hides while a stack is
in hand. A launch after a
miss never counts as right first time.

The Make 10 path goes from making 5 over 6 and 7, then 8 and 9, to ten nearly full, half way,
nearly empty and mixed. A rocket is as big as its tank, and its tank has as many places as the
number to make. A level with two numbers plays both, three launches each. With 6 and 7 there are 2
to 4 blocks missing, with 8 and 9 there are 3 to 6, so that neighbouring levels do not feel the
same. A level a child has opened stays open, also when new levels are put in before it.

Then comes Take away. A rocket arrives with a full tank, too heavy to lift off, and a sign
on it shows how many blocks may stay. The child drags a crate to the rocket, and that many blocks
hop from the tank into it. Only the crate that leaves what the sign says lets the rocket go. Each
tank size from 5 to 10 comes once, and after a second miss the blocks that have to go are counted.

The last level is Make 20. The rocket has two tanks side by side, ten places each. The left one is
full and the right one holds 1 to 9 blocks, which the child fills as in the first levels. It stands
as "10 + 6 = 16", and the right stack makes it "16 + 4 = 20". No two of its six rockets are the same.

In Push and Roll the pull is the push. It moves in 12 clicks, and the physics is kept simple
enough to work out: twice the pull goes twice as far, twice the friction or twice the load half
as far, and on the ramp twice the height twice as far. A level has three pads, one after the
other: 3 stars for a pad right first time, 2 within three tries, 1 after that. There is no fail
state: a cart that misses rolls back, and a ghost marks where it stopped. No one pull wins two
pads of a level. Distances in metres show from level 4. For the parent page, a first miss on a
pad does not count against the child: the first try is rated only if it lands, and otherwise the
second one is. An air pusher does the pushing, because it pushes as hard all the way.

In Pixel Plotter a level is three pictures, each made block by block from about ten to fifteen
things asked in numbers, such as (3, 4). The squares are numbered, not the lines. A finger on the
grid lights its column and row, and letting go places the block. A wrong block lands where it was
put, says its own point beside the one asked for, and goes back; after a second miss the column
lights and then the row. The five levels are single points from 0 to 10, runs from one point to
another, all four quarters from -5 to 5, a small picture redrawn twice as wide and tall, and
"3 right, 2 up" for every block of a picture. The pictures are our own, in
`games/plotter/pictures.ts`, and what gives one away is asked last.

The Lander path has nine missions in five stages, which stand apart on the path:

| Missions | Stage | What is new |
| --- | --- | --- |
| 1 to 3 | Feel it | Speed and fuel, as a colour and a bar |
| 4 and 5 | Gravity pulls | Mars and Earth pull harder than the Moon: a picture of a falling ball on each, and a pull arrow |
| 6 and 7 | Push against pull | A lever sets the engine's push, which is to be made as long as the pull |
| 8 | Measure it | The same arrows in newtons, and height and speed as numbers |
| 9 | Work it out | Net force and mass, with paper questions that take turns |

A mission's key (`lander:1` to `lander:9`) says when it was added. Its number on screen is its place on the path.
With a lever, the lander waits until the lever is first touched, and a push close to the pull
clicks into place as the same, with a soft light and a hum. A lander that is matched but hangs or
rises for two seconds is not landing: the light and the hum go, the pull arrow swells and an arrow
under the lever points down. The force arrows have one scale in every mission.

While a Lander mission is flown, the speed (a bar, later a number) turns green when it is safe and
gold, with a star, when it is gentle (no star once a fuel budget is broken). Once a mission has been landed, a star on the fuel tank marks
the fuel to keep for the third star, and goes out when the fuel falls below it.

After a level of Make 10, Pixel Plotter or Push and Roll the child is back on its level path, where the next
level to play pulses. Nothing starts by itself, and the home button is there.

There are no coins, shops, streaks or leaderboards.

## Learning paths

The games stand on three paths: Numbers, Art and Physics. The hub has one row for each path that
has a game, with its games from left to right in the order they teach, joined by
a trail and told apart by a picture. A row with more than three games slides under one finger (a
short flick moves one game on), or by the arrow at its end, and starts with the next game in view.
Sliding a row never starts a game.

On each path one game is marked "Next for you", with a play button: the first in order with under
two thirds of its stars (`ENOUGH_SHARE` in `core/catalog.ts`). Age counts only for a child with no
stars at all on that path, who starts at the game that fits their age best. Only open games are
marked, and when every open game of a path has two thirds, nothing is. Inside a marked game a
level pulses too: when every level is open but the game is short of two thirds, the first with
fewer than 2 stars.

## A new game opens the next day

A game that is not open yet stands on the hub as a wrapped present. It starts nothing; tapped, it
wobbles, and the next one in line says when it opens (`core/newGames.ts` has the rule).

| Open | |
| --- | --- |
| A game the child has a star in, or has practised | on every device |
| A game for younger children than this child | at once |
| The first game for the child's age, for a child with no stars | at once |
| Every game before an open one on the same path | at once |
| The next game for the child's age, Numbers, then Art, then Physics | the calendar day after two thirds of the stars of the last open one |
| Any game a parent opens with "Open now" on the parent page | at once |

A game once open stays open. The one exception: a game open only because of the child's age, and
never touched, is wrapped again when a parent lowers the age. A moon hangs on the present that opens tomorrow, the end of the level
says so, and on the first visit after it opens the paper comes off. What the device remembers for
this (`games.<player>`) is not synced: the day a game was finished is the earlier of the day the
device first saw it and the last day it was practised, which does sync. So a game that a parent
opened, or that opened by the next day and has not been played, is open on that device only.

Known limit: a device that slept inside a game, and plays a level before it has synced, cannot
know that the game was finished on another device the day before. It may then say "tomorrow" a
day late.

The parent page and the progress page list each child's ideas, path by path in teaching order:
not met, practising or learned. An idea is learned with two stars on the last of its levels. It is
worked out from the stars, like a badge, and never stored or sent. A child who has met none of
them gets one line that says so.

## Design rules

1. **The concept is the controller.** If you can win without the maths, redesign the game.
2. **No reading for ages 5-6.** Voice, numerals and animation only. Push and Roll needs none either.
3. **Failure is cheap.** Make-10 and Push and Roll have no fail state; the lander crashes and retries at once.
4. **Symbols beside mechanics.** Every action shows its number sentence or its sum, once the game has taught it.
   The Lander brings one idea at a time: no word, unit or number shows before the mission that teaches it.
5. **Rewards inform, never pay.** No currency, loot or guilt streaks.

## Run it

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests, plus the sync service's BDD scenarios
npm run build      # typecheck + production build into dist/
npm run smoke      # plays each game in headless Chrome (build first)
npm run bdd        # every BDD scenario in features/, including several devices in Chrome
npm run voice:list # writes voice-lines.md, the lines a parent can record, and says how many are done
npm run worker:dev # the sync service on this machine, with its own local database
```

## Layout

```
src/
  main.ts                 Phaser game config
  core/                   shared spine
    elo.ts                mastery model (pure functions)
    progress.ts           mastery gate, spaced review, attempt recording
    skills.ts             skill graph
    catalog.ts            every game, its path and its levels, and which game comes next
    ideas.ts              the ideas in teaching order, and the levels that teach each; ideasHtml.ts lists them
    hubRows.ts            where the hub's rows go, and how a long one slides
    newGames.ts           which games are open and which still wrapped (pure); gameGate.ts feeds it from the device
    profiles.ts           players (tag, age, character)
    avatars.ts            the 20 pixel characters, drawn from grids in code
    stars.ts              stars, ranks, and the places with their buildings
    glow.ts               the light on the right answer after a second miss
    levelPath.ts          a game's level path, drawn; pathLayout.ts says where each stop goes
    levelEnd.ts           saves a level's stars and says what they brought
    starsScreen.ts        the end of a level: stars, what is new, a tick; endLines.ts is what is said
    badges.ts             the badges, their pictures, and which stars earn them
    treats.ts             family treats tied to the buildings
    store.ts              IndexedDB (Dexie), local-first, with export
    syncContract.ts       what travels between the game and the sync service
    sync.ts  merge.ts     talks to the sync service and folds in its answer
    join.ts               two players who turned out to be the same child
    version.ts            the version line, which sets itself
    newVersion.ts         knows when a newer version is ready
    sfx.ts                synthesised sound effects, and the one audio context
    voice.ts              says lines: a parent's recording of each, or the device's speech
    ui.ts                 colours, text, buttons, badge patches
  scenes/                 Boot (textures), Profile (who is playing), Hub (games + the place being built):
                          hubPaths.ts draws its rows, wrappedTile.ts a wrapped game and gameArt.ts each game's picture. Also the building
                          pictures, and the player's card with the sash of badges
  games/
    allLines.ts           every line there is to record, from all games
    make10/               one folder per game; play.ts is what a kind of round does its own way (fill, take away), lines.ts all it says
    plotter/              levels.ts (what is asked, how it is judged, stars), pictures.ts, lines.ts, art.ts and the scene
    pushroll/             physics.ts, levels.ts (pads and stars), lines.ts, art.ts and the scene
    lander/               stages.ts says what each mission may show; words.ts holds all a child reads;
                          pictures.ts and lever.ts draw the path's stages, the brief cards and the lever
  parent/                 parent page (progress, family code, joining players, backup, switches) and the form for a new player or an edit
  progress/               the progress page (progress.html), for a parent's phone
worker/                   the sync service: Cloudflare Worker and its D1 migrations
features/                 BDD scenarios and their steps
tests/                    vitest unit tests
scripts/smoke.mjs         end-to-end smoke test
scripts/voice-list.mjs    writes voice-lines.md
public/voice/             recorded voice lines, one file each (made with the first recording)
voice-lines.md            every line to record: its key, its words and its file name
```

A new level is a line in `core/catalog.ts`, where it belongs on the path, plus its definition in
the game's folder under the same key. It gets a new key: stars are kept by key, so a key that
exists never changes its level. The number a child sees is the level's place on the path.
When the new level goes in between two others, give the one after it `wasAfter` with the key it
used to follow, or a level a child has opened would close.
A new game is a folder under `src/games/`, a scene registered in `main.ts`, and skill nodes in
`core/skills.ts`. For the hub it needs one entry in `core/catalog.ts`, with its `path` and its
`order` on it, and its picture in `scenes/gameArt.ts` (a star stands in until there is one). The
hub, the week table and the next step follow by themselves. Each of its levels also goes into an
idea in `core/ideas.ts`, or into the list of those left out: a test checks it.

## Working on it

`main` is protected. Every change goes on a branch and a pull request, and is
squash-merged once the `build` check is green: it waits for the tests, the browser scenarios and the smoke test, which GitHub runs side by side.

The version sets itself. "Version 0.8 · 2 Jan 2027" is the eighth commit on `main` and the
day it was merged, so every merged pull request is one step: 0.8, 0.9, 0.10. Only the deploy
workflow fills it in (`RELEASE` in `vite.config.ts`); a build made anywhere else says "Version dev".

## Progress sync

Off until a parent makes a family code on the parent page; without one, nothing
leaves the device. Typing the code on another device links it, and the same code
opens the progress page: https://amitm30.github.io/wall-e/progress.html

The progress page and the parent page show each child's week by game: days, minutes and what
was tried. It is worked out from the saved attempts; the parent page counts this device only.

- The device's own copy is the one the games use. Sync runs when the hub opens and
  after each level, never blocks play, and sends what it missed next time.
- A device sends a player only when that player was made, edited or joined on it, or when
  the service turns out not to know them. An edit so reaches every linked device. If two
  devices edit the same player, the one that syncs last wins.
- A device that has not updated its game yet still sends all its players, and so can undo
  an edit until it updates. An installed app runs the old version once more when it is opened
  after a release, so this can happen at that opening too, even to an edit made before the
  update. After such a release, open, close and open the game again on every device. Then check
  each child's age and correct it once, on one device.
- The service keeps each child's tag, age, character, stars, skills and attempts,
  and the family's treats, where the newest change wins.
  It stores only a hash of the family code, so a lost code cannot be recovered.
- Where two devices differ, the higher star count is kept. Of two copies of a skill,
  the one with more tries behind it is kept whole, and with as many tries, the one
  practised later.
- A child with a player on two devices shows twice after linking. A parent can join
  the two on the parent page, with or without a code. The newer player always goes
  into the older one, and stays as a hidden pointer so that every device follows.
- A parent can delete the online copy. Nothing is left but a mark that the code was
  deleted, so that no device can bring it back; each device keeps its own progress
  and is unlinked at its next sync. Cloudflare keeps point-in-time backups of the
  database for 7 days on the free plan (D1 Time Travel, always on), which only the
  owner of the Cloudflare account can restore. After that it is gone there too.
- The service takes about 60 requests a minute from one address and answers the rest with 429.
  Play stays far below that, and a device that is turned away sends what it has at its next sync.
- Anything served from `localhost` uses a local service on port 8797, never real data.
- `npm run worker:deploy` applies new migrations and deploys. It needs
  `npx wrangler login`. Merging to `main` does not deploy the service.

## Play on an iPad

1. Host the `dist/` folder (GitHub Pages workflow included; Cloudflare Pages also works).
2. Open the URL in Safari, then Share > Add to Home Screen.
3. Launch from the icon: full screen, offline, progress kept on the device.

Always install to the Home Screen. Safari can clear a site's storage after seven
days without use; Home Screen apps are exempt. The parent page (top-right menu on
the hub) has a one-tap progress export as a backup.

To see which version is loaded, look at the bottom of "Who is playing?", of the parent page
or of the progress page. The game looks for a new version each time it opens or comes back
to the front, and never changes while it is open. Once a new version is on the device, the
parent page says "A new version is ready. Close the app and open it again." On an iPad, close
it by swiping it away in the app switcher: going to the Home Screen only hides it.

## Recorded voice

The games speak with the device's built-in voice until a parent records a line. Lines
can be recorded one at a time, in any order; the device goes on speaking the rest.

1. Pick a line from [voice-lines.md](voice-lines.md). What a child hears most comes first.
2. Save the clip as `public/voice/<key>.m4a` (or `.mp3`). No code changes: the build finds it,
   and it also plays offline.
3. `npm run voice:list` says how many lines are recorded, and names any file that would never play.

Each line is a whole sentence with one key, and is passed to `say()` as such. After
changing the words of a game, run `npm run voice:list` and commit the new list: a test
checks it. A clip whose words have changed has to be recorded again.

## Status

Live at https://amitm30.github.io/wall-e/

Done: four games (Make 10 with nine levels, Pixel Plotter with five, Push and Roll with five, Lunar Lander with nine), players, stars, ranks, badges, three shared places to build,
mastery tracking, parent page, progress sync across devices, a parent's recorded voice
(no lines are recorded yet).
Not yet: placeable base.
