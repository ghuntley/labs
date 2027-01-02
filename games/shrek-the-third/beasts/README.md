# beasts: characters, animation and crowds

`beasts/` and `people/` share one runtime and one model builder, both kept here. This folder also holds the ogres, fairy-tale creatures and animals. The humans are described in [`people/README.md`](../people/README.md).

The leads are baked, textured hero models (see [Hero models](#hero-models)). Everyone else is generated in code when a chapter loads. Both kinds share one animation runtime and one Figure API.

## Using characters

Story code normally goes through `g.spawn` and the actor methods. Browser code can use `V.cast` directly:

```js
await cast.preload(['shrek', 'fiona:royal']);
const fig = cast.create('fiona:royal', { seed: 3, hero: false, lod: -1 });
scene.add(fig.root);
fig.update(dt, actor, ctx);   // ctx: { ground, camera, g, V, wind, held, dist }
fig.dispose();
```

- `preload(ids)` builds models ahead of time. List every `id:costume` a chapter uses in its `cast` array; anything missing is built on first sight and costs a short hitch (about 15–100 ms on a desktop).
- `create(id, { seed, hero, lod, actor })` is synchronous. `seed` picks the look of generic extras. `hero` keeps the figure at LOD 0 or 1. `lod` (or `actor.data.lod`) pins a level.
- `crowd(n, o)` makes a background crowd, see below. `trim()` frees models unused since the previous trim.

The figure has the contract surface `id costume root height bones socket(n) attach(n, obj) update teleport setLod dispose`, plus `clipMeta(name)`, `facePoint()` (centre of the face in root space), `faceSize`, `extent` and `stats()` → `{ tris, fur, lod, bones, verts }`. `setLod(-1)` returns to automatic.

### Sockets

`handR handL head mouth back chest seat carry`. Hand sockets follow the held-item convention (origin at the grip, +Z along the handle). On four-legged creatures both hand sockets sit at the mouth. Small characters scale held items down.

## What figures do by themselves

- **Locomotion.** Any actor that moves walks, unless its pose forbids it (sitting, lying, riding, flying, swimming, hanging, sliding, falling and similar). Speed blends walk into run, and feet in stance travel at ground speed. Starts, stops, turns and landings add lean and a dip. Turning on the spot shuffles the feet. Feet follow slopes through `ctx.ground`.
- Actors moved by script in a gait pose (`walk`, `run`, …) without `speed`, such as horses pulling a coach, still step.
- **Poses and one-shots.** Every id in `CLIPS` exists. Bases cross-fade; upper-body clips layer over locomotion and seated poses. Strikes reach full extension on the contact times in `CLIPS`. `CLIP_META` is empty, so timings are exactly the defaults.
- **Creatures.** Donkey, horses, cats, critters, Dragon, Dronkeys, frogs and birds have their own versions of the common clips and reinterpret the rest. Winged creatures hover or fly when `mode` is `'fly'`.
- **Faces.** Every expression in `FACES`, plus `wink`, `shout` and `yawn`. Blinking, eye darts and gaze toward `lookPoint()`. With no target, idle figures glance at whoever is speaking or nearby.
- **Speech.** Lip sync follows `speaking.viseme`, or the text and `actor.talk` without one. With no gesture given, the body acts the line according to `speaking.emo` and `int`, and a neutral face takes on the emotion.
- **Idle life.** Breathing, weight shifts and occasional fidgets chosen per character.
- **Reactions.** `actor.flinch` jolts the torso, `actor.squash` squashes and stretches (scaled by the motion setting), `actor.ik.handL/handR` reach for world points.
- **Secondary motion.** Ears, tails, hair, braids, skirts, capes and bellies move on springs and respond to wind. Skirts follow the legs and gather up a kicking leg.

### `actor.data` fields

| Field | Effect |
| --- | --- |
| `seat` | Height in metres of the seat or bed above the origin. `sit*` defaults to 0.45 (less for small bodies), `lie*` to 0.5, `sit_floor` and `meditate` to 0. Pass 0 to lie on the ground. `play_drum` sits when given a seat. On `ride` and `broom_ride` it raises the pelvis. Creatures use it for `lie*`. |
| `still` | No fidgets, glances, blinks or eye darts. |
| `tread` | Keep stepping in place. |
| `hatOff` | `true` holds the hat in the right hand; `false` puts it back. `hat_off` and `hat_on` do the same. |
| `overhead` | `carry` and `lift` hold the load above the head. |
| `spread` | Extra leg spread while riding, in leg lengths. |
| `cradle` | Use the baby pose for `carried` on any body. |
| `stand` | Play `play_piano` or `scrub` standing up. |
| `both` | `kneel` on both knees. |
| `steer` | Wheel angle for `steer`, about −1..1. |
| `float` | How far `tread` (water) sinks the body, in leg lengths. |
| `back` | `flip` goes backward. |
| `forward` | `false` stops creatures spinning round before `buck` and `kick`, so the kick lands behind them. |
| `lod` | Pin the level of detail (read by `app/view.js`). |

### Riding and carrying

In `ride`, `ride_gallop`, `broom_ride` and `carried` the origin is the surface under the pelvis. Attach riders with `{ socket: 'seat', base: 'ride' }` and carried actors with `{ socket: 'carry', base: 'carried' }`. The `carry` socket follows the carrier's hands.

Attachments by plain offset are fitted too:

- A second rider on a creature sits on its back, keeping the spacing from the rider in the seat.
- A rider on a visible prop sits on the prop's surface just above the offset. A `broom_ride` actor hung below a prop sits on it.
- A carried actor in front of its carrier rests in the arms, and an idle carrier reaches for it. Sleeping or sideways-turned adults lie across the arms; one facing the carrier hugs.
- Offsets above the head, over one shoulder or out to the side give overhead, shoulder and under-arm carries. Other offsets are left alone.

### Held items

Each id in `HELD` has a grip. Cups, trays and poles stay upright, two-handed items take both hands, weapons have a guard in `fight_idle` and cross the target on the contact frame of `slash`, `slash2`, `overhead`, `thrust` and `sweep`. Crossbows aim through `windup` and `shoot`, lances couch in `ride_gallop`, and a held broom goes under the rider in `broom_ride`. Unknown ids are guessed from their name.

### Body effects

All of `BODY_FX`, with values 0..1. `flash` obeys the flash setting. `poof` hides the body in a puff above 0.6. `nose` grows Pinocchio's nose, `claws` extends Puss's claws, `bigeyes` swells the eyes and pupils (Puss also does this in `plead`). `chained` wraps chains round the torso; `shrek:chained` has its own shackles.

## Hero models

`hero/` loads baked models from `assets/beasts/` and `assets/people/` through `R.assets` and drives them with the same solver. A character switches over only when every one of its costumes has a hero model. `preload` fetches them and `trim` frees them. A figure created without a preload animates at once and shows its meshes when they arrive; if loading fails the generated model takes over. `create(id, { generated: true })` forces the generator, as does a renderer without `R.assets`.

For code that works with figures (for example `motion/` through `app/hooks.js`):

- `fig.S`, `fig.rig`, `fig.info`, `fig.bones`, `fig.sockets` and every `HOOKS` call behave the same on both kinds. Edits to `fig.S.q` and `fig.S.p` in `solve` or `post` reach the hero bones.
- `fig.hero` is set on hero figures. `fig.mesh` is then a group of skinned meshes and has no `geometry`; use `fig.stats()` for counts and `fig.body` for shape. `fig.bones` holds the hero bones under our names; read poses from `fig.S` rather than from a bone's local `position`, because some hero bones have an extra parent.
- Hero bipeds are bound in a T-pose, generated ones in an A-pose. Rest rotations are identity in both.
- Hero skirts, hair, capes and ears are simulated after `post` and are not in `fig.springs`.

### Faces

- Skin (`hero/skin.js`) scatters light through a pre-integrated table indexed by baked curvature, uses two specular lobes and reads blush, cavity and pore strength from the `_m` map. `skin.py` in the toolkit paints those maps from each face's landmarks; a character tunes them with `look=dict(age=, pores=, freckle=, stubble=, moles=, ...)`. Face maps are 2048 pixels and are reduced to 1024 below `high`.
- Eyes (`hero/eyes.js`) refract into the iris and take their occlusion from the lid opening stored with the look, which follows blinks and expressions.
- Brows and lashes are alpha-blended cards cut from the shared `strands.webp`. Teeth, gums and tongue come from `features.py`.
- `TUNE.skin`, `TUNE.brow` and `TUNE.hair` in `hero/tuning.js` hold the shared shading values.

Rebuild with `python3 tests/shrek-the-third/beasts/hero/build.py [character[:costume]]`. `fit.mjs --report` lists landmarks that moved from the generated figure.

## Body proxy

`fig.body` describes the dressed shape of any figure as one rounded elliptical segment per part, measured from the mesh (`rt/proxy.js`). Loose cloth and hair such as skirts, capes and braids are left out, as are ears, tails of bipeds and wings.

```js
const B = fig.body.update();            // refresh from fig.S, e.g. inside HOOKS.solve
const chest = B.part('chest');          // { name, bone, i, a, b, u, w, rx, rz, cap, r, len, rest }
B.radius.foreArmL;                      // mean radius in metres
const { part, d, normal } = B.nearest(p);   // d < 0 inside
B.push(p, 0.02, part => /Arm|hand/.test(part.name));
const local = B.toLocal(worldPoint), world = B.toWorld(local);
```

- Coordinates are model space, the same as `fig.S.wp`. `B.scale` converts lengths to world metres.
- A part is the segment `a`→`b` with half extents `rx` along `u` and `rz` along `w`, and end caps of length `cap`.
- Bipeds: `hips spine chest neck head` and `upperArm foreArm hand thigh shin foot` + `L|R`. Quadrupeds: `hips spine chest neck neck2 head tail1 tail2` and `front|back` + `Upper|Lower|Foot` + `L|R`. Missing parts return `null`.
- `dist(part, p, normal)` measures one part. Hero proxies are precomputed; generated ones are measured on first use (a few milliseconds, once per model).

## Crowds

```js
const c = cast.crowd(120, { kind: 'audience', anim: 'sit', spots });
root.add(c.object);
c.play('cheer'); c.update(dt); c.dispose();
```

- Kinds: `townsfolk nobles students audience villains pirates knights guards babies critters pigs dronkeys`. Common aliases such as `peasants`, `court` and `animals` work.
- Anims: `idle cheer boo panic dance sit walk clap sit_cheer sit_boo cower run mourn fight`. A seated crowd told `cheer`, `clap` or `boo` stays seated.
- Placement: `spots: [[x, y, z, yaw], …]`, or `area: [x0, z0, x1, z1]` with `y` or `ground(x, z)`, `yaw` or `face: [x, y, z]`, and `roam: true` to wander while walking or panicking. Otherwise call `set(i, pos, yaw)`.
- Other options: `seed`, `seat` (0.45), `scale`, `colors`, `colors2`, `shadows`, `staySeated` (treat `idle` as `sit`), `scaled: true` when the caller already applied `q.crowd`.
- Methods: `set(i, pos, yaw)`, `play(anim)` or `play(anim, i)` for one member (`null` rejoins the crowd), `hide(i, on)`, `update(dt)`, `dispose()`. `count` always equals `n`; `drawn` is how many are shown and `tris` their cost.

A crowd is one instanced draw call, or up to four for large crowds, animated in the vertex shader.

## Roster

×N marks N looks chosen by `seed` (seed 1 is the first).

| id | costumes | posture | fight / special |
| --- | --- | --- | --- |
| `shrek` | tunic, royal, nightshirt, graduate, chained, muddy | heavy | brute / – |
| `fiona` | dress, royal, nightgown, battle, flowers | – | kungfu / fury |
| `baby` | fergus, farkle, felicia | toddler | sloppy / fury |
| `donkey` (fur) | plain, swapped, babyface, cattail | – | – |
| `puss` (removable hat) (fur) | boots, swapped, frizz, babyface, donkeytail, diaper | swagger | fence / eyes |
| `harold` | frog | – | – |
| `dragon` | plain, netted | – | – |
| `dronkey` (fur) | coco, peanut, bananas | – | – |
| `gingy` | plain, graduate, groom | cookie | kungfu / fury |
| `gingerbread` | bride, kid ×4 | cookie | kungfu / fury |
| `pinocchio` (removable hat) | plain, strings, carrier | puppet | kungfu / fury |
| `pig` | horst, dieter, heimie | waddle | kungfu / fury |
| `wolf` (removable hat) (fur) | nightgown, plain | slouch | brute / default |
| `mouse` (fur) | plain ×3 | bouncy | sloppy / trip |
| `cyclops` | plain, stage | brute | brute / haymaker |
| `cyclopskid` | plain | bouncy | sloppy / fury |
| `tree` | ed, steve, plain ×3 | brute | brute / haymaker |
| `horse` (fur) | chauncey, black, bay, barded | – | – |
| `cat` (fur) | white, grey, calico | – | – |
| `frog` | plain | – | – |
| `critter` (fur) | deer, rabbit, squirrel, raccoon | – | – |
| `bird` | bluebird, gull, owl | – | – |
`donkey:swapped` and `puss:swapped` keep their bodies and swap posture, expression and fidgets. `pinocchio:carrier` hides its pouch when the scene has a prop with id `carrier`.

## Cost and quality

| Tier | Mesh detail | Fur shells | Notes |
| --- | --- | --- | --- |
| min | 45% | off | no normal mapping, 128 px detail |
| low | 65% | off | |
| medium | 85% | 5 | crowds cast shadows from here up |
| high | 100% | 8 | parallax relief and eye depth |
| ultra | 100% | 12 | |

Each figure is one skinned draw call, plus one for fur. At full detail leads have 15–27k triangles, supporting cast averages 9k (Dragon and horses up to 20k) and extras have 5–7k. LOD 1 keeps half and LOD 2 a fifth, chosen by on-screen size and sooner when more than twelve figures share a scene. Distant figures animate every third frame. At most three figures wear fur at once.

Measured with `tests/shrek-the-third/beasts/bench.mjs` (twenty figures and a crowd of 200): about 1.1 ms of animation per frame, 184k figure triangles, 41k fur triangles and 105k crowd triangles on high; 67k and 42k on low.

## Rendering

One `MeshStandardMaterial` per figure goes through `R.shade` and feeds per-surface values to the shared lighting: subsurface scattering and thin transmission on skin and ears, sheen on cloth and fur, coat on eyes and gems, rim on fur and hair. Twenty shared detail layers hold normal, height and variation. Deep surfaces get parallax relief on high. Wear adds grime in cavities and near the ground. Occlusion is stored per vertex, computed from the sculpted shapes for heads and creature bodies. Without `gfx` the material falls back to its own lighting.

## Code

- `build/`: the generator, pure JS. `geo.js` (mesh kernel), `sdf.js` `skin.js` `simplify.js` (sculpting), `head.js` `faces.js` `snout.js` `eyes.js`, `body.js` `figure.js`, `garb.js` `kit.js` `hair.js` (wardrobe), `quad.js` `beasts.js` (creatures), `lod.js`.
- `cast/`: character descriptions. `roster.js` registers them.
- `rt/`: `cast.js` (cache, preload), `figure.js`, `biped.js` `creatures.js` `rigs.js`, `gait.js`, `clips/`, `face.js`, `talk.js`, `grips.js`, `mounts.js`, `springs.js`, `bodyfx.js`, `material.js` `detail.js` `fur.js`, `crowd.js`.
- `rt/tuning.js`: every feel value and switch.

Bone names follow `core/rig.js` with identity rest rotations. Bipeds are bound in an A-pose (arms about 57° below horizontal) so shoulders keep their shape; the solver reads each model's own rest directions.

### Adding a character or clip

Describe a biped as in `people/cast/leads.js`, register it in `roster.js` and add it to `EXTRA.CAST` or `EXTRA.COSTUMES` in `meta.js`. For a clip, add an entry under `rt/clips/` and its timing to `CLIP_META`. Clips write a pose in limb lengths (`rt/pose.js`), so one clip fits every body.

## Tests and tools

```
node --test tests/shrek-the-third/beasts/*.test.mjs tests/shrek-the-third/people/*.test.mjs
node tests/shrek-the-third/beasts/soak.mjs [chapter ...]        # live figures through every chapter
node tests/shrek-the-third/beasts/studio.mjs --compare shrek /tmp/cmp.jpg   # generated and hero side by side
node tests/shrek-the-third/beasts/studio.mjs --turn shrek,fiona /tmp/turn.jpg
node tests/shrek-the-third/beasts/studio.mjs --faces shrek /tmp/faces.jpg
node tests/shrek-the-third/beasts/studio.mjs --clips shrek@wave,jab /tmp/clips.jpg
node tests/shrek-the-third/beasts/studio.mjs --lineup costumes /tmp/all.jpg
node tests/shrek-the-third/beasts/scenes.mjs held /tmp/held.jpg      # or mounts, in the real engine
node tests/shrek-the-third/beasts/portrait.mjs tests/shrek-the-third/beasts/portraits.json /tmp/faces   # fixed close-ups in the real renderer
node tests/shrek-the-third/tools/shot.mjs --script tests/shrek-the-third/beasts/bench.mjs
node tests/shrek-the-third/beasts/export.mjs /tmp/glb shrek,fiona --clips idle,walk   # rigged .glb with baked clips
```

Exported models carry vertex colours, one material per surface and painted eyes. Shader detail and fur stay in the runtime.
