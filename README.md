# Rähinä

**Play it: https://jhelm-mktg.github.io/rahina/**

A browser brawler set behind a snack kiosk on a winter night, for one player against bots, two on one
keyboard, or two online.

> **About this repo**
>
> This is a personal hobby project for testing Claude Code and trying out how things work. It has
> nothing to do with marketing, and it is not client work, a product or a service.
>
> It is an original game in the spirit of late-90s arena brawlers. The name, fighters, moves, art,
> sound and code were made for this project. It is not affiliated with or endorsed by any other game,
> and no infringement is intended.
>
> Free to use, change and share under the [MIT License](LICENSE). It comes as is, with no warranty.

Everything you see and hear is made in code, so there are no image or audio files.

## Run it on your own computer

    npm install
    npm run dev

Then open http://localhost:5173.

`npm test` runs the fight and netcode checks. `npm run build` puts the finished game in `dist/`.
Every push to `main` runs the tests and then updates the live game.

## Playing online

One player hosts and sends the invite link or the five-letter code. The two browsers find each other
through PeerJS' free public matchmaking server, then talk directly to each other. That means:

- each player's IP address is visible to the matchmaking server and to the other player
- some strict networks block direct connections; a relay (TURN) server would fix that

## Giving feedback on hits

Press Esc in a match and turn on **Show hit areas**. Blue boxes can be hit, red boxes are hitting right now,
orange ones are shots and explosions, and the dashed boxes on the ground show the reach in depth. A screenshot
of a hit that felt wrong says more than a description.

## Where things are

| Path | What it does |
|---|---|
| `src/sim/data.ts` | Fighters, moves, items, damage, timings. Edit this to tune the feel |
| `src/sim/engine.ts` | The fight rules and bots |
| `src/net/rollback.ts` | Hides lag by predicting, then rewinding and correcting |
| `src/net/room.ts` | Room codes and the connection |
| `src/render/` | Puppet fighters, arena, effects, sound |
| `src/ui/`, `src/main.ts` | Controls, menus, main loop |

`tests/reach.test.ts` fails if an attack reaches further or less far than the drawn hand, foot or tool, so
change a pose and its hit area together.

Two rules keep online play working:

1. `src/sim/` must give identical results on every computer: no `Math.random`, dates or `Math.sin` there.
2. Raise `PROTOCOL` in `src/net/room.ts` whenever the rules or messages change, so players with an old
   version get a clear message instead of a broken match.
