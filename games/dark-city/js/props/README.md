# props: shared library

`const props = await createProps(R)`

Every id in `PROPS` and `HELD` has a model. Props stand on y = 0, centred, facing +Z. Wall items (`frame wallMirror clockWall sconce window windowBlinds`) have their origin at the bottom centre of the back. Hanging lamps reach up to their nominal height.

## Calls

| Call | Result |
| --- | --- |
| `has(id)` | Whether the library knows `id`. |
| `await preload(ids)` | Fetches the bundles holding those ids. No argument fetches everything. |
| `await get(id, o)` | A `THREE.Group`. Instances share geometry and materials. |
| `await held(id, o)` | An item for a hand. See below. |
| `await clutter(theme, [x0, z0, x1, z1], o)` | Small dressing merged into a handful of meshes. |
| `update(dt)` | Advances easing and idle motion. Without it, props follow `R.shared.uTime`. |
| `ids()`, `variants(id)`, `themes()` | Lists. `VARIANTS` is also exported. |
| `tune`, `refresh()` | Live tuning values from `tuning.js`. |
| `stats()` | Models loaded and texture memory in use. |
| `dispose()` | Frees everything. |

Options of `get`:

- `variant`: `'poor'`, `'plain'` (default), `'grand'` or a named variant. A number cycles through the everyday variants; `'any'` picks one by `seed`. Unknown names fall back to the default.
- `color`: recolours the main surface (upholstery, timber, paint) and keeps its shading.
- `seed`: varies the tone slightly.
- `open`, `on`, `t`: initial state.
- `dynamic`: keep out of batching and bakes. `contact: false`, `shadow: false`, `reflect` (live mirror, on by default for `wallMirror`).
- `detail`: `'high'` takes the fullest mesh even on `medium`, for a prop the camera comes close to; `'low'` takes the lighter mesh on `high`.
- `drive`: which channel the stage's single value moves, `'none'`, or `false` to take `set` arguments literally.

## `obj.userData`

- `set({ open, on, t, over })`. `open` 0..1 moves doors, drawers and lids. `on` 0..2 switches light and machinery. `t` is a second channel. `over` eases across that many seconds; `true` picks a natural pace.
- `set({ v })` sends one value to the channel that suits the prop. The stage's `set({ open: v, t: v })` is treated the same way, so `k.item('x', 'radio', ...)` switches the radio on. Pass `drive: v => ({ open: v })` to a thing, or `o: { drive: false }` to a prop, for exact control.
- `state` holds the current values. `parts` maps part names to their nodes.
- `light` suggests `{ pos, color, intensity, range, type?, dir?, angle? }`. `illuminate(extra)` creates it in the renderer and keeps it in step with `on`. In sets, `k.prop(id, x, z, yaw, { glowOn: true })` does this.
- `baked`: present on props of the second generation (see Rendering).
- `id variant size bounds` (`[x0, y0, z0, x1, y1, z1]`) `mount kind`.
- `seats`: `[x, y, z, yaw]` hip positions. `anchors`: named points such as `top`, `lie`, `handle`, `receiver`, `lens`, `user`, `keeper`.
- `sfx`: a suggested sound. `emitters`: suggested effects `[{ name, pos, size }]`.
- `update(dt)`, `dispose()`.

## Behaviour

| Prop | Channels |
| --- | --- |
| `door doorGlass doorDouble doorCell` | `open` swings the leaf toward +Z about a hinge at -X. |
| `nightstand wardrobe dresser vanity desk cabinet filing sideboard counter stove fridge locker elevator phoneBooth` | `open` |
| `window` / `windowBlinds` / `curtains` | `open` raises the sash / raises the blind / draws apart (0.7 at rest). |
| `clockWall clockGrand` | `t` is the time in hours, 11.92 at rest. The stage value adds hours. `clockGrand` also opens. |
| `phone` | `open` takes the receiver off its cradle: it is gone while anyone in the scene holds a `phone`, and otherwise lies beside the set. `t` turns the dial. |
| `fishbowl` | `open` removes the fish, `t` shows the water. |
| `suitcase doctorBag accordion mousetrap trash toilet piano deskChair microphone` | `open` |
| `guidebook`, `books` variant `guide` | `open` turns the cover, `t` turns a page. |
| `projector` | `on` lights the lens (off at rest), `t` slides the carrier. Beam along +Z. |
| `radio` | `on` lights the dial (off at rest). |
| `fan`, `wheelchair` | `on` runs the fan, turns the wheels. |
| `typewriter` | `t` moves the carriage. |
| `bathtub` | `t` fills it. `userData.water` is the `[w, d]` of the surface at `anchors.water`. |
| `slab` | `open` releases the cuffs. Lies along Z, head at -Z, surface at 0.95. |
| `lever` | `open` throws it toward +Z. |
| `gear` | `on` turns it. Variant `still` turns by `t`, one unit a revolution. |
| lamps, `fireplace`, `vials`, `glassware`, `vialShelf`, `workbench`, `podium` | `on` |

Orientation: `bed` and `sheet` have the head at -Z; `bathtub` has taps at -Z; `stairs` climb from +Z to -Z (`userData.ramp`); `desk` drawers face +Z; `bar` and `reception` serve customers at +Z; `booth` is entered from +Z; the singer at a `microphone` and the speaker at a `podium` stand at -Z facing +Z.

## Named variants

`guidebook` is an extra id beyond `PROPS`.

- `chair`: `bentwood` `metal` `cane`
- `armchair`: `wing`
- `tableRound`: `cafe`
- `desk`: `metal`
- `wallMirror`: `round`
- `bulb`: `cage`
- `sconce`: `basket`
- `door`: `hotel`
- `doorGlass`: `doctor`
- `window`: `night`
- `windowBlinds`: `night`
- `pillar`: `iron`
- `phone`: `candlestick`
- `fishbowl`: `empty`
- `suitcase`: `brown`
- `doctorBag`: `brown`
- `microphone`: `ribbon`
- `radio`: `cathedral`
- `clockWall`: `station`
- `books`: `open` `guide` `ledger` `row`
- `papers`: `news` `letters` `evidence` `map` `drawing` `postcard` `music`
- `files`: `box` `tray`
- `frame`: `gent` `sea` `flowers` `city` `map`
- `photo`: `man` `family`
- `bottle`: `wine` `green` `chem` `milk` `beer`
- `cup`: `mug` `glass` `wine`
- `plate`: `meal` `stack`
- `vase`: `empty`
- `crate`: `slatted`
- `barrel`: `drum`
- `boxes`: `open`
- `trash`: `open`
- `bucket`: `water` `mop`
- `sheet`: `dust`
- `shoes`: `heels` `slippers`
- `clothes`: `folded`
- `vials`: `case`
- `gear`: `still`
- `pipe`: `valve` `bundle`

## Held items

The origin is the grip. `userData.grip` says how the item is held and `userData.axis` which way its length runs.

| `grip` | Frame | Items |
| --- | --- | --- |
| `point` | Working end along +Z, +Y up. | `knife revolver shotgun cane syringe crowbar pipe flashlight magnifier oar broom umbrella cigarette phone` |
| `flat` | In the XZ plane, face toward +Y, top toward +Z, held near the lower edge. | `key postcard card photo papers map book notebook clipboard wallet` |
| `hang` | Handle along Z, body hanging toward -Y. | `suitcase doctorBag briefcase` |
| `up` | Upright, front toward +Z. | `cup bottle teddy accordion` |

`held(id, { frame: 'axis' })` turns every item so that its length runs along +Z. `frame: 'rest'` lays it on y = 0, centred, for items left lying about.
`anchors` may give `tip`, `muzzle`, `fore`. The default `book` is the child's guidebook. `open` works the syringe plunger, revolver hammer, shotgun barrels, umbrella, books, wallet and bags. `t` turns the revolver cylinder. `flashlight` has a spot `light`.

- `knife`: `spike`
- `cane`: `crook`
- `syringe`: `bare` `red`
- `umbrella`: `furled`
- `card`: `licence`
- `photo`: `wedding` `couple` `man` `family`
- `papers`: `letter` `form` `print` `news` `drawing` `folder` `music`
- `book`: `tome` `ledger` `novel`
- `suitcase`: `brown`
- `cup`: `mug` `glass`
- `bottle`: `wine`

## Clutter

Themes: `hotel home office police bar alley lab bath derelict underworld`.

Options: `seed`, `density` (1 is about one item per square metre, at most 60), `count`, `y`, `ground(x, z)`, `edges` (0..1 share drawn toward the border), `items` (a list of ids or `[id, weight, radius, 'edge']`), `variant`, `avoid`.
`avoid` takes one entry or a list: `[x0, z0, x1, z1]`, `[x, z, r]`, `{ pos, r }`, `{ pos, w, d }`, `(x, z, r) => bool`, or colliders from `k.world.solids` (add `floor: y` to ignore those above or below).

`userData.items` lists what was placed. Each piece can also be had alone with `get('c:newspaper')` or `get('newspaper')`:

`newspaper` `scraps` `sheets` `paperball` `folders` `filebox` `cards` `bookpile` `butts` `bottleDown` `bottleUp` `glass` `shards` `cupDown` `shoes` `slippers` `towel` `towelstack` `clothes` `case` `briefcase` `tray` `hatbox` `basket` `toys` `rugscrap` `mat` `firewood` `wastebin` `soap` `puddle` `bucket` `keg` `bottlecrate` `trashbag` `tin` `planks` `smallcrate` `cardboard` `pallet` `rubble` `plaster` `bricks` `chairDown` `mattress` `vialspill` `flask` `jars` `cable` `coil` `cogs` `scrapmetal` `conduit` `canister` `bolts`

## Rendering

All opaque surfaces share one shader, hosted through `R.extend`, so static props batch into very few draws.

**Baked props.** The props seen most and closest have been rebuilt from high-detail or scanned models, each with maps of its own: colour, roughness, metalness, normals and occlusion, with wear, tarnish and grime painted in where that object would gather them. Their files are in `assets/props/b/`, one per model, and load only when a set asks for them. At runtime the maps are packed into shared texture pages, so these props still batch with all the others. Pages fill as a set loads and are reused by later sets. `?props=old` in the address, or `TUNE.baked = false`, shows the earlier models.

**Earlier props.** Everything not yet rebuilt keeps its first-generation model. Each vertex picks a surface from a table: a tileable PBR layer or a tile of the shared atlas, with its own wear, grime, sheen, scattering and relief. Occlusion is baked per vertex.

| Tier | Baked props | Earlier props |
| --- | --- | --- |
| `min` | light mesh, flat colours | light mesh, flat colours |
| `low` | light mesh, quarter-size maps | light mesh, 256 px layers, 1024 atlas |
| `medium` | middle mesh, half-size maps | full mesh, 256 px layers, 1024 atlas, parallax within 6 m |
| `high`, `ultra` | full mesh and maps, fine grain up close, clear coat | full mesh, 512 px layers, 2048 atlas, parallax with self-shadowing, clear coat |

Idle motion follows `R.settings.motion` and flicker follows `R.settings.flash`.

## Rebuilding

Baked props are built by the scripts in `tests/dark-city/props/v2/`. They need a C++ compiler, Python and, for cloth, Blender. Sources are cached in `/tmp/dcprops` (`PROPS_SRC`).

```
sh setup.sh && export PATH=/tmp/dcprops/bin:$PATH
py forge.py [names...]     # models in m_*.py, written against forge.py, craft.py, sdf.py, sim.py and scans.py
py bake.py [names...]      # game mesh, levels of detail and baked maps (baker.cpp, compose.py, mats.py, fx.py)
py ship.py                 # assets/props/b/, js/props/baked.js and CREDITS.md; ship_list.py holds aliases
```

`tests/dark-city/props/survey.txt` ranks props by how much of the picture they fill (`survey.mjs`). `review.mjs` draws single props and `inset.mjs` photographs them in their sets.

The earlier props are built by the scripts in `tests/dark-city/props/`. They need Python with numpy, scipy and Pillow, and Blender.

```
python3 fetch.py && python3 tex.py && python3 art.py     # textures; sources are cached in /tmp/dcprops
blender -b --python build.py -- [names...]               # models, occlusion, packing, meta.js
```

Models are written against `kit.py` in `furniture.py rooms.py fittings.py small.py hero.py under.py held.py clutter.py`. `surfaces.py` defines the finishes.

Checks: `node --test tests/dark-city/props/props.test.mjs`. Look at models with `tests/dark-city/props/dev.html?ids=chair.*,h:knife` or `?room=1&gfx=1` or `?clutter=bar`; `node tests/dark-city/props/shots.mjs /tmp/out --all` renders contact sheets.
