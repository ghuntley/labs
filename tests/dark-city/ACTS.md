# Dark City: sets and staging

All 29 chapters run end to end. `games/dark-city/js/sets/` holds the base sets and `js/story/act1..4.js` the staging. Each act folder `js/acts/actN/` refines them without editing the base.

## Try it

```
npm i --prefix /tmp/pw playwright-core
node tests/dark-city/tools/serve.mjs 8400
# http://localhost:8400/games/dark-city/?ch=midnight&s=1&b=5&q=medium&solo
#   &autoplay plays by itself, &quick races through
node tests/dark-city/play.mjs midnight          # headless playthrough of every branch, plus resume from every beat
Q=medium node tests/dark-city/tools/look.mjs /tmp/shots midnight:1:5:3   # chapter:scene:beat:seconds
```

`window.DC` exposes `game`, `stage`, `R`, `SETS`, `STORY`, `launch(chapterIndex, scene, beat)`.

## Hooks

`js/acts/actN/index.js` exports:

```js
export default {
  sets:   { hotel: { ...def, build(k, o) {} } },     // replace or add a set
  dress:  { hotel: (k, o) => {} },                   // add to a set after it is built
  scenes: { 'waking/room': scene => scene },         // adjust staging
};
```

A replacement set must keep every mark, thing, shot, path and building id its scenes use. `o` holds the scene's `opts`.

## Building sets: `js/core/kit.js`

`build(k, o)` is synchronous and also runs in Node, so touch `document` or three.js only inside `k.draw`.

- `k.box(x, y, z, w, h, d, mat, { yaw, rx, rz, color, m, glow, k, solid, bevel, reflect })`, `k.cyl`, `k.ball`, `k.floor`, `k.wall`, `k.room`, `k.stairs`, `k.block` (invisible collider).
- `k.prop(id, x, z, yaw, { y, s, variant, color, solid, state })`, `k.on`, `k.lamp`, `k.street`, `k.car`, `k.clutter(theme, x0, z0, x1, z1)`.
- `k.model('act1/thing.glb', x, y, z, yaw, { s })` loads a glb from `assets/`.
- `k.sign`, `k.picture(kind, x, y, z, w, h, yaw, { lit, seed, px })` (kind may be a function `(ctx, w, h, rand)`).
- `k.light(x, y, z, { target, color, intensity, range, angle, shadow, flicker, ... })` passes extra fields to `R.light`. `k.shaft`, `k.decal`, `k.emit`, `k.water`, `k.crowd`, `k.vista`.
- `k.draw(async ctx => ({ update(dt, t), set(v, thing), dispose() }))` with `ctx = { THREE, R, root, fx, props, cast, city, game, kit, stage, thing, vehicle, streetProp }`. Mark owned geometry `userData.own` and materials `userData.ownMat`.
- `k.thing(name, { at, yaw, v, show, move, turn, scale, scale0, swing, hinge, solid, solidWhen, lift, size, on, lamp, bob }, build)` for anything that changes.
- `k.mark`, `k.roof`, `k.path`, `k.shot(name, pos, at, { to, at2, dur, fov, fov2, ap, rel })`, `k.area`, `k.city`.
- `k.ops` is the recorded list; a `dress` hook may edit or remove entries before adding its own. Set `def.lookOpts` and `def.env` for the renderer.

Helpers live in `js/sets/common.js` and `js/sets/pieces.js`.

## Staging

`js/core/dsl.js` lists beats and commands; `js/core/game.js` implements commands and `tasks.js`, `action.js`, `play.js` the beats. Camera: `cam('shot')`, `cam({ pos, at, to, dur, fov })`, `on('actor', 'close|mid|wide|low|high|back|two|over|full', { ang, dist, up, track, orbit, push })`, `say(group, { cam, on: { lineNumber: cmds } })`.

Keep every dialogue group and keep gameplay working. Anything that changes state must survive `skip`, so avoid putting lasting changes only inside `side(...)`.

## Rules

No text in the middle of the screen. Deterministic under `R.capture`. Keep `low` light enough for phones. Budget 10 MB of assets per act.
