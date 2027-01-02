# fleet

Ships, Mega Maid, vehicles, planets and the larger props. `index.js` holds the pure data (`size`, `ground`, `ride`, `st`, `marks`); `view.js` holds the factories and `preload(id)`.

Model space: +x is the model's left, +y up, +z forward. Read a mark in the world with `prop.mark(name)`.

## Behaviour shared by all models

- `prop.set(k, v)` jumps a channel and the view eases it there. `prop.tween({ k: v }, secs)` is followed exactly. Timings are in `feel.js` (`F`), with switches in `ON`.
- Centred craft with a `ride` height (`eagle5`, `mercedes`, `pod`, `fighter`) that are spawned exactly on the floor stand on their wheels. Pass `sink: true` to stop that, or place them `def.ride` above the floor.
- `lod: 0 | 1` on a prop pins its level of detail. Otherwise distant models and the low tiers use the light mesh.
- In open space, capital ships widen `R.shadowR` so they shade themselves.

## Models

| Model | Channels | Notes and extra marks |
| --- | --- | --- |
| `spaceball1` | `thrust hyper lights jam bay` | `jam` covers the radar in jam; `bay` opens the ventral jaw. Marks `radar bay beam bridge gunL gunR engine engineL engineR sticker`. `morph` is accepted but ignored: transform with `megamaid`. |
| `megamaid` | `morph vacuum sw bag glow damage explode lights look nod` | `morph` 0 is Spaceball One at the same origin, 1 is the maid. `vacuum` runs the cleaner, `sw` 1 reverses it to blow, `bag` swells the bag, `glow` lights the switch, `look` (-1..1) and `nod` turn the head, `explode` 0..1 breaks her apart. `noAir: 1` hides the air column. Marks `face crown earL earR earInL earInR switch nozzle bag chest back feet handL`. |
| `maidHead` | `rope noArm` | Marks `nose mouth ear top ropeEnd arm`. |
| `eagle5` | `thrust hyper lights door hatch ladder married damage gear` | Gear drops by itself near the ground; `ladder` also opens the hatch. Marks `door hatch ladder ladderEnd cab roof gun gunL gunR jetL jetR hyperL hyperR smoke`. |
| `mercedes` | `thrust lights door doorR roof doorOff` | Gullwing doors; `doorOff` removes the left one. Marks `roof door doorR driver passenger jetL jetR`. |
| `cruiser` | `thrust lights` | Seat marks are the cushion top: `a.ride(c, x, y - 0.45, z)`. Marks `door jetL jetR`. |
| `pod` | `thrust door lights` | Side hatch on +x with a cabin behind it. Marks `door engine`. |
| `fighter` | `thrust lights` | Marks `gun gunL gunR jetL jetR cab`. |
| `druidia` | `shield open air` | `hatch` is the square door in the shield, facing `def.hatchDir`; `surface` lies beneath. `def.shieldR` is 1.12 radii. |
| `spaceballWorld`, `vega` | `lights` | Planets keep their visible face lit; pass `trueSun: true` for the scene's real sun. |
| `comb` | | Pushers stand 0.4 m behind `gripL` and `gripR`, just outside the ends. |
| `luggage` | `kind` | 1 case, 2 hatbox, 3 garment bag, 0 picks from the prop id. |
| `trunk` | `open` | Marks `handleL handleR inside top`. |
| `cart` | | Towed toward +z; wheels roll with motion. Mark `handle`. |
| `statue` | `door eyes` | `eyes` lights flames and a light of its own. Marks `eyeL eyeR earL earR head door inside foot`. |
| `horse` | `gallop` | Skinned. Walks or gallops by itself when moved, and keeps step with a rider. `a.ride(h, x, y - 0.45, z)`. Marks `saddle head mouth tail`. |
| `merch` | `kind` | Fourteen trinkets, chosen from the collectible's name or the prop's `name`. Floats 0.75 m up on the ground and is centred in space. |

## Shared rendering

`sets` builds on these files.

- `surf.js`: `loadPack()`, `surface(pack, o)`, `geometry()`. One draw call carries every surface of a model, with parallax relief, edge wear, grime and eight emission channels. `o.extra` splices in GLSL.
- `rig.js`: `loadModel(path)`, `rig(path, o)` returns `{ root, parts, chan, u, glow(), group(), lod(), dispose() }`.
- `glow.js`: `glows(list)` for flares and plumes, `beam()` for light cones.
- `decal.js`: `Atlas`, `Quads`, `decalMaterial`, `text`, `font` and drawing helpers.

## Rebuilding

```
python3 tests/spaceballs/fleet/surfaces.py        # numpy, scipy, pillow
python3 tests/spaceballs/fleet/planets.py
python3 tests/spaceballs/fleet/fonts.py           # fonttools, brotli
blender -b --python tests/spaceballs/fleet/models.py -- [name ...]
node tests/spaceballs/fleet/points.mjs            # after changing any mark
node --test tests/spaceballs/fleet/fleet.test.mjs
node tests/spaceballs/fleet/smoke.mjs [--q low]   # every model and set in a browser
node tests/spaceballs/fleet/shoot.mjs jobs.json   # review captures
```
