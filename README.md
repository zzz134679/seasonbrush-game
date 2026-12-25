# SEASONBRUSH 四季笔 — Paint Spring Into a Frozen World: an Open-World Island You Repaint With the Seasons

[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/zzz134679/seasonbrush-game/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/zzz134679/seasonbrush-game/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

An original open-world game for the make.fun bounty
[Make the best open world game](https://make.fun/bounty/best-open-world-game-20261224-0000).

## The idea: the seasons are your keys

You are the island's season painter, giant brush in hand, fox at your
heels. The island is locked by its own weather — and every lock opens by
painting a different season over it:

- 🌸 **Spring melts & blooms** — drag across the snowfield and flowers
  erupt behind your brush; paint the ice gate on the bridge and it cracks,
  melts, and stepping stones bloom across the river
- ❄️ **Winter freezes** — paint a lake or the river and walk across the
  ice to places no bridge reaches
- 🍂 **Autumn lifts** — paint the great leaf pile and a leaf whirlwind
  carries you up the cliff to the summit shrine
- ☀️ **Summer dries & ripens** — bake the swamp into firm ground and
  ripen fruit on the trees

You open already standing on the snowline, a ribbon of spring blooming
behind you, the ice gate glittering east: your first drag paints spring
into a frozen world inside ten seconds.

- **One seamless island, five regions** — snowfield, spring flower valley,
  autumn woods, summer meadows and swamp, shrine summit, plus a river and
  a lake — no loading screens, a live minimap with a quest star
- **6 light spirits, 5 season shrines, a 6-quest chain** and an S/A/B
  settlement rank; free-roam painting after the finale
- A fox companion, the old painter who taught you, signposts that teach
  each verb where you need it, drifting cloud shadows, falling snow and
  petals, synthesized WebAudio (brush chimes climb a pentatonic scale,
  ice cracks, melt splashes, collect arpeggios)
- **Season Almanac** (`G` or the Guide button): a field guide overlay
  with the four brush verbs, live repainted-tile tallies per season, the
  painter's route quest list, region notes and painting milestones, so
  free-roam repainting always has a memory
- **A living day & night cycle** (`N` or the clock chip): dawn gold,
  clear noon, amber dusk and a star-and-firefly night roll over the
  island every two minutes, tinting the light while you paint; jump to
  the next phase whenever you want a sunset on demand
- Keyboard, mouse and touch (virtual joystick + drag to paint + season
  buttons); **zero network requests**, plays offline from static files

## Controls

`WASD` / arrows move · drag mouse or finger to paint · `1`–`4` or `Q`/`E`
choose season · `Shift` sprint · `M` mute · `G` season almanac · `N`
next phase of day. Touch: left joystick to move, drag elsewhere to
paint, tap a season button to switch brush, tap Guide for the almanac,
tap the clock chip to advance the day.

## Play

Serve `game/` with any static server and open it in a browser:

```sh
python3 -m http.server -d game 8142
# open http://localhost:8142/
```

## Layout

- `game/` — the playable game (`index.html` + `src/style.css` +
  `src/game.js` world, brush mechanics, rendering and HUD; `src/audio.js`
  synthesized sound; `src/almanac.js` season field-guide overlay)
- `screenshots/` — real browser renders of actual gameplay
- `main.ts` — Node 22+ entry program: copies `game/` and `screenshots/`
  to `/output` and writes `dossier.json` (via the kit's
  `vendor/makefun-game.ts` when present)
- `vendor/` — the competition kit's dossier library, copied unchanged
- `LICENSE` — MIT
