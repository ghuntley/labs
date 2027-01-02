# Crowds

Background people drawn together in a few calls and moved by captured motion. Bodies, faces, clothes, builds and timing vary from person to person. Crowds are scenery: they have no lines, no collision in the director and no effect on gameplay. Anyone the script needs to address or move individually stays an `extra` in the scene's cast.

> This interface is published ahead of the implementation. Until that lands, `make()` returns null and declared crowds are ignored, so scenes may start declaring them now.

## Declaring a crowd

On a scene, or on a set as `s.extra['crowd']`. A scene's `crowd` replaces the set's; `crowd: false` empties the place.

```js
{
  id: 'recital', set: 'theater',
  crowd: [
    { kind: 'audience', at: 'aud*', face: 'stage' },
    { id: 'lobby', kind: 'street', n: 8, path: [[-6, 12], [6, 12]], w: 2 },
  ],
  *run(g) { ... },
}
```

The bowling alley fills itself with a league night. `crowd: { kind: 'alley', n: 20 }` adjusts that, and `crowd: false` turns it off.

### Kinds

| `kind` | Who and what they do |
| --- | --- |
| `alley` | Bowlers and regulars: seated at the settees and the bar, chatting, drinking, clapping. |
| `party` | Guests dancing, mingling in small groups, holding drinks. |
| `audience` | Seated people watching one way. |
| `diner` | Patrons eating, drinking and talking at tables and counters. |
| `shoppers` | People browsing shelves and strolling with bags. |
| `street` | Pedestrians. |
| `chorus` | Dancers moving in step, usually placed by a scene module (see below). |

### Where people are

A place is anything `g.pos()` takes: an anchor name, `'anchor@dx,dz,dry'`, `[x, z, ry]`, `[x, y, z, ry]` or `{ x, y, z, ry }`.

| Field | Meaning |
| --- | --- |
| `at` | Fixed places, one person each. A list, or a pattern over anchor names such as `'aud*'`. An entry may be `{ at, move, seat, sex, model }`. |
| `rows` | A block of places: `{ from, rows, cols, dx, dz }`. `from` is the first place and gives the facing; columns run to its left by `dx` and rows behind it by `dz`. |
| `area` | `[x0, z0, x1, z1]`, or a list of those. People gather there, in small groups where the kind suits. |
| `path` | A list of places or the name of a path in the set. People walk along it. `w` is its width (2 m), `dir` 1 or -1 for one way only, `loop: true` to go round. |
| `n` | How many. With fixed places it caps the number filled; otherwise it defaults to what the space holds. Lower tiers show fewer. |
| `face` | A place or a yaw for people in an area to face. |
| `wander` | People in an area stroll about. |
| `clear` | Space kept empty: `[[x, z, r], ...]` or `[[x0, z0, x1, z1, halfWidth], ...]`. |
| `y` | Floor height, where it differs from the set's ground. |

Seats taken by the cast are left free, and people keep out of the way of the cast and of the camera. In conversation shots nobody stands between the lens and the subject.

### What they do and wear

| Field | Meaning |
| --- | --- |
| `id` | Name for steering this crowd alone. |
| `moves` | A move, a list, or weights `{ dance: 3, talk: 1, drink: 1 }`. Defaults to the kind's mix. |
| `seat` | Seat height in metres. Without it the height is measured from the set. |
| `models` | Restrict the bodies used, by cast model name (`'bowler'`, `'guest2'`) or crowd body id. `sex: 'm'` or `'f'`. |
| `colors` | Palette for tops, `['#a33', '#468']`. |
| `props` | `false` for empty hands. |
| `seed` | Same seed, same people. |
| `speed` | Walking pace in m/s. |
| `light` | Scales the light they receive: `0.7` or `{ direct, ambient }`. |
| `rim` | Edge light: `{ dir: [x, y, z], color, strength }`. |
| `hidden` | Start hidden. |
| `tag` | Shown only while the scene has this tag; `'!tag'` only while it has not. |
| `lens` | Hide anyone nearer the camera than this (0.9 m). `sight: false` lets them stand in front of the subject. |

Moves: `idle look think talk listen laugh drink read browse work clap cheer wave gasp dance dance2 walk stroll hurry sit sitTalk sitDrink sitEat sitClap sitRead`. Names from the cast's moves map to the nearest of these (`sitTable`, `eat`, `inspect`, `flinch`, `laughOnce`, `dance3` ...). Seated people stay seated: `clap` becomes `sitClap`.

## Steering from the script

Set `g.vars.crowd`. Fields apply to every crowd; an object under a crowd's `id` applies to that one.

```js
g.vars.crowd = { look: 'walter' };            // heads turn to him
g.vars.crowd.look = null;
g.vars.crowd.react = 'gasp';                  // a brief reaction, once
g.vars.crowd.move = 'clap';                   // hold a move; null returns to their own
g.vars.crowd = { lobby: { hidden: true } };
```

| Field | Effect |
| --- | --- |
| `hidden` | Hides the crowd. |
| `look` | A person, a place or `[x, y, z]` to attend to. `share` (0..1) is how many do. |
| `move` | Holds everyone in this move. |
| `react` | A move played once for about two seconds, staggered across the crowd. `{ move, sec, share }` for more control. It is cleared once taken. |
| `density` | 0..1, the share shown. |
| `rate` | Playback speed. |
| `clear` | Further space to keep empty. |

`g.vars.hush` quiets crowds too. The same fields may be sent as `g.cue('crowd', { react: 'cheer' })`.

## From a scene module

```js
import { make } from '../../../cast/crowd/index.js';
const C = await make(S, { kind: 'chorus', n: 60, manual: true });
if (!C) return fallback();
```

`make` resolves to a handle, or null when crowds are unavailable. The crowd is added to the scene, advanced each frame and disposed of with the scene.

| Member | Meaning |
| --- | --- |
| `root`, `count` | Scene node and number of people. |
| `set(params)` | The fields of `g.vars.crowd`. |
| `place(i, x, y, z, ry, o)` | Puts person `i` there. `o`: `{ phase, lean, scale }`. |
| `move(i, name, o)` | One person's move (`i < 0` for all). `o`: `{ fade, phase }`. |
| `show(i, on)`, `look(i, target)` | |
| `beat` | For `chorus`: the musical beat as a number. Dancers keep time with it. |
| `attach(geometry, o)` | Fixes a vertex-coloured geometry to everyone, for headdresses. `o`: `{ bone: 'head', at: [x, y, z], tilt }`. |
| `update(dt)`, `dispose()` | Optional. |

`manual: true` leaves placement to `place()`. `S.crowd.get(id)` returns the handle of a declared crowd.

`?crowd=0` turns crowds off.
