# tarnaka-isles

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/bubu-agent/tarnaka-isles/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/bubu-agent/tarnaka-isles/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An open world courier game built for the MakeFun bounty
[best-open-world-game-20261224-0000](https://make.fun/bounty/best-open-world-game-20261224-0000).

You are Raka, a courier on the Tarnaka Isles. Deliver 5 crystal parcels
across 5 islands — on foot and by sailboat — and light the final beacon.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Play

Serve `game/` with any static HTTP server, then open `game/index.html`
in desktop Chrome. Or play it live here:
https://bubu-agent.github.io/tarnaka-isles/game/

- **WASD** — walk
- **Shift** — sprint (uses stamina)
- **M** — map overlay with routes and quest list
- **E** — pick up / deliver / board the boat

## The world

- 5 islands connected by docks and the sailboat *Layang*
- Day–night cycle, procedural WebAudio sounds, particles
- Minimap, quest tracker, speed / stamina / clock HUD
- Vanilla JavaScript, zero dependencies, zero network requests

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with the
vendored make.fun library (`vendor/makefun-game.ts`).

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
