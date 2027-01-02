# fx: effects and cosmetic physics

`createFx(R)` returns `fx` (`V.fx`, `ctx.fx`, `R.fx`). From scenes use `g.fx(name, o)` and `g.emit(name, o)`.

## One-shots: `g.fx(name, target | o)`

`o: { pos | at | actor, up, dir, to, from, scale, color, surface, size, dur, kind }`

- `surface` picks dust and debris for `dust land step chips debris shockwave`. When omitted it is read from the ground, and water under the point turns dust and landings into splashes.
- Aimed at an actor without `up`, body effects (hits, stars, sparkles, notes…) move up to the body.
- `dir` defaults to the facing of the nearest actor for `heart_smoke breath_mist spit tears roar_wave`.
- `to` sends `fairy_dust`, `spit`, `zap` and `fire_burst` to a target. `fire_burst` with `from` arrives as a jet from there. Bursts that land on a burning jet or on each other are reduced, and all are a little smaller during play.
- `transform` wraps the actor in a twisting column of golden filaments that rises from the feet, for `dur` (2.6 s). `kind: 'sunset' | 'sunrise'` (or `transform_sunset`, `transform_sunrise`). If the scene also runs its own `magic_swirl` on that actor, the scene's swirl is used alone.
- **Grand transformation:** `g.fx('transform', { at: a, kind: 'grand' })` (or `grand: true`, or `scale` 2 and up) raises a 9 m column for 5 s and ends in a ground wave. `height` sets the column, `palette: 'sunset' | 'sunrise'` its colours, `wave: false` or a radius in metres the ending.
- **Ground wave:** `g.fx('magic_burst', { at, kind: 'wave', radius: 22, dur: 2.4, height, to | dir })` rolls a wave of golden light along the floor. `to` or `dir` sends most of it one way, for example down a nave. `shockwave` with `kind: 'magic'` does the same.
- `stars` circles the head of the actor at `pos`.
- Extras beyond `FX`: `step hearts zzz transform_sunset transform_sunrise transform_grand magic_wave`. Use the `kind` forms above from scenes, since the audit only knows `FX` ids.

## Emitters: `g.emit(name, o)` → `{ set(o), stop() }`

`o: { pos | at | actor, socket, up, dir, to, size, scale, color, rate, light, dur, follow, count, range }`

- `size: [w, h, d]` is a box centred on `pos` for ambient effects (motes, fireflies, leaves, mist, rain). For fires it is the footprint and flame height standing on `pos`.
- `rate` multiplies emission. `count` sets how many creatures a swarm has. `follow: true` (without `pos`) keeps an ambient effect around the camera.
- Fires, `dragon_fire`, `magic_swirl` and `will_o_wisp` bring a light. `light: false` turns it off, a number scales it. A fire placed within about 2 m of an authored flickering light adds none of its own.
- `color` on a fire gives blue or green flames.
- `set({ on: false })` / `set({ on: true })` puts a fire out and relights it.
- `dragon_fire`: `{ actor, socket: 'mouth', to | dir, range, scale }`. The jet splashes on whatever it hits and leaves scorch marks. One actor breathes one jet at a time.
- During play, dragon fire, fire bursts and area fires (`size`) thin out between the camera and the hero and fade near the lens, and standing fires well in front of the hero dim. Cutscenes show them whole.
- `magic_swirl`: `{ actor, kind: 'gold' | 'sunset' | 'sunrise' | 'grand', color, reverse, height, power, veil }`. `power` 0..1 grows the column and `veil` 0..1 hides the body; both can be changed with `set`. The column reaches down to the floor when the actor is lifted. Stopping a grand swirl releases a ground wave (`wave: false` prevents it, `to` aims it).
- `fountain`: `{ spread, floor }`. `ale_gush`: `{ dir }`. `will_o_wisp`: `{ range }`. `mirror_shimmer` (extra): `{ size: [w, h, .1], yaw }`.
- `bubbles` with a `color` become mud bubbles on the surface.

Automatic: footsteps of running characters, flames on held `torch` and `candle` (`actor.data.lit = false` disables; an explicit emitter on the same socket takes over, and stopping it leaves the torch out), and particles for the body effects `sparkle magic wet soot`.

## Destruction and bodies

`g.prop(id).smash({ dir, force, point })` calls `fx.shatter(obj, { surface, dir, force, point, pieces, life })`. The mesh is cut into pieces that keep its materials. Surfaces: `wood stone metal straw cloth` plus `glass pottery ceramic ice bone`; glass and pottery are also recognised from `smashFx` or the prop's name. `fx.restore(obj)` undoes it.

```js
const b = fx.body(obj, { vel: [x, y, z], spin: 5 | [x, y, z], mass, bounce, fric, life, sphere, onHit(speed), onEnd(obj) });
b.push([ix, iy, iz], at); b.vel; b.pos; b.asleep; b.remove();
fx.debris('stone', pos, { count, size, dir, force, color });
fx.decal('scorch', pos, normal, { size, color, opacity, life });
```

## Ropes and chains

```js
const r = fx.rope({ from, to, kind: 'rope'|'chain'|'vine'|'string'|'cable'|'web', sag, width, length, color,
                    load: object3D, offset: [0, -1, 0], mass });   // no `to`: hangs free with `load` on the end
r.set(a, b); r.set({ length }); r.at(u); r.end; r.push([x, y, z]); r.release('to'); r.cut(u); r.remove();
```
`from` and `to` may be Object3Ds to follow.

## Cloth

```js
const c = fx.cloth({ kind, w, h, pos, yaw, color, color2, material: 'velvet' | Material, map, art: false | 'flag'|'banner'|'stripes',
                     pin: 'top'|'left'|'right'|'corners'|'top2'|'edges'|'sides'|'none'|(u, v) => bool, wind, colliders: [{ box: [cx,cy,cz,sx,sy,sz], yaw } | { sphere: [x,y,z,r] }], attach: object3D });
c.set({ pos, yaw, open: 0..1, visible }); c.push([x, y, z]); c.release(); c.remove();
```
Kinds: `flag pennant banner tapestry curtain cape sail sheet awning tent tablecloth bunting`. `pos` is the top centre; for flags and pennants it is the top of the hoist and the cloth streams toward local +X. `tablecloth` drapes over a table under `pos` (`table: [w, d]`). Cloth moves out of the way of characters. Below `medium` it holds a still pose.

## Rope bridge

```js
// in the set definition (pure, safe in simulation code)
import { span } from '../../../fx/span.js';
const B = { from: [x, y, z], to: [x, y, z], width: 2.6, sag: 2.5 };
colliders: [...span(B).colliders(undefined, { id: 'bridge' })]
// in the view
const b = fx.bridge({ ...B, rail: 1.1, gaps: [[.4, .43]], missing: .03, posts: true, persist: false, flimsy: 0..1 });   // flimsy: thin gappy planks, sparse zig-zag lashings
b.heightAt(u); b.pointAt(u, side); b.project(pos);   // u 0..1 along the span
b.sway(1); b.set({ loads: [{ pos | u, weight }] });  // characters standing on it load it automatically
b.burn(u | pos, { speed, max, collapse: seconds }); b.burning(u);
b.heave(u, { y, x, roll, w: 8 });                   // hold the deck displaced around u; heaveK(u, c, w / len) in span.js gives the share felt elsewhere
b.drop(u?, { shed: .35, wall, now }); b.reset(); b.remove();   // wall: metres out from `from` where the falling half comes to rest
```
The deck dips and sways a little around the resting curve, so walkers on `span().colliders()` stay planted. The bridge rebuilds itself between scenes unless `persist`. Turn its colliders off with `g.world.toggle('bridge', false)` when it falls.

## Lava

`def.water: [{ kind: 'lava', y, area | disc | poly | ellipse }]` or `fx.lava(spec)`.
Options: `path: [[x,y,z]…], width` for a river or fall, `flow: [x, z]` m/s, `scale`, `crust` 0..1 (default .3), `glow`, `color`, `rim: true` (crust along the edge of an `area`), `light: false`, `intensity`, `under: false`, `fx: false`, `rate`.
Large bodies light the scene from below and put an ember glow on nearby rock (`env.ember`). Bodies over 60 m across add no lamps of their own; `light: true` forces them. Handle: `set({ y, glow, crust, flow })`, `burst(pos, k)`, `levelAt(x, z)`, `remove()`.

## Lifetime

Handles made directly (`fx.emit`, `rope`, `cloth`, `bridge`, `lava`) live until removed or the set unloads. `fx.clear()` between scenes drops particles, debris, decals and timed effects.

## Inside

`particles.js` one instanced, sorted, premultiplied draw; `bursts.js`, `emitters.js`, `hero.js`, `magic.js` recipes; `physics.js`, `soft.js`, `bridge.js`, `lava.js`; tuning and switches in `tune.js`.
Rebuild assets with `python3 tests/shrek/fx/atlas.py` and `lava.py`. Test with `node --test tests/shrek/fx/fx.test.mjs`; look with `node tests/shrek/gfx/look.mjs tests/shrek/fx/shots.mjs`.
