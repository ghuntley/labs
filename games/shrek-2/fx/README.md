# fx: effects, weather and destruction

Every id in `EFFECTS` and `EMITTERS` (`core/ids.js`) has a recipe here. Scenes reach them through
`g.fx(name, o)` and `g.emit(name, o)`; the view calls `createFx(R)` from `index.js`.

## Effects

`g.fx(name, { pos | at | actor, to, dir, normal, surface, scale, color, dur, radius, count })`

| Option | Meaning |
| --- | --- |
| `pos` | Where it happens. Effects that belong on the ground settle onto it when `pos` is close. |
| `actor` | Places the effect on the body (stars over the head, tears at the eyes, roar and breath from the mouth, bolts from the wand) and sizes it to the actor's height. |
| `scale` | 0.2 to 15. Large effects move a little slower and throw more, smaller pieces. On an actor, a scale that already allows for a giant or a mouse is not applied twice. Small effects grow a little when seen from afar, and tabletop ones (`coins`, `potion_splash`, `sparkle`, `sound_rings`…) shrink to fit a close-up. Impact bursts are capped to stay inside the frame. |
| `radius` | Reach in metres for `shockwave`, `roar`, `explosion`, `magic_burst`, `crack`, `firework`, `bubble_pop`, `fire_breath`. |
| `color` | Honoured by every effect. Coloured fire and explosions turn magical. |
| `dur` | Seconds for `transform`, `stars`, `wand_beam`, `reflect_beam`, `roar`, `fire_breath`, `tears`, `smoke_heart`, and flight time for bolts. |
| `to` | Destination for `wand_bolt`, `wand_beam`, `reflect_beam`, `pepper`, `lightning`, `fireball`, `firework`, `sparkle`, `glitter`. Aims `roar`, `fire_breath`, `sound_rings`. |
| `dir` | Direction of a blow, slash, spray or breath. `slash` without `dir` is a full spin. |
| `surface` | Tints dust and picks the kind of debris. |
| `count` | Overrides the number of main particles. |

Notes on particular effects:

- `transform` lasts `dur` (default 2 s) and veils the body around the halfway point. The veil follows the pose. `g.transform()` fires it for you.
- `wand_bolt` arrives after 0.4 s unless `dur` says otherwise. Started beside someone holding a wand or casting, it leaves from the wand tip or hand.
- `wand_beam` and `reflect_beam` stay attached to a character standing at either end.
- `bubble_burst` on an actor dissolves the body into small bubbles in its shape, even when the actor is hidden in the same tick.
- `smoke_heart` wraps a `heartcloud` prop at the same spot, and a dragon nearby breathes it out.
- `fire_breath` travels and turns with its actor. `tears` roll down the cheek; four-legged and other creatures blubber.
- `shockwave` with both `dur` and `color` is a warning circle that fills over `dur`.
- `lightning` without `to` strikes down from the sky. `flash` is a camera bulb.
- `hit`, `hit_heavy`, `slash`, `pickup`, `land_dust` and other impacts keep moving through hit stop.

## Emitters

`g.emit(name, { pos | actor, offset, size, scale, color, rate, to, dir })` → `{ set(o), stop() }`

- `size` as a number is a radius for local sources (`fire`, `steam`, `cauldron`, `smoke`, `magic_aura`, `spotlight`) and a width for ambient fields. `[x, y, z]` is a box centred on `pos`.
- Weather and fields without `pos` follow the camera. Long fields fill only the part near the camera.
- `rate` multiplies emission.
- `magic_aura` on an actor clings to the body; `scale` 1.5 and up crackles. Without an actor or `size`, left where a `wand_beam` just struck, it holds that beam.
- `magic_trail` follows an actor or `set({ pos })`. Given the exact position of a prop and never moved, it rides with that prop.
- `milk_pour` and `potion_flow` fall from `pos` to `to`, or down to the ground.
- `steam` started by a scene is a hard jet; as a stage fixture it idles.
- `stage_lights` and `spotlight` hold back on stages that draw their own show lighting.
- gfx supplies the light for fires, cauldrons and auras.

## Destruction

`prop.smash({ dir, force, point })` breaks the prop's model into tumbling pieces that keep its colours. `force` above 10 is a giant's blow that throws pieces wide and high. Props marked `breakable` are cut ahead of time. `restore(obj)` removes the pieces and shows the object again. The `splinters`, `debris` and `shatter` effects add chips and dust.

## Quality and safety

Particle counts follow `R.q.particles` and thin out further when the pool fills. `min` drops sorting, soft edges, per-particle lighting, shadows and flashes. Bright flashes are limited to about three a second and follow the flash setting; with it at zero no light flashes are cast. Under capture the random sequence restarts with each scene. Particles stay sharp when depth of field blurs what lies behind them.

## Layout

| File | Contents |
| --- | --- |
| `index.js` | Public interface |
| `engine.js` | Clock, budgets, running effects and emitters |
| `tuning.js` | Budgets, timings, safety limits, per-tier settings |
| `sprites.js`, `ribbons.js`, `fields.js` | Batched particles, strips, GPU ambient fields |
| `debris.js`, `physics.js` | Chunks, fractured props, rigid bodies |
| `body.js` | Points on characters |
| `kit.js` | Building blocks for recipes |
| `magic.js`, `combat.js`, `liquid.js`, `world.js`, `emitters.js` | Recipes |

To add an effect, write a recipe `(K, e) => {}` in one of those files and list the id in `extra.js`.

`rope`, `cloth`, `physics`, `bubble`, `hasModel` and `model` are inert stubs; acts build their own models.

## Tools

```
node --test tests/shrek-2/fx/fx.test.mjs
node tests/shrek-2/fx/shoot.mjs transform,wand_beam,@fire --stage city --out /tmp/fx
node tests/shrek-2/fx/shoot.mjs --ch showdown --scene 4 --fx wand_beam
node tests/shrek-2/fx/record.mjs all --out /tmp/rec.json
node tests/shrek-2/fx/record.mjs --replay /tmp/rec.json
python3 tests/shrek-2/fx/atlas.py
```
