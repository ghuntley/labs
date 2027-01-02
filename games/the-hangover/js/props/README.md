# Props

`createProps(R)` supplies vehicles, creatures, hand items, shared models, effects and loose physics. `load(ids)` preloads; `create`, `item` and `creature` return at once and fill in when their files arrive. `create` accepts a `Thing` or a plain object with the same fields.

## Vehicles

Every entry in `VEHICLES`. The view drives them from the thing's fields:

- `speed` (m/s) spins the wheels, `steer` (-1..1, positive toward +X) turns them.
- `open` lifts the boot or tailgate. `doors` opens doors: a number for all, a list per seat `[fl, fr, rl, rr]`, or a map such as `{ fl: 1 }`. On the van a plain number slides the kerb-side cargo door.
- `lights`, `brake`, `siren`. Reversing shows the reverse lamps.
- `state`: `classic` has `clean topdown wrecked trashed ruined`; `cruiser` and `suv` have `clean dented`. Crash damage is on the passenger side (-X).

`data` options: `color` (paint), `seed` (picks a paint), `traffic` (cheap version), `top` (0 or 1 overrides the soft top), `hood` (0..1), `hazard` (flashing indicators), `doors`, `fill` (scales the soft cabin light that comes on when someone is aboard; `0` turns it off, a positive number forces it on).

## Creatures

`creature(actor)` returns a figure like a person's. Clip lengths are in `clips.js`. Gaits follow `actor.speed`, or movement when something drags the actor. `actor.gaze` turns the head. `actor.seat` lifts the creature onto a mattress or couch.

- `roar` and `swipe` play over `idle`, `sit`, `lie` and `stalk`. `stalk` with no speed is a coiled crouch.
- The tiger watches whoever is nearest. `roar` and `swipe` aim at its gaze or facing target, else the nearest person, else the cutscene camera, and it swings its body round when that target is off to one side. A `fixed` tiger also turns to follow `actor.turn()`.
- A tiger mounted in a car is fitted onto the back seat automatically, curled up across it or sitting up when mounted facing forward. With a passenger on the same bench it keeps to the free half.
- Sockets: `head`, `mouth` (also `R` and `L`), `back`, `chest`.
- The chicken walks, runs, pecks and flaps. The baby sits with his legs forward, or lets them hang bent from the carrier when carried. He reclines in a `car_seat`.
- Human clip names such as `sneak`, `cheer` or `laugh` map onto creature clips (`CREATURE_ALIAS` in `clips.js`).

## Hand items

`item(id)` returns a Group with its origin at the grip, +Y up and +Z forward, or `null` for an unknown id. Its bounds are right immediately, even before the mesh loads. `userData.grip` says how it is carried and `userData.radius` gives the radius of the held part in metres. The same table is plain data in `itemdata.js`.

| grip | Meaning | Examples |
| --- | --- | --- |
| `upright` | Fingers round a vertical body. | cups, bottles, bouquet, radio |
| `flat` | Pinched near the lower edge, lying in the XY plane with the face toward +Z. | phone, paper, clipboard, book, cards, steak |
| `point` | Aimed along +Z, top toward +Y. | taser, flashlight, remote, pen, cigar |
| `swing` | Long handle along +Y, head up. | bat, crowbar |
| `hang` | Carried by a handle with the body hanging below. | bags, keys, extinguisher |
| `tray` | Horizontal, resting on the palm. | tray, plate |
| `palm` | Small thing sitting in the hand. | chips, dice, ringbox |
| `wear` | Origin at the centre of the head, for the `head` socket. | shades, cap |

To lay a `flat` item on a table, turn it -90° about X. Very small items (ring, tooth, single chip) are modelled a little oversize so they read on screen.

## Shared models

Every entry in `MODELS`, plus `snapshot`. Origin at the base centre, front toward +Z. `create` also accepts a hand item or a creature id.

- `open` swings lids (piano, pizza box, flat luggage) and pulls the slot machine lever. `state: 'open'` or `'closed'` overrides the default; the piano lid rests open.
- An explicit `size` scales the model to that height (`data.stretch` scales each axis). `data.size` is a plain scale factor.
- `luggage` given a flat size, or `state: 'flat'`, lies open for packing.
- `balloon` takes `data.color`. Wheels on carts and the stroller turn as they move. The load on `covered_cart` breathes under a cloth-simulated sheet.
- `blackjack_table` has its dealer at -Z and players at +Z. `craps_table` runs along Z. The piano keyboard faces +Z.
- Seats for the baby, as mount offsets: `car_seat` `[0, 0.12, 0.02]`, `stroller` `[0, 0.45, 0]`, `high_chair` `[0, 0.55, 0]`. The car seat's harness shows while he is in it.

## Effects

`burst(name, { pos, dir, scale, color })` plays any name in `EFFECTS`. `dir` aims sparks, confetti, exhaust and the like. Things thrown from floor level start a little above it. `spill` leaves a mark.

`loop(name, o)` starts any name in `EMITTERS` and returns `{ set(o), stop() }`. Options: `pos scale color dir`, `follow` (an actor, thing or id) with `off`, and per emitter `radius` (motes, fountain, sprinkler, confetti, haze), `count` (tumbleweed, spotlights), `arc heading` (sprinkler), `style: 'spout'|'ring'` and `water` (fountain). A fountain fits itself to the round solid it stands in. Fixed `heat_haze` and `tumbleweed` loops in a place follow the camera. Tumbleweeds cross in the background, well clear of the camera, people and vehicles.

Particles take their light from `R.lightAt`, scale with the tier's `particles` budget and respect `settings.flash` and `settings.motion`.

## Physics

```js
const b = props.debris(obj, { vel: [2, 3, 0], spin: [0, 4, 0] });
b.push([0, 2, 0], hitPoint);   // adds velocity, optionally at a world point
b.remove();
props.shatter(obj, { vel: [1, 0, 0], at: hitPoint });
```

`debris(obj, o)` turns any Object3D (or a handle from `create`) into a rigid body that collides with the floor and the place's solids. Options: `vel spin mass bounce friction drag gravity`, `shape` (`box cyl ball`), `size center` to override the measured box, `stuff` (`glass metal wood plastic stone soft paper`), `life` seconds, `sleep` to start at rest, `knock` so walking people and moving cars shove it, `breakAt` (impact speed in m/s that shatters it), `onHit(speed, handle)`, `onKnock`, `restore` (put it back on removal), `keep` (survive `clear`). The handle has `obj pos vel asleep push spin wake remove`.

`shatter(obj, o)` hides the object and breaks it up. Glass, chips, cards and paper burst into small bits; furniture splits into pieces of its own mesh. Options: `vel at force stuff color pieces life keep`. Returns handles of the larger pieces.

`decal(kind, pos, normal, o)` forwards to `R.decal`.

## Rebuilding

Scripts live in `tests/the-hangover/props/`. They need Blender 5, numpy, scipy, scikit-image and Pillow (`HG_BPY` points at extra Python packages, `HG_SRC` at downloaded sources) and `npm i --prefix /tmp/gt @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`.

```
python3 build_detail.py; python3 build_caratlas.py; python3 build_atlas.py
blender -b --python build_items.py
blender -b --python build_models.py
blender -b --python build_cars.py -- [names]
blender -b --python tiger.py
blender -b --python chicken.py
blender -b --python baby.py
node --test *.test.mjs
node smoke.mjs --q low
```
