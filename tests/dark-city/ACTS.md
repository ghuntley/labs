# Dark City: sets and staging

All 29 chapters run end to end. `games/dark-city/js/sets/` holds the base sets and `js/story/act1..4.js` the staging. Each act folder `js/acts/actN/` refines them without editing the base.

## Try it

```
npm i --prefix /tmp/pw playwright-core
sh tests/dark-city/tools/pull.sh <branch> <owner>   # try another owner's unmerged work
node tests/dark-city/tools/setinfo.mjs            # sets and the scenes using them
node tests/dark-city/tools/setinfo.mjs hotel      # marks, things, shots, cast, goals
node tests/dark-city/play.mjs waking lobby        # headless playthrough of every branch, plus resume from every beat
node --test tests/dark-city/story.test.mjs        # the same for all chapters, plus name checks
Q=medium node tests/dark-city/tools/review.mjs /tmp/shots waking:room waking:1:find:2 set=hotel
python3 tests/dark-city/tools/sheet.py /tmp/shots /tmp/sheet.jpg 3 480
node tests/dark-city/tools/serve.mjs 8400
# http://localhost:8400/games/dark-city/?ch=midnight&s=1&b=5&q=medium&solo
#   &autoplay plays by itself, &quick races through
```

`review.mjs` renders deterministic stills (see its header for `BOT`, `HUD`, `EVAL`, `SIZE`). `window.DC` exposes `game`, `stage`, `R`, `SETS`, `STORY`, `launch(chapterIndex, scene, beat)`. With `?trailer=1`, `window.__TRAILER__` (`js/app/trailer.js`) steps frames by hand.

## Hooks

`js/acts/actN/index.js` exports:

```js
export default {
  sets:   { hotel: { ...def, build(k, o) {} } },     // replace or add a set; or hotel: base => ({ ...base, build })
  defs:   { hotel: { look: 'dim', lookOpts: {} } },  // override set-level fields
  dress:  { hotel: (k, o) => {} },                   // add to a set after it is built
  scenes: { 'waking/room': scene => ({ ...scene }) },// adjust staging
  images: { kind: 'act1/pic.webp' },                 // picture files, see below
  extra:  ['someName'],                              // names beyond vocab.js that you use and know exist
};
```

`act7`..`act14` apply after `act1`..`act6`. Each refines a group of sets first built there, with every scene played on them: import from the earlier folders, wrap with `sets: { id: base => ... }` or `dress`, and leave those folders unedited.

A replacement set must keep every mark, thing, shot, path and building id its scenes use, including scenes of other acts. `o` holds the scene's `opts`. Return new scene objects; do not mutate the ones given.

## Building sets: `js/core/kit.js`

`build(k, o)` is synchronous and also runs in Node, so touch `document` or three.js only inside `k.draw` and the hooks below. Importing `core/assets.js` or `vendor/three.js` at the top level is fine.

- `k.box(x, y, z, w, h, d, mat, { yaw, rx, rz, color, m, glow, k, solid, bevel, geo, reflect, keep })`, `k.cyl`, `k.ball`, `k.floor`, `k.wall`, `k.room`, `k.stairs`, `k.block` (invisible collider). `m` goes to `R.material`, `geo` to `R.box`.
- `k.prop(id, x, z, yaw, { y, s, variant, color, solid, state, glowOn, o, ready })`, `k.on`, `k.lamp`, `k.street`, `k.car`, `k.clutter(theme, x0, z0, x1, z1, { density, avoid })`.
- `k.model('act1/thing.glb', x, y, z, yaw, { s, o, batch, ready(obj, ctx) })` loads a glb from `assets/`; `o` goes to `R.adopt`.
- `k.sign`, `k.picture(kind, x, y, z, w, h, yaw, { lit, seed, px, src, over, clear, crop, slides })` (kind may be a function `(ctx, w, h, rand)`).
- `k.light(x, y, z, { target, color, intensity, range, angle, shadow, flicker, gobo, through, size, ... })` passes every field to `R.light`. `k.shaft`, `k.decal`, `k.emit`, `k.water`, `k.crowd`, `k.vista`.
- `k.draw(async ctx => ({ update(dt, t), set(v, thing), dispose() }))` with `ctx = { THREE, R, root, fx, props, cast, city, game, kit, stage, thing, vehicle, streetProp }`. Mark owned geometry `userData.own` and materials `userData.ownMat`. Static meshes with `userData.batch = true` are merged.
- `k.thing(name, { at, yaw, v, show, move, turn, scale, scale0, swing, hinge, solid, solidWhen, lift, size, on, lamp, bob, drive }, build)` for anything that changes. `drive: v => ({ open, on, t })` or `false` controls props inside.
- `k.mark`, `k.roof`, `k.path`, `k.shot(name, pos, at, { to, at2, dur, fov, fov2, ap, rel, roll, roll2 })` or `{ fn: (g, t, rig) => ({ pos, at, fov, ap }) }`, `k.area`, `k.city`.
- In `dress`: `k.ops` is the recorded list, `k.strip(op => bool)` removes drawn entries and keeps collision, `k.within(thing, (k, th) => {})` draws into an existing thing, `k.vary({ look, lookOpts, env, post })` changes set fields for this build.
- Set fields: `look lookOpts env post weather amb music reverb interior surface bounds mats props`, `load(R, g)` (awaited before building) and `ready(ctx)` (awaited after building, before batching and baking). The `title` set may add `demo`, scene fields such as `init` and `cast` for the backdrop of the main menu; a `main` shot with an `fn` and `dur: 1e9` is never reversed.

Surfaces of your own join the library with `registerSurface('act7/name', { path, avg, like, m })` from `js/gfx/registry.js` at module load ("Surfaces of your own" in `js/gfx/README.md`); `tests/dark-city/gfx/pack_surface.py` packs scanned maps.

Helpers live in `js/sets/common.js` and `js/sets/pieces.js`. Read `js/gfx/README.md` and `js/fx/README.md` once overlaid.

## Pictures

`images` maps a picture kind to `'path'`, `[paths]` (chosen by seed) or `{ src, tall, wide, seen, fit, over(ctx, w, h, rand) }`, where `tall` and `wide` suit the frame, `seen` is what a vision shows and `fit` is `'contain'` or `'stretch'`. `'kind#2'` picks one variant. It serves both `k.picture` and `{ vision: kind, inset }`. The lead supplies shared photographic pictures in `js/view/images.js`; add your own kinds freely.

## Staging

`js/core/dsl.js` lists beats and commands; `js/core/game.js` implements commands and `tasks.js`, `action.js`, `play.js` the beats. Camera: `cam('shot')`, `cam({ pos, at, to, dur, fov })`, `on('actor', 'close|mid|wide|low|high|back|two|over|full', { ang, dist, up, track, orbit, push })`, `say(group, { cam, on: { lineNumber: cmds } })`. Any command with `bg: true` runs without holding up the list. A plain function `g => {}` in a command list runs at once; check `g.fast` before cosmetic work.

Keep every dialogue group, keep scene ids and their order, and keep gameplay working. A `find` item without `act` plays a reach only when its label promises handling and the thing is within reach. Where its commands do not move the player, the player first steps up to what is handled (`approach: false` prevents that, `true` forces it). Anything that changes state must survive `skip`, so avoid putting lasting changes only inside `side(...)`. Browser tests visit some beats by kind, so keep the existing beat kinds in each scene.

## Rules

No text in the middle of the screen. Deterministic under `R.capture`. Keep `low` light enough for phones and `min` nearly free. Budget 10 MB of assets per act. Commit only inside `js/acts/actN/`, `assets/actN/` and `tests/dark-city/actN/`.

## Comparing with the film

`tests/dark-city/bench/shots.json` lists fixed shots across the game, each tied to a second of the film.

```
node tests/dark-city/bench/shoot.mjs /tmp/after --tag act2        # or --only regex, --tag face,hero,hotel --q medium --size 960x540
python3 tests/dark-city/bench/sheet.py /tmp/cmp.jpg --cols film,before=/tmp/before,after=/tmp/after
node tests/dark-city/bench/check.mjs                              # headless: every shot is still reached
```

## Light on faces, contact and performance

- `R.render` receives `shot: { mode, key, cut, cine, fov, at, subject, others, light, vision }`. `subject` and each of `others` is `{ a, id, model, fig, root, head, yaw, fwd, alien, speaking }`.
- Any shot, `cam(c, o)`, `say(g, o)` or the result of a shot `fn` may carry `subject` (an actor id, or `null`) and `light` (data defined in `js/gfx/README.md`, or `false`). `{ shotLight: l }` and the scene field `light` set it for what follows.
- `{ touch: [who, spec] }` and the cast option `touch` describe how a body meets the world; `js/perform/README.md` defines `spec`. `act(who, name, { at, o })` aims an act at an actor, thing or point.
- Figures receive `s.line` (what they say) and `s.heard` (what another says): `{ key, id, ch, text, mood, dir, fx, t, dur, voiced, over, inner, a, fig, next }`, plus `s.touch`, `s.actor`, `s.game`, `s.cine`, `s.subject`.
- `R.beginSet` receives `opts`, `chapter` and `scene`. `js/bake/` supplies light traced ahead of time through `R.baker`.
- `js/crowd/` may supply crowds in numbers: `k.crowd` goes through it, and `cast.ranks(list, o)` draws assembled Strangers. See `js/crowd/index.js`.
- `A.advance(secs)` steps without drawing and `A.settle()` lets exposure and accumulation converge (`R.settleFrames`).
- `js/view/lens.js` frames by shot size and lens on the figure's real eyes: `cam(single('emma', 'cu', { ang: 0.5, x: -0.3, mm: 85, push: 0.1 }))`, `over('john', 'emma', 'mcu')`, `pair(a, b, 'ms')`, `planted(pos, who, { size })`. Sizes `ecu cu mcu ms mls fs ws`. `rig.eyes(actor)` gives the real eye position and `rig.comfort` the player's settings.
- Loose single shots in staged conversations are drawn in automatically (`Closer` in `lens.js`), also for riders in boats and wheelchairs and, more loosely, for people holding something. Put `keep: true` on a shot or `keepFrames: true` on a scene to hold your own framing; shots from `lens.js` are always kept.
- The follow camera takes a stance per kind of play (`js/view/follow.js`) and leans gently toward the goal ahead. The scene field `cam: { dist, h, fov, shoulder, fixedYaw, plain }` adjusts it; `plain: true` keeps the older, higher camera.
