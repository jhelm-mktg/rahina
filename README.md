# Rähinä

A browser brawler set behind a snack kiosk on a winter night. An original game in the spirit of
late-90s arena brawlers, with its own fighters, moves, art and sound. Everything you see and hear is
made in code, so there are no image or audio files.

## Run it

    npm install
    npm run dev

Then open http://localhost:5173.

`npm test` runs the fight and netcode checks. `npm run build` puts the finished game in `dist/`,
which can be uploaded to any static web host.

## Playing online

One player hosts and sends the invite link or the five-letter code. The two browsers find each other
through PeerJS' free public matchmaking server, then talk directly to each other. That means:

- the game must be on a web address both players can open (localhost only works on your own computer)
- each player's IP address is visible to the matchmaking server and to the other player
- some strict networks block direct connections; a relay (TURN) server would fix that

## Where things are

| Path | What it does |
|---|---|
| `src/sim/data.ts` | Fighters, moves, damage, timings. Edit this to tune the feel |
| `src/sim/engine.ts` | The fight rules and bots |
| `src/net/rollback.ts` | Hides lag by predicting, then rewinding and correcting |
| `src/net/room.ts` | Room codes and the connection |
| `src/render/` | Puppet fighters, arena, effects, sound |
| `src/ui/`, `src/main.ts` | Controls, menus, main loop |

Two rules keep online play working:

1. `src/sim/` must give identical results on every computer: no `Math.random`, dates or `Math.sin` there.
2. Raise `PROTOCOL` in `src/net/room.ts` whenever the rules or messages change, so players with an old
   version get a clear message instead of a broken match.
