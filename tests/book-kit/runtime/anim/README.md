# anim

Body animation for kit figures: a motion library, a runtime animator, a bridge to a game's own skeleton, and baked motion for crowds.

Units are metres, seconds and radians. Model space follows `core/rig.js`: +z forward, +x is the figure's left. Positive yaw turns left, positive pitch looks up. Sides are `'L'` and `'R'`.

## Quick start

```sh
node tests/book-kit/tools/install.mjs my-game --modules cast,anim
sh tests/book-kit/tools/anim/fetch.sh --sets core,talk,seat,melee --to games/my-game/assets/kit/anim
```

```js
import { install } from './kit/anim/index.js';
const anim = await install(engine, { ground: (x, z) => terrainHeight(x, z) });   // loads anim/clips.bin

const a = anim.animator(figure, { seed: 'hero' });
a.hold(sword, { kind: 'sword' });
a.lookAt(enemy);

// every frame
a.move(speed);                       // you move figure.root; anim matches the stride
figure.update(dt);                   // cast does this for you unless you took it over

// on input
a.act('sword_attack', { hitAt: 0.12, target: enemy, onHit: (e, h) => { a.freeze(0.06); damage(enemy); } });
```

A missing pack only logs a warning and figures keep their bind pose. Pass `strict: true` to throw instead.

## Choosing clips

`tools/anim/fetch.sh` unpacks the library to `/tmp/kit/lib/anim` and, with `--to`, writes one `clips.bin` plus `CREDITS.md` for a game.

```sh
sh tests/book-kit/tools/anim/fetch.sh --list sword
sh tests/book-kit/tools/anim/fetch.sh --sets core,talk --clips 'swim*,read' --exclude 'sprint' --sex m --alias sayAngry=talk_angry --to out/anim
```

Sets: `core idle loco talk seat daily fists melee guns combat young scifi medieval crowd all`. Always include `core`. `--add extra.bin` merges imported clips, `--max-kb` enforces a budget. Clips cost about 2.5 KB each. `assets/anim/clips.bin` in this repo holds the first-drop set.

Names are `snake_case`. `_f` takes are chosen for female figures, `_2` and `_3` are variants (`{ vary: true }`), and `name@m` mirrors. Missing names fall back along the name and through common aliases (`die`, `hit`, `slash`, `punch`, `jump`, `sit`). An unknown name in `act()` warns once and returns a finished handle with `missing: true`.

Clips available now:

| Category | Clips |
| --- | --- |
| `idle` | `idle` `idle_2` `idle_wait` `idle_look` `idle_nervous` `idle_angry` `idle_sad` `idle_arms_folded` `fidget_scratch` `fidget_face` `idle_child` `idle_teen` |
| `talk` | `talk` `talk_2` `talk_3` `talk_calm` `talk_excited` `talk_angry` `talk_nervous` `talk_proud` `talk_sad` `listen` `listen_calm` `listen_angry` `listen_sad` `sit_talk` `sit_listen` |
| `gesture` | `nod` `shake` `shrug` `laugh` `wave` `clap` `think` `present_r` `point` |
| `loco` | `walk` `walk_slow` `walk_fast` `jog` `sprint` `run` `walk_back` `walk_l` `walk_r` `sneak` `crouch_walk` `swim` `swim_idle` `walk_child` `run_child` `walk_teen` |
| `move` | `walk_start` `walk_stop` `run_stop` `turn_l90` `turn_r90` `jump_start` `jump_air` `jump_land` `roll` |
| `seat` | `sit` `sit_relaxed` `sit_table` `sit_down` `stand_up` `crouch` `crouch_down` `crouch_up` `kneel` `get_up` |
| `daily` | `drink` `drink_idle` `read` `pickup` `interact` |
| `work` | `work_bench` |
| `fight` | `fist_idle` `fist_jab` `fist_cross` `fist_kick` `fist_walk` `sword_idle` `sword_walk` `sword_attack` `sword_attack_2` `sword_heavy` `sword_thrust` `sword_block` `sword_back` `sword_l` `sword_r` |
| `react` | `hit_front` `hit_head` `stagger` `dodge_l` `dodge_r` `die_back` `dead_back` |

## Service

| Call | Purpose |
| --- | --- |
| `install(engine, { packs, ground, onStep, auto, tuning, strict })` | Returns the service, also at `engine.services.anim`. `auto: true` updates every animated figure from the engine. `onStep(side, pos, speed, animator)` hears every footstep. |
| `load(paths)` | Adds packs. |
| `animator(figure, opts)` | Creates the animator, also at `figure.anim`. |
| `follow(figure, host, opts)`, `autoMap(host)` | Host bridge. |
| `has`, `info`, `list(filter)`, `resolve(name, { sex })` | Lookup. `filter` is a category, tag, or `{ cat, tag, mood, sex, posture }`. |
| `sample(name, t, out, figure)`, `rootAt(name, t)` | Raw pose and accumulated root motion `[x, y, z, yaw]`. |
| `socket(figure, name)` | `Object3D` on `handL handR back chest head hips hipL hipR`. |
| `pair(a, b, name, opts)` | Plays both halves of a paired clip. |
| `bakeCrowd(names, opts)`, `crowd(bake, opts)` | Instanced crowds. |
| `addClip({ name, dur, loop, q, p, c, rm, ...meta })` | Registers a clip made at runtime. |
| `tuning`, `stats()`, `trim(keep)`, `setTier(q)`, `dispose()` | |

## Animator options

`seed`, `sex`, `age` (default from `figure.meta`; under 13 and under 18 pick child and teen gaits), `idle`, `gait`, `style`, `ground(x, z, y) -> height | { y, n }`, `rootMotion` (`'apply'` moves `figure.root`, `'report'` only fills `a.rootDelta`, `'ignore'`), `autoMove` (read speed from how `figure.root` moves), `gaitScale`, `perform`, `fidget`, `vary`, `seat`, `seatFeet`, `swing`, `timeScale`, `lod`, `onStep`.

Games whose characters move faster than people do can pass `gaitScale: 0.7`: the gait is chosen as if moving slower while the feet still cover the real ground.

## Animator methods

| Method | Effect |
| --- | --- |
| `move(speed, dir = 0, { gait, phase })`, `move(velocity)` | Locomotion. `dir` is relative to facing; negative speed walks backward. |
| `play(name, { fade, speed, at, t, phase, loop, mirror, vary, shift })` | Sets a base clip. `play(null)` returns to locomotion. Moving between standing, sitting and crouching plays the transition unless `shift: false`. |
| `setPhase(p)`, `seek(t)` | Drives the base clock from outside, as 0..1 or seconds. Call every frame to keep figures in unison. `setPhase(null)` lets it run again. Without a base clip, `setPhase` drives the gait cycle. |
| `baseHandle` | The base clip as a handle: `{ name, t, dur, phase, seek, setPhase, resume, setSpeed, stop }`. |
| `turn(angle, { dur })`, `face(target)` | Turn in place. |
| `act(name, opts)` | One-shot, returns a handle. |
| `stop(fade)` | Ends one-shots. |
| `layer(id, name, { mask, weight, additive, fade, speed, t, phase, loop })` | Persistent overlay. `layer(id, null)` removes it. |
| `lookAt(target, { weight, body, snap })` | Head, neck and spine follow. Falls back to `figure.look`. |
| `aim(target \| { yaw, pitch })` | Turns the upper body toward a target. |
| `reach(side, target, opts)` | IK for `'L' 'R' 'auto' 'footL' 'footR'`. See below. |
| `hold(obj, { kind, hand, grip, support, stance, offset })` | Puts a prop in hand. `hold(null)` removes it; `drop(side)` leaves it in the world. |
| `tipOf(side)`, `trail(side, n, span, out)` | World position of a held prop's tip, and `n` samples of `[grip, tip]` over the last `span` seconds for sword trails. |
| `hand(side, pose, weight)` | Finger pose: `relaxed fist open grip point flat loose cup pinch claw trigger glass hook paper`. |
| `flinch(dir, k)` | Additive recoil along a world direction. |
| `freeze(sec)`, `freeze()`, `freeze(false)` | Hit stop. With no argument it holds until `freeze(false)`. `figure.update(0)` also holds. `a.timeScale` slows one figure. |
| `setSeat(h, { feet, swing })` | Seat height. Feet that reach the floor are planted; otherwise the legs hang and swing gently. `feet`: `'auto' 'plant' 'dangle'`. |
| `setGait(name)`, `setStyle(s)`, `setGround(fn)`, `mount(ride, opts)` | |
| `on(event, fn)` | `step hit start end hold touch *` and clip events. Returns an unsubscribe. |
| `reset()` | After a teleport or cut. The next update, even with `dt = 0`, lands fully in the new pose and look direction. `figure.teleport()` from cast triggers it too. |
| `pose(name, t)` | Shows one frame with no procedural motion. |
| `state` | `{ base, act, t, speed, moving, posture, phase, frozen, dangling, rootDelta, lookYaw, lookPitch }` |

Targets can be a `Vector3`, `[x, y, z]`, `{ x, y, z }`, `Object3D`, `Figure`, animator, or a function returning one.

### `act(name, opts)`

| Option | Meaning |
| --- | --- |
| `hitAt` | Seconds from now until contact. The wind-up is time-warped. Below what 2.5x speed allows (`maxRate`), playback starts late in the clip so the strike still reads; 0.08 s works. |
| `windup` | Draw back, hold, and strike so contact lands this many seconds from now. |
| `hold: 'windup'` | Draw back (over `windup` seconds if given) and wait for `handle.release(hitAt)`. |
| `recover`, `dur`, `speed`, `at`, `until` | Other timing. `dur` fits the whole clip. |
| `target` | Steers and fits a strike onto a figure or point. `track` (0..1, default 0.6) is how far into the wind-up it keeps following, so late dodges work. `gap`, `lunge`, `warp`, `steer` tune it. On a block, `target` names the attacker and the blades meet. |
| `travel`, `dir` | Distance the move covers. Far beyond the clip's own stride it becomes a dash, e.g. `act('dodge_l', { travel: 4, dur: 0.36 })`. `dir` sets the direction and also works for clips without root motion. |
| `root` | Overrides `rootMotion`. Use `'ignore'` when your simulation owns position. |
| `mask`, `upper`, `weight`, `additive`, `slot` | Masks: `full upper upperFull lower legs arms armL armR sideL sideR head spine torso talk loose` or `{ region: weight }`. Gestures mask themselves while moving or seated. |
| `hold`, `loop`, `mirror`, `vary`, `then` | `hold: true` keeps the last frame, `'key'` the signature pose. |
| `queue`, `priority`, `manual` | `queue` waits for the cancel window. `manual` leaves the clock to `seek`. |
| `fade`, `fadeOut`, `onHit`, `onEvent`, `onHold`, `onEnd` | Callbacks run after that frame's pose is solved. |

Handle: `{ name, clip, t, dur, hitT, done, active, held, winding, cancellable, promise, stop(fade), release(hitAt), seek(t), setPhase(p), resume(), setSpeed(s), deflect(k) }`.

```js
const h = enemy.act('sword_heavy', { hold: 'windup', windup: 0.5, target: hero });
telegraph(h);
// later, when the AI commits
h.o.onHit = (e, h) => { if (hero.blocking) { h.deflect(); } else hurt(); };
h.release(0.15);
```

### Reaching and touching

`reach(side, target, { weight, fade, touch, hold, normal, pole, hand, point, onTouch })` returns `{ promise, stop() }`. `touch: true` reaches, touches and withdraws. `point: true` points. To touch another figure use `{ on: other, part: 'shoulderL' }` with parts `chest back upperBack belly lowerBack head face neck nape shoulderL/R armL/R wristL/R handL/R hipL/R kneeL/R thighL/R`. Contact is solved against `figure.colliders`.

### Props

Origin at the centre of the grip. Handled items point +y to the tip with the edge or front toward +z. Guns point the barrel +z with +y up. Optional `userData.sockets` `{ grip, support, tip, muzzle }` and `userData.hold`. `build` props follow this.

Kinds: `sword dagger axe hammer club tool greatsword spear staff shield bow pistol rifle torch cup bottle book paper phone box lantern generic`. Weapons switch to their stance; pass `stance: false` to carry one casually. `offset: { pos, rot }` corrects other conventions.

### Style

`style: 'tired'` or `{ posture, lean, slouch, chest, head, headTilt, shoulders, fwd, armOut, stance, drop, breath, breathRate, sway, energy, pace, weight }`. Postures: `neutral upright proud slouch tired old tense timid heavy teen child`.

## Performance from `figure.intent`

`face` fills this in; games can write it directly.

```js
figure.intent = { mood: 'angry', moodK: 0.8, energy: 0.9, speaking: true };
figure.intent.gesture = { name: 'point', id: 1, target: other };
```

Fields: `mood`, `moodK`, `energy`, `speaking`, `listening`, `silent`, `delivery`, `beat`, `beatId`, `gesture`, `breath`, `headDriven`. Gestures: `nod shake shrug laugh cry think point present wave beckon explain dismiss plead stop sigh startle recoil lean_in lean_back open count fist hand_chest facepalm bow salute clap cheer`. Those without a clip use a procedural stand-in.

## Host bridge

Keep your own skeleton and gameplay poses, and show a kit figure.

```js
const a = anim.animator(figure, { seed: id });
const b = anim.follow(figure, hostActor, { preset: 'red-rising', hide: true, props: 'carry', weight: 0 });
// kit animation by default; hand the body back to the host for its special poses
b.set(hostActor.climbing ? 1 : { armR: 1 }, 0.2);
hostActor.update(dt, s); figure.update(dt);
```

Weights: 1 is the host, 0 is the kit. Regions: `all upper lower body hips spine head arms armL armR legs legL legR hands` or bone names.

| Option | Meaning |
| --- | --- |
| `preset` | `'auto'`, `red-rising wrinkle-in-time howling-dark antimemetics snow-crash recursion the-martian children-of-men eisenhorn left-hand-of-darkness neuromancer kit biped ue mixamo humanik vrm`. Unknown rigs are mapped by name, then by shape. |
| `weight` | Initial weights, default 1. |
| `place` | `'root'` (default) moves `figure.root` with the host; `'none'` leaves it. |
| `fit` | `'scale'` keeps kit proportions, `'size'` scales the figure to the host, `'reach'` pulls hands and feet onto the host's. |
| `hide` | Stops drawing host meshes. |
| `props: 'carry'` | Moves objects parented to host bones, now or later, onto the kit bones. |
| `reverse` | Writes the kit pose onto the host skeleton instead. |
| `offset`, `yaw`, `floor`, `rest: 'current'`, `syncVisible` | Adjustments. |

`host` may be an actor `{ root, bones, mesh }`, `SkinnedMesh`, `Skeleton`, `Object3D`, bone array, or `{ host, map: { kitBone: hostBone }, names, rest }`.

Bridge: `{ weight, map, preset, set(w, fade), attach(obj, bone), anchor(bone), carry(), record(name, dur, drive, meta), update(dt), dispose() }`. With an animator attached, kit legs follow the host's movement and root motion switches to `'report'`.

### Importing existing clips

```sh
node tests/book-kit/tools/anim/import.mjs red-rising --list
node tests/book-kit/tools/anim/import.mjs red-rising --clips 'slash*,roll' --prefix rr_ --out rr.bin
node tests/book-kit/tools/anim/import.mjs take.bvh --out take.bin      # .bvh .glb .gltf .fbx
```

For other games, or for hand-written poses, record in the page: `anim.addClip(b.record('climb', 1, t => poseHost(t), { loop: true }))`.

## Crowds

```js
const bake = anim.bakeCrowd(['idle', 'walk', 'sword_idle'], { joints: figure.joints });
const c = anim.crowd(bake, { geometry, material, count: 200, props: [{ geometry: bladeGeo, kind: 'sword' }] });
scene.add(c.object);
c.set(0, { pos: [1, 0, 2], yaw: 0.5, clip: 'walk', phase: 0.3, speed: 1, tint: [1, 0.8, 0.7] });
c.play(0, 'idle', 0.3);
c.setPhase(beat);                    // everyone in unison
```

`cast.crowd()` uses the same bake. Layout: one row per frame, three RGBA texels per bone holding a 3x4 matrix from bind space to posed model space. `bake.remap[kitBone]` gives the column. `CROWD_GLSL` has the skinning code.

## Cost

About 0.02 ms of CPU per figure with full IK, 0.005 ms far away, 0.035 ms per bridge. Figures drop IK and update less often with distance, per tier in `tuning.js`. Every value there can be changed live through `anim.tuning`.

## Tools

- `node tools/anim/film.mjs out.mp4 --q part=fight` and `node tools/anim/sheet.mjs out.jpg 'sword*'` render the harness (`harness/anim.js`, `harness/anim-bridge.js?host=...`). `fetch.sh --dev` supplies bodies.
- `node tools/anim/bench.mjs` measures cost.
- `python py/anim/build.py --fetch` rebuilds the library from `py/anim/clips.py`; `tools/anim/publish.mjs` publishes it.
- `node --test test/anim.test.mjs`
