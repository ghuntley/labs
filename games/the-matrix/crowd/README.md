# crowd

Background people: textured, skinned pedestrians moved by captured motion. Every crowd in the scene is drawn together in a handful of draw calls, with culling, level of detail, impostors, shadows and contact shading handled here.

`V.crowds` (also `ctx.crowds` in a set's `build`) is the system. `V.cast.crowd(n, o)` reaches the same system, so code written for the first release keeps working.

```js
const C = ctx.crowds.create(300, { kind: 'business', seed: 4, lanes: [{ a: [0, 0, -60], b: [0, 0, 60], w: 10 }] });
ctx.root.add(C.object);
// later
C.gaze([0, 30, 0], { clip: 'lookup' });
C.panic(g.player.pos, { r: 25 });
C.sightline(camPos, subjectPos, 0.8);
```

Crowds advance on their own each frame. Calling `C.update(dt)` is optional; once a caller passes `dt > 0`, that crowd follows the caller's clock.

## Making a crowd

`V.crowds.create(n, o)` uses the defaults below. `V.cast.crowd(n, o)` does the same when `o` carries any option new in this version (or `v2: true`); otherwise it applies the compatibility behaviour described at the end.

| Option | Meaning |
| --- | --- |
| `kind` | `business` `city` `market` `club` `office` `restaurant`. Aliases: `street` `suit` `dance` `casual` `dinner`. |
| `seed` | Same seed, same people. |
| `anim` | Clip for everyone. Default `auto` (walk when moving, idle when still), `dance` in a club, `dine` in a restaurant. |
| `density` | Multiplies `n`. `V.crowds.tier.density` suggests a factor for the device (1 on phones, 1.6 on `high`, 2 on `ultra`). |
| `people` | Restrict to these bodies: `['suit1', ['fsuit1', 2]]`. First-release variant names work too. |
| `sex`, `bodies` | `'m'` or `'f'`; how many distinct bodies to load. |
| `heads`, `faces` | Heads are dealt separately from bodies. `heads: ['hm1', 'fsuit2']` restricts them, `heads: false` gives every body its own, `faces: 12` sets how many to load. Ids are in `V.crowds.heads`. |
| `colors` | Palette for tops. |
| `props` | `false`, or chances per item: `{briefcase: 0.3, umbrella: 0}`. |
| `rain` | `true` or 0..1: share carrying umbrellas, and wetter clothes. `wet` sets wetness alone. |
| `idle`, `gait` | Weights for automatic choices: `{idle: 5, phone: 2}`, `{walk: 8, hurry: 2}`. |
| `shadow` | Cast shadows (default on from `medium`). |
| `light` | Scale the light received: `0.6` or `{direct, ambient}`. Clubs default to a dimmer look. |
| `backlight` | `{dir: [x,y,z], color, strength}` rim light from behind. |
| `lens` | Hide people closer to the camera than this (0.6 m). |
| `far`, `detail` | Draw distance; `detail: 1.5` keeps finer meshes further out. |
| `glance` | Whether some passers-by glance at the player. |
| `grounding` | Strength of the contact shadow, or `false`. |
| `size` | Scale everyone. |
| `fill` | `true` keeps the extra people of `fill.js` beside this crowd (see below). |
| `builds` | `false` keeps every body at its modelled girth and every face and way of moving as authored. |
| `carriage` | How far posture and arm swing differ between people (1). |
| `space` | `true` draws people of all such crowds apart where their paths overlap. Positions you set and read are untouched. |
| `phase` | How `phase` in `set()` is read: default follows ground covered; `'drive'` sets pace from the phase (moving scenery); `'exact'` plays that phase. |
| `manual` | Advance only through `C.update(dt)`. |
| `turns` | `false` disables stepping turns on the spot. |

### Placing people yourself

```js
const C = ctx.crowds.create(50, { kind: 'club', anim: 'dance' });
C.set(i, [x, y, z], yaw);
```

Or describe them up front with `list: [{pos: [x,y,z,yaw], ...}]` or `each: i => ({...})`. Each entry may hold `body`, `head` (a named `body` keeps its own head unless `head` or the crowd's `heads` is given), `sex`, `height` (m), `scale`, `build` (a width factor, or `{girth, belly, shoulders, hips, limbs}` around 1, belly around 0), `clip`, `top`, `legs`, `acc`, `hair`, `colors`, `prop` (one item or `null`), `wear`.

### Letting the crowd move itself

| Option | Meaning |
| --- | --- |
| `lanes` | `[{a, b} \| {path: [p0, p1, ...]}, w, n, density, dir, pace, still, yaw, clip, wrap, slack, tag]`. `dir` 1 or -1, or the share walking a→b. `wrap: false` turns back at the ends. |
| `area`, `areas` | `[x0, z0, x1, z1]` or `{box, n, y, wander, face, clip, pace, density, tag}`. |
| `wander` | People in areas stroll about. |
| `spots` | Fixed places: `[{pos, yaw, clip, fixed, tag}]`. |
| `speed` | Walking pace in m/s (1.35). |
| `groups` | Chance that people walk or stand together. |
| `pause` | Chance of stopping for a while. |
| `avoid` | `false` stops people stepping around actors. For hand-placed people, `avoid: true` (or a radius) makes them give way. |
| `blocks` | Permanent obstacles, as zones. |
| `clear` | Initial clearings. |
| `ground` | `(x, z, y) => y`, or `true` to follow the collision world. `collide: true` keeps wanderers out of walls. |
| `accept` | `(x, z) => bool` filter for placement. |

A zone is a disc `[x, z, r]` or a corridor `[x0, z0, x1, z1, halfWidth]`.

## Controlling a crowd

| Call | Effect |
| --- | --- |
| `set(i, pos, yaw, phase?)` | Place one person. Feet follow the ground covered. A jump over 2.5 m is a teleport. `y < -400` hides. |
| `get(i)` | `[x, y, z, yaw]`. |
| `anim(i, clip, {fade, variant, phase, snap, over})` | Change clip; `i < 0` for all. `'auto'` returns to automatic. |
| `show(i, on)` | Show or hide one person. |
| `info(i)` | `{i, body, head, sex, pos, yaw, height, clip, speed, visible, lod, prop, tag}`. |
| `edit(i, {...})` | `height scale build top legs acc hair gloss prop propColor wear clip frozen lod rate look phase`. |
| `look(i, target)` | Turn one head toward a point or actor. `null` releases. |
| `gaze(target, {r, stop, turn, clip, share, weight})` | Everyone within `r` attends to a point or actor. |
| `panic(pos, {r, dur, level, cower, follow})` | Flee from a point (`null`: everywhere). `panic(level)` holds a general alarm. |
| `calm()` | End panic. |
| `clear(zones, snap)` | Keep zones free. |
| `sightline(from, to, width, {mode, live})` | Keep a camera's view open. `mode`: `'hide'` or `'part'`. |
| `avoid([[x, y, z, r], ...])` | Replace the list of actors people avoid. |
| `density(k)` | Show a share of the crowd. |
| `light(l)` | As the option. |
| `each(fn)`, `near(pos, r)` | Visit visible people `fn(x, y, z, i)`; indices near a point. |
| `speed`, `frozen`, `count`, `object`, `ready` | Playback rate, hold, number of people, scene node, loading promise. |
| `update(dt)`, `dispose()` | |

## Clips

`idle walk hurry stroll run flee look think nervous talk listen laugh phone text browse work read drink carry umbrella dance dance2 cheer clap wave lookup cower crouch sit dine`

`walk_phone`, `walk_text`, `walk_carry` and `walk_umbrella` layer an action over a walk. The first release's `walk2`…`walk5` still work. `V.crowds.has(name)` checks a name.

Faces follow the clip: talking moves the mouth, laughing smiles, fleeing looks afraid. Everyone nearby blinks and shifts their eyes.

Props: `briefcase handbag shopping tote newspaper folder parcel phone cup umbrella backpack shoulder cap hat shades`. Most come in several looks and are carried in different ways: in either hand, on the forearm, against the chest or in both arms. People walking in pairs chat as they go.

## System

`V.crowds`: `create`, `make`, `load(kinds)`, `backlight(b)`, `wet(k)`, `list`, `stats()`, `kinds`, `clips`, `props`, `people`, `heads`, `tier`, `tune`. `V.crowds.legacy(n, o)` builds the first release's crowd.

A set may declare `env.crowd` (one options object with `n`, or a list) to be populated without code, or `env.crowd: 'market'` to preload bodies. Beyond the extras described under Compatibility, nothing is added to a set that does not ask.

## Compatibility

Crowds made through `V.cast.crowd` with only first-release options go through `compat.js`, which adapts the known sets: the training street mixes its wardrobe and honours `g.tv.v.crowd.frozen`, the finale streets follow `g.fin.panic` and `g.fin.gawk`, the club gets a backlight, and the drive in `btr-drive` takes its pace from the phase. `?crowd=legacy` restores the first release's crowds.

On desktop `medium` and up, `fill.js` adds extra people beside those crowds in `tr-street`, `fin-street` and `awk-club`, following the same lanes, clearings and alarms. In `tr-street` a reserve of walkers gathers behind the subject of each staged shot. The extras go away once a set uses `ctx.crowds.create`, unless that crowd is made with `fill: true`. `?crowd=nofill` turns them off.

## Inside

- `library.js` loads bodies and heads per chapter into texture arrays. `render.js` culls, picks levels and writes bone matrices; all bodies and heads share one vertex store.
- Bodies and heads of one sex meet at a shared cut through the neck (`tests/the-matrix/crowd/neck.py`). `face.js` drives expressions; `shaders.js` lights skin, hair, eyes and cloth.
- `anim.js`, `rig.js`, `sim.js`, `space.js` and `kinds.js` are pure and deterministic. `shapes.js` models carried things.
- `tuning.js` holds timing and per-tier budgets.
- Assets: `sh tests/the-matrix/crowd/build.sh`. Tests: `node --test tests/the-matrix/crowd/`. Viewer: `node tests/the-matrix/crowd/view.mjs`.
