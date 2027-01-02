# fx: effects and cosmetic physics

`createFx(R)` returns the effects system, also reachable as `R.fx`. Every id in `FX` and `EMITTERS` is provided. Everything is pooled, scales with `q.particles` and `q.debris`, and repeats exactly under capture.

## One-shots: `g.fx(name, o)` or `fx.spawn(name, o)`

`{ pos | at | actor, to, dir, yaw, normal, surface, scale, color, colors, dur, radius, count, offset, socket }`

- Given an actor and no separate point, each effect starts at the natural place: `roar`, `fire_breath`, `burp`, `tears` and `music_notes` at the mouth, `ko_stars`, `idea`, `anger`, `zzz`, `hearts` and `sweat` over the head, spells at the hand, dust and shockwaves at the feet, the rest at the chest. Lasting effects follow the actor. `socket` picks another point (`'handL'`, `'head'`, `'chest'`, `'ground'`).
- `dir` aims; without it the actor's facing is used. `to` is the destination for `fireball`, `magic_bolt`, `zap`, `fire_breath`, `spell_cast`, `teleport` and `ground_crack` (a fissure racing along the ground).
- `speed` sets how fast `fireball` and `magic_bolt` fly. `radius` sets the reach of `shockwave`, `ground_crack`, `roar`, `fire_breath`, `explosion` and `magic_burst`. A radius above 2.5 spreads `hearts`, `petals`, `sparkle`, `zzz` and `birds_burst` over the area.
- `surface` (or the floor underneath) decides what dust, landings and debris look like.
- `count` sets how many for `fireworks`, `confetti`, `coins`, `hearts`, `birds_burst` and similar.
- Combat effects leave the floor and the fighters readable. `shockwave` and `ground_crack` send out a thin front and dust swept along the ground; `color` tints both. Wide glowing rings keep a thin edge at any radius, and hits that land together share their brightness. The `brawl` scene in the test scenes shows them at fighting sizes.

| Added id | What it does |
| --- | --- |
| `fizzle` | A spell that glows, sputters and dies in a curl of smoke. |
| `teleport` | Ribbons wind up the body, then a flash and a column of light at about 0.55 s. Hide the actor then. `to` adds an arrival; `arrive: true` plays only the arrival. |
| `spell_cast` | Streams of magic from the caster into `to`, ending in a burst (`dur` 1.2). |
| `high_note` | Rings of sound, then glass bursts at `targets: [[x,y,z], …]` or around the singer. |
| `alert` | A bouncing exclamation mark. |
| `smoke_vision` | Also works as a one-shot for `dur` seconds. |

Other options: `lightning` takes `from` and `height`; `fireworks` takes `height` and bursts in place when `pos` is over 8 m up; `leaves` takes `variant: 'autumn'`; `petals` takes `variant: 'blossom'`; `birds_burst` takes `variant: 'gull'`; `food_splat` takes `kind` (`tomato pie apple cake egg`).

## Emitters: `g.emit(name, o)` or `fx.emit(name, o)` → `{ set(o), stop(), object }`

`{ pos | at | actor | follow, offset, socket, to, dir, yaw, size, scale, rate, color, colors, count, radius, dur, light, visible }`

- `rate` multiplies the emission rate. `dur` stops the emitter by itself.
- `size: [x, y, z]` is the volume for area effects (`fog mist dust_motes fireflies magic_motes pollen embers falling_* confetti_rain butterflies birds mud_bubbles rain snow`). Given at floor level, the volume rests on the floor. On `fire`, `smoke` and `steam` it spreads the source over that patch. A single number scales point effects.
- `rain`, `snow` and `storm` travel with the camera unless given a `size` box. In the `storm` look, rain sized to cover the whole set travels with the camera as well.
- `fire`, `torch`, `candle`, `fire_breath`, `magic_beam` and `magic_aura` add their own light, except where the set already has a light within 2.5 m. `light: false`, a multiplier, or an `addLight` options object overrides that.
- In a view, `follow` (Object3D, actor or function) or parenting `emitter.object` moves the emitter with something.
- Any one-shot id also works as an emitter and repeats every `every` seconds.

| Emitter | Options |
| --- | --- |
| `smoke_vision` | `shape`, `height` above `pos` (or `to` for the centre), `size` in metres (2.2), `yaw` (faces the camera by default), `form` seconds, `amount` 0..1, `blow: [x,y,z]`. `set({ shape })` dissolves one picture into the next; `shape: null` clears it. |
| `fire_breath`, `magic_beam` | `to` or `dir`, `range` |
| `spotlight` | Shines from `pos` to `to`, or down onto `pos`/`actor` from above (or from `from`). `radius`, `intensity`, `angle`, `beam`. |
| `god_rays` | `count`, `height`, `radius`, `intensity`, `to` |
| `fountain` | `height`, `jets`, `spread`, `floor` or `drop` below `pos`. `ring` (a radius) spills the jets over a rim. |
| `waterfall` | Falls from `pos` to the ground or `to`. `width`, `yaw`, or a `size` box. |
| `wake` | `width`, `speed`, `dir` |
| `trail` | Follows a moving source. `width`, `life`, `variant: 'fairy' \| 'smoke'` |
| `birds` | Circles overhead, around an actor, or streams toward `to`. `variant: 'gull' \| 'crow' \| 'song'` |
| `storm` (added) | Driving rain, gusts and distant lightning. `lightning: false` or a frequency multiplier. |
| `fireworks` (added) | A continuing display. |
| `sparkles` (added) | Steady twinkling. |

Vision shapes: `pram bird cage father family ogre baby waffle cake unicorn horse nest chick crown heart castle sword ship tree star moon dragon donkey key house question skull butterfly`. `shape` also accepts an SVG path in a 100×100 box, a draw function `(ctx, 100) => {}`, a canvas or image, a list of `[x, y]` points in −0.5..0.5, or a short word.

## Lifetimes

Things made with `fx.emit`, `fx.rope`, `fx.cloth` or `fx.body` while a set is being built (inside `build`) live as long as the set and survive `fx.clear()` at beat changes. Things made later, for example in `g.view`, go away at the next beat. Pass `keep: true` or `keep: false` to choose. Emitters from `g.emit` are managed by the engine.

## Destruction and bodies

`fx.shatter(obj, { surface, dir, force, point, color })` hides the object and throws debris that suits the surface. `fx.restore(obj)` shows it again. Surfaces: `stone wood grass dirt mud sand water metal carpet glass leaves flesh` plus `ceramic hay food cloth paper rubber`; material ids map onto these. Kit props know their own material, so a vase left at the default `mat: 'wood'` still breaks like pottery. Custom objects can set `userData.surface` and `userData.debris` (a list of colours).

`fx.body({ object, pos, vel, spin, radius, mass, bounce, friction, gravity, life, drag, onHit })` → `{ pos, vel, push(v, spin), set({ pos, vel }), remove() }`. `fx.burst(pos, radius, force)` shoves loose bodies and debris.

## Ropes: `fx.rope({ from, to, length, slack, kind, width, color })`

`from` and `to` accept `[x,y,z]`, a Vector3, an Object3D, an actor, an actor id, a function returning any of these, or `{ actor, socket, offset }`. `socket`, `fromSocket` and `toSocket` choose the attachment on actors. Without `to` the rope hangs free. Kinds: `rope chain hair vine string wire ribbon fuse kelp`. `width` is the diameter. `taut: true` keeps it straight; `taper` thins the far end.

Handle: `set({ from, to, length, color, visible })`, `at(u)` → point, `end`, `object`, `remove()`.

## Cloth: `fx.cloth({ kind, pos, size: [w, h], yaw, color, trim, emblem, pattern, map })`

Kinds: `flag pennant banner curtain sail tapestry sheet cape`. `pos` is the top centre, or the top of the hoist for flags and pennants. The face looks along `yaw`.
`emblem`: `crown cross star sun fleur skull shield tree onion moon heart diamond none` or up to three letters. `pattern`: `stripes vstripes check split bend`. `cut`: `swallow point pennant` or `null`. `pin`: `top left corners all sides`. `map` replaces the painted design with a texture or canvas. `wind` scales the breeze, `attach` follows a moving point.

Handle: `object`, `set({ open, color, wind, pos, yaw, visible })` where `open` 0..1 gathers a curtain aside, `remove()`. Low tiers use a cheaper travelling wave.

## Decals: `fx.decal({ kind, pos, normal, size, color, opacity, rot, life })`

`scorch burn soot mud splat goo cream paint wet dust foam crack footprint rune`. `size` is the full width in metres; `life: Infinity` lasts until the beat ends.

## Projectiles

`fx.shots(list, g)` draws `g.play.shots`. Glowing: `magic fire frost shadow spark holy poison`. Solid: `arrow bolt spear rock cannonball tomato apple pie cake slipper egg snowball mud bottle horseshoe book cabbage fish bone onion star`. Shots accept `color` and `scale`. `fx.setShotFactory((kind, shot) => Object3D | null)` supplies custom models.

## Tests

`node --test tests/shrek-the-third/fx/fx.test.mjs`, `node tests/shrek-the-third/fx/browser.mjs`, and `node tests/shrek-the-third/gfx/shoot.mjs tests/shrek-the-third/fx/scenes.mjs fx_explosion,visions` for pictures. Tuning lives in `tuning.js`.
