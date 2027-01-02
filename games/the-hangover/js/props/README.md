# Props

`createProps(R)` supplies vehicles, creatures, hand items, shared models, effects and loose physics. `load(ids)` preloads; `create`, `item` and `creature` return at once and fill in when their files arrive. `create` accepts a `Thing` or a plain object with the same fields.

## Vehicles

Every entry in `VEHICLES`. The view drives them from the thing's fields:

- `speed` (m/s) spins the wheels, `steer` (-1..1, positive toward +X) turns them.
- `open` lifts the boot or tailgate. `doors` opens doors: a number for all, a list per seat `[fl, fr, rl, rr]`, or a map such as `{ fl: 1 }`. On the van a plain number slides the kerb-side cargo door.
- `lights`, `brake`, `siren`. Reversing shows the reverse lamps.
- `state`: `classic` has `clean topdown wrecked trashed ruined`; `cruiser` and `suv` have `clean dented`. Crash damage is on the passenger side (-X).

`data` options: `color` (paint), `seed` (picks a paint), `traffic` (cheap version), `top` (0 or 1 overrides the soft top), `hood` (0..1), `hazard` (flashing indicators), `doors`.

## Creatures

`creature(actor)` returns a figure like a person's. Clip lengths are in `clips.js`. Gaits follow `actor.speed`, or movement when something drags the actor. `actor.gaze` turns the head. `actor.seat` lifts the creature onto a mattress or couch.

- `roar` and `swipe` play over `idle`, `sit`, `lie` and `stalk`. `stalk` with no speed is a coiled crouch.
- A tiger mounted in a car is fitted onto the back seat automatically, curled up across it or sitting up when mounted facing forward.
- Sockets: `head`, `mouth` (also `R` and `L`), `back`, `chest`.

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

## Rebuilding

Scripts live in `tests/the-hangover/props/`. They need Blender 5, numpy, scipy, scikit-image and Pillow (`HG_BPY` points at extra Python packages) and `npm i --prefix /tmp/gt @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`.

```
python3 build_detail.py; python3 build_caratlas.py; python3 build_atlas.py
blender -b --python build_items.py
blender -b --python build_cars.py -- [names]
blender -b --python tiger.py
node smoke.mjs --q low
```
