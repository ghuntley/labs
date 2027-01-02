# Story kit

Shared helpers for every realm. Chapters import from `kit/index.js`; set definitions import from `kit/build.js`. Feel values live in `tune.js`.

```js
import lines from './lines/onions.js';
import { chapter, scene, open, walkTalk, during, here, peel } from '../swamp/kit/index.js';

export default chapter('onions', lines, 'shrek donkey', [
  scene('road', 'The Long Road', [1605, 1640], 'swamp-fields/sunset', async g => {
    const s = g.hero('shrek', 't0'), d = g.add('donkey', 't0');
    open(g, 'travel');
    await walkTalk(g, ['t1', 't2', 't3'], 'recap', { with: [d], text: 'Travel on' });
    await during(g, 'onion.7', () => here(g, () => peel(g), { face: d }));
  }),
]);
```

Line specs: `'group'`, `'group.3'`, `'group:2-5'`, `'group:3-'` or a list of these. Beats go in `on: { 'group.3': fn, 'group.3+': fn }` (before and after the line).

## Keep the player playing
Aim for under half of a chapter in cutscenes. Save `chat` and `film` for reveals, punchlines and quiet heart-to-hearts.

| helper | use |
| --- | --- |
| `walkTalk(g, path, lines, { with, text, stops, todo, lead, pauses })` | Walk and talk. Pace fits the lines. Outdoors the engine films the pair from the front with companions abreast, so give it a long route (about 1.5 m per second of talk) and few stops. `stops` are authored jobs on the way. |
| `during(g, lines, async (g, b) => {...}, { on, parts, todo, with })` | Talk over an activity. Toys and `g.games` inside stretch up to twice their length; mashing and tugging stop near 8 s. Split longer talk across several beats. `fit: false` on one opts out. |
| `errands(g, lines, jobs, { text, todo, spots, around, range, with })` | Small jobs in any order while talking. |
| `steps(g, [[at, label, lines, do]], o)` | Jobs in order; each step's lines start on the way there. |
| `pursue(g, who, spots, lines, { text, speed })` | Keep after someone who moves on. The engine frames the pair by itself. |
| `banter`, `quip`, `deck`, `paced`, `finish`, `heard` | Lower-level background talk. `talkLen(g, lines)` gives seconds. |

A job is `{ at, label, model, data, size, up, anim, sound, fx, gone: 'take'|'fly'|'smash'|'keep', toast, do }`. Without `label` it completes on touch. Prefer authored jobs. `todo` (a list of jobs, `(g, i) => job`, or a preset from `TODO`) is a last resort.
Leftover lines play on under the engine's two-shot while the hero is free (up to `FEEL.tailInPlaySec`), otherwise they fall back to a cutscene. `{ spill: true }` lets them run on into the next activity.

## Staging
- `chat(g, lines, { turn, on, before, after, shots })` and `film(g, fn)` are cutscenes. `converse(g, other, lines)` walks over first.
- Move people on foot: `go`, `run`, `approach(g, a, b, gap)`, `gather`, `arrive(g, who, at, { from, run })`, `regroup`. `meet`, `pair`, `sit`, `stand(a, at)` and `warp` move at once and hide it with a camera cut.
- Places: `P` (offset), `G` (on the ground), `rel` (in an actor's frame), `freeSpot`, `spotNear`, `around`.
- `crowd`, `each`, `scatter`, `cheer`, `gasp`, `idle`, `pal`, `shoulder`, `drop`, `mount`, `sit`, `lie`, `stand`, `fixed`.
- `cut(g, 'set/variant')`, `dip(g, fn)`, `beat`, `open`.
- Beats: `impact`, `burst`, `roar`, `hop`, `fling`, `bonk`, `glide`, `transform(g, a, costume, { kind })`, `breathe(g, dragon, to)`, `kiss`, `swing(g, door)`, `prop`, `carryProp`, `tether(g, id, from, to, { kind: 'chain' })`, `bridge(g, 'sway'|'burn'|'drop'|'reset', u, o)`.
- `gag(g, at, label, lines | fn, { sound, fx, anim, toast })` for optional interactions; `g.secret` for keepsakes.

## Choices
Give every option its own consequence: its own line, a `persuade` puzzle, or a `flag` that pays off later through `g.memory`. Don't offer one option, or two that lead to the same line.
```js
await choose(g, 'How do you answer?', [
  { text: 'Laugh it off', me: 'grin laugh', them: 'annoyed scoff', sound: 'sting_comic', flag: ['mood', 'light'] },
  { text: 'Stand firm', line: 'argue.3', then: 'argue.4', me: 'determined flex', them: 'worried recoil' },
], { with: d });
```
`me` and `them` are `'face gesture'`. Also `fx`, `toast`, `score`, `do`. `persuade` repeats until the `right` option is picked. Use `press`, `mash`, `hold` and `timing` only for physical actions.

## Activities and cameras
`act(g, at, label, fn, { text, stand, face, on, with, pose, cam, ang, zoom, lines })` walks up, turns the hero and frames the work closely from a clear angle. `here(g, fn, o)` does it in place. `chores(g, text, { key: [at, label, fn, o] })`.
Cameras: `camWork` and `camGroup` (built on `g.cam.cover`), `camOn`, `camThing`, `chase`, `settleTurns` (finish turns before an authored shot), `reveal`, `shot`, `clearShot` (a hand-placed shot that swings round obstructions), or `g.cam.frame(a, 'close')`. `g.cam.watch(pursuer)` keeps a chaser in view. Start scenes close to the action. A set can author a station's shot in `shots: { mark: { from, at, fov } }`.

### Light and tighter framing
Every camera helper takes `light` and `subject` and hands them to the engine (see "Light for a shot" in `play/README.md`). So do `act`, `here`, `cover(g, a, o)`, `staged(g, cam, fn, o)` and the activities built on them (`sneakUp`, `dodgeRun`, `haul`, `fry`, `peel` and the rest). `talk`, `chat`, `converse`, `finish`, `during` and `walkTalk` take `light` for their coverage. `film(g, fn, { light })`, `chat` and `choose` light every shot inside them that names none; `litFor(g, light, fn)` does the same anywhere.

`zoom` below 1 brings `camOn`, `camWork`, `camGroup`, `camThing`, `chase`, `cover` and `act` closer. `camGroup` and `camWork` also take `fov` and `body` (head heights shown below the eyes). `tight: 0.8` on `talk`, `chat`, `converse` and the talk-over-play helpers tightens their automatic coverage.

Composed shots (`lens.js`), sized by what shows: `eyes face close bust medium knees full wide`. They allow for letterbox bars and tall screens.
- `frameOn(g, a, 'close', { ang, abs, toward, x, lift, fov, zoom, span, push, dur, fixed })`: one subject. `x` places the face across the frame (-1 left, 1 right); by default it leaves room on the side the face looks to. `lift` raises the lens in head heights. `span` sets the frame height in metres.
- `frameAll(g, [a, b], { yaw, ang, side, size, x, lift, zoom })`: a snug group shot.
- `frameOver(g, a, fore, { side, size, back, off })`: over a foreground shoulder.
- `cams` on `talk`, `chat` and `converse` covers single lines: `{ 'a.1': onFace('close', { ang: 0.5 }), 'a.2': overShoulder(b), 'a.3': twoShot({ who: [a, b], yaw: 1 }), 'a.4': (g, speaker, listener, line, i) => g.cam.shot({...}) }`, or an engine framing name. `cams: coverage({ sizes: ['two', 'close', 'over', 'bust'], side, zoom })` covers a whole conversation in these sizes. `eyeOf(a)` estimates where the eyes are in seated and lying poses.
- `makeWay(g, list, { keep, width, face })` steps bystanders out of the line of sight of the shot just taken. Call it on the frame of the cut.
- `lamp(g, { at | actor, off, color, intensity, range, flicker })` adds a light for the rest of the scene. Change its fields, `to(intensity, sec)` or `off()`.

Show the action in the world:

| helper | shows |
| --- | --- |
| `fry(g, at, { kind, n, legs })` | food browning and flipping in a pan |
| `pourIn(g, from, to, { vessel, color })` | a stream filling a vessel |
| `paintOn(g, at, yaw, pts, o)` | strokes appearing on a board |
| `peel(g)`, `petals(g, at)` | onion layers, flower petals |
| `inflate(g, 'toad'|'snake'|'ball')` | something swelling with each breath |
| `duet(g, caller, o)` | call and response with rising notes |
| `wind(g, prop|at)`, `wipe(g, at)` | turning and scrubbing |
| `dodgeRun(g, path, { kind: 'block'|'fall'|'fire'|'roll', model })` | real obstacles in three lanes |
| `sneakUp`, `balanceOn`, `catchHere`, `throwAt`, `perform`, `brawl` | staged set pieces. `perform` keeps time with `music` or the current cue, or with the chapter's song in `SONG`. `brawl` brings foes in out of view, from `from` points, or dropping in with `drop` |
| `bounce(g, path, other)`, `swingOn(g, pivot, to, { kind })`, `haul(g, who, path)` | rhythmic bouncing, pendulum swinging, dragging someone along |
| `coax(g, who, path)`, `roundUp(g, actors)`, `tagAlong(g, who, loop)` | leading a nervous companion, catching fleeing critters, tagging a runner |
| `steadyOn`, `combo` | holding steady with a visible reaction; chains of physical prompts |

Raw toys in `toys.js`: `scrub crank trace echo cook catcher creep hush evade pluck pour swat`. Pass `world` and animate props in `onUpdate`. For something new use `toy(g, kind, o, def)`.

## Sets
`set(id, { gen, layout, marks, shots, nature, look, variants })` folds in colliders, lights and props exported by the Blender build in `tests/shrek/<realm>/` (helpers in `tests/shrek/swamp/kit.py` and `arch.py`).
- Outdoors use a `nature` biome. Keep play areas open with `clearings: [glade(x, z, r), lane(path)]`, not large `avoid` discs. Paint small worn patches with `worn` and `footpath`; `trailway` shapes a broad trail with a narrow painted path. Add `dress([...])` for clutter and `solid(kind, pts, r)` for trees that block.
- `screen` and `pillar` block only the camera. `span` gives colliders for `look.bridge`.
- `look` takes `glb inst props lights shafts decals cloth ropes lava bridge crowds signs` (see `view.js`).
- `look.pools: [[x, z, r, glow]]` opens pools of sunlight in a closed canopy (`env: { canopy: { shade: 0.85, open: 0.15 } }`). `glow` adds a visible shaft. The eight pools nearest the subject are lit; turn off `nature.shafts` so they don't compete.
- `ownEnv: true` keeps a set's `env` grading to its own mood. Variants with another `light` inherit only wind, interior, reverb, under, ember and the sun's azimuth.
- `look.shotLight: { level, color, rimColor, rim, flicker, play }` gives staged shots a key and rim light motivated by the nearest lamp, following each shot's `light`. `shadow: true` makes the key cast shadows on `high` in single shots. `moods: { name: {...} }` holds other settings that `g.cue('shotLight', { mood })` switches to mid-scene. It is a stand-in for dim sets and turns itself off once the renderer lights shots itself. Pair it with `env: { rig: false }` or a low `rig.key`. `look.probes` adds bounce light.
- `look.crowds[i].live: { part, sight, walks, speed }` makes a crowd step aside for actors, stay out of staged shots and wander along `walks`. A fifth entry on a spot is that figure's own mood; seated figures stay seated. `keep` is the share of figures kept on `medium` and below, and `lite` adds crowd options used only on `medium`, such as `{ lod: 1, shadows: false }`. `actor.data.crowdless` lets an actor pass through.
- `g.cue('crowd', { mood, look, face, clear: [[x, z, r]], zones, gather, part, sight })` directs live crowds. `mood` may be a list to mix, and `'home'` returns everyone to their own. `look` and `face` take a point or an actor. `zones: [{ at, r, mood, away, face, back }]` overrides those standing near `at`. `gather: { at, r, k, near }` draws the crowd in or out. Everything resets with the scene.
- `look.lightBudget` raises how many lamps a spread-out set keeps, as a multiple of the lamps lit at once (2 by default).
- `tex(name, lamp=1.5)` in a Blender build makes cloth lit from inside, with the lamplight carried in vertex colours. Adding `view=1` shows a lit room through a doorway.
- Runtime models `k_*` are in `live.view.js` and `things.view.js` (`k_rope` and `k_cloth` use fx simulation); `k_shape` and `k_plant` cover one-offs.

## Checks
```
node tests/shrek/tools/run.mjs <chapter> --quick
node tests/shrek/tools/survey.mjs <chapter>     # cutscene share
node tests/shrek/tools/audit.mjs <chapter>
node tests/shrek/swamp/look.mjs shots.json      # renders
sh tests/shrek/swamp/build.sh tests/shrek/<realm>/<file>.py [name]
```
