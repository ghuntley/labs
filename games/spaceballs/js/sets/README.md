# sets

The places shared across acts. Layout, marks, props, shots and variants live in `data/<set>.js`; each view is `<set>.js` and loads on demand. Rendering builds on `js/fleet/`.

## Common controls

- Most sets have an `fx` prop: `g.prop('fx').set('alarm', 1)`. `lights` dims the room and `alarm` turns it red wherever those channels exist.
- Channels jump with `set` and ease in the view, or follow `tween` exactly.
- `bridge`, `rv`, `office` and `control` have a `main` monitor and a `feed` shot. A live feed wins; otherwise the monitor mirrors matching `g.screen` kinds, then shows its idle picture.
- Sets also react on their own: `alarmLight` and `siren` emitters and the `alarm` look raise the alarm, `warp` and `plaid` emitters fill windows, and a transporter lights when someone on it dissolves.

## Sets

| Set | Variants | Controls |
| --- | --- | --- |
| `space` | `warm druidia vega spaceball asteroids hyper clear` | `fx.warp`, `fx.plaid` wrap a tunnel along +z around the camera; `fx.dust`. |
| `bridge` | `maid alarm red maidAlarm` | `door.open`, `coffee.on`, `radar.on/jam`, `rental.open`, `brake.on`, `speedo.level` 0..4 (1+ streaks, 4 plaid), `cancel.open`, `fx.alarm/warp/plaid/lights`. In `maid`: `pod1..4.open/gone`. Spare seats `crew9..15` and standing marks `rank1..12`, `upper1..6`. The rental TV is screen `tv` and mirrors `tape`. |
| `rv` | `desert night canal day city hyper dusk` | `door.open`, `hatch.open`, `lever.on`, `scope.down`, `tank.open/glow`, `glovebox.open/empty`, `autopilot.on`, `mess.on`, `fx.warp/plaid/alarm/lights/curtains/tv`. |
| `car` | `day` | `roof.open`; show `ladder` to lower it; `fx.warp/alarm/lights/beam`. The handset hides while someone holds a phone. |
| `office` | `surgery` | `drawer.open`, `door.open`, `pod.on`; show `table` for the operating slab, `table.tilt` 1 lays it flat; `fx.lights/alarm/surgery/tv`. |
| `control` | `alarm` | `pod.on`, `door.open`, `fx.lights/alarm/tv`. Extra seats `op1..6`. |
| `chapel` | `again` | `door.open`, `exitDoor.open` (also opens for anyone running at it), `fx.lights/petals`. Extra seats `guest1..32`. |
| `grounds` | `again palace golden` | `sign.take` 1 first wedding, 2 second; `ramp.tilt` lifts the cradle 1 m and tips it 0.35 rad; `fx.fountains/petals`. |
| `desert` | `night harsh dusk golden` | Show `fire` for the campfire, `fire.on`; `hatch.found/open`; `fx.wind/wreck`. `DUNES` and `dune(x, z)` are exported from `index.js`. |
| `throne` | `study` | `door.open`, `fx.lights/gale`. A choking actor or a wind emitter also starts the gale. |
| `lair news royal comms` | | Backdrops for feeds. Marks `host side side2 front back`. The news inset appears once `g.screen` has shown `news`. |

## Building a set

`stage.js` loads `assets/sets/<name>.bin`:

```js
export default built('name', { art, sky, gnd, amb, gain, direct, surf, mirror }, (S, B, def) => ({
  reset() {}, update(dt, g) { S.move('door', S.st(g, 'door').open); },
}));
```

`S` offers `P` (parts), `move`, `show`, `group`, `chan`, `dim`, `st`, `monitor`, `live`, `many`, `screens`, `own`. Fill lights authored in Blender are evaluated in the set's own shader, so rooms stay lit on every tier.

- `common.js`: `ambience`, `transporter`, `viewer`, `slide`, `swingDoors`, `roller`, `addFx`, `starChart`, `standby`.
- `art.js`: signs, crests, portraits, instrument screens and `mirror` for `g.screen`.
- `fx.js`: `warpTunnel`, `card`, `flame`, `shimmer`, `threads`, `drift`, `pane`.
- `outside.js`, `terrain.js`: scenery beyond windows and heightfield ground.

## Rebuilding

```
python3 tests/spaceballs/sets/surfaces.py
blender -b --python tests/spaceballs/sets/build.py -- [name ...]
node --test tests/spaceballs/sets/sets.test.mjs
node tests/spaceballs/fleet/smoke.mjs --only sets
```

Build scripts read marks from `data/`, so rebuild a set after moving furniture marks.

## Reusing this pipeline from another module

```python
# tests/spaceballs/stage/vault.py
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../sets'))
from furn import *          # or kit2, capital, regal; `from sk import *` for the bare kit
L = js('/core/content.js', 'D.content.sets.vault')
def build(m):
    m.room(-5, -5, 5, 5, 4, deckm(), wallm())
    m.light((0, 3, 0), '#ffe0c0', 1, 8, real=12)
    with m.part('door', (0, 0, 5), solo=True): m.box(GREY, (0, 1, 5), (1, 2, .1))
export_set(build, 'vault', owner='stage')
```

```js
import { built } from '../sets/stage.js';
export const vault = built('stage/vault', { art, sky: 0x908c90, amb: 0.2, gain: 1.5 }, (S, B, def) => ({ update(dt, g) {} }));
```

For your own surface pack, build it with `pack(build(table), out, cols)` from `tests/spaceballs/fleet/surfaces.py`, pass `layers=load_layers(path)` to `export_set` and `{ pack: loadPack('stage/surf', LAYERS, relief) }` to `built`. Single props: `export(fn, name, owner='stage')` in `mk.py` and `rig('stage/name')` in `js/fleet/rig.js`.

## Handing light to the renderer

`stage()` sets `B.bake` before `R.enter`:

- `lights`: every authored lamp `{ pos, to, color, r, fall, ch, pri, real, flicker, live, dir, cone }`. `color` is linear and already scaled; irradiance at distance d is `color * falloff(l, d)`. `to` makes it a strip. `live` lamps (alarm, transporter, effects) stay hand-driven and should be left out of a bake.
- `meshes()`: `[{ mesh, geo, matrix, surf: { albedo, emit, metal, rough, ch }, shell, moving }]`, one entry per instance, per-vertex linear values.
- `emitters(cell)`: glowing surfaces gathered into sources `{ pos, normal, color, area, power, spread, ch }`.
- `sky`, `ground`, `direct`, `lo`, `hi`, and `level`, the current dimming of the steady lamps.

`js/gfx/light.js` balances these lamps and fades their diffuse share out under a bake (`sbGi`), keeping masked highlights. It finds them by the exact GLSL lines in `fillLights()`, so leave those lines as they are. The set's own trims of ambient and reflections ease out with `sbGi`; `directK: 1` also eases `direct` to 1.

`Set.light()` also takes `dir` and `cone` (full angle in degrees) for a spot, `size` for the source radius, `name` for shot lighting and `live=True`. Channels 4, 5 and 6 are live by default. Mark temporary parts `nobake=1`.

`built()` options for light: `wrap` (how far lamps wrap round forms), `env`, `refl` and `glint` (scale the renderer's ambient, reflections and floor glints until a bake arrives), `litDecals` (labels take the same light as the walls), `lighting` (passed to `B.lighting`).

## Finer forms and scanned props

`tests/spaceballs/sets/deck.py` has starship fittings (`desk2`, `rack`, `bulkhead`, `lightboxes`, `pylon`, `swivel`). `tests/spaceballs/sets/craft.py` adds upholstery (`cush`, `pads`, `throw`), pleated and simulated cloth (`curtain`, `simcloth`, `rag`, `hung`), mouldings and fittings (`run`, `bezel`, `reveal`, `downlight`, `puck`, `ledpanel`).

`tests/spaceballs/sets/exec.py` has executive and clinical fittings (`bay`, `litband`, `litpier`, `drum`, `execchair`, `hornchair`, `lowsofa`, `beampad`, `anaesthesia`, `oplamp`, `mayostand`, `trolley`, `draped`).

`prop(m, 'boombox', (x, y, z), yaw, tris=1200, res=256)` from `tests/spaceballs/fleet/scan.py` places a CC0 Poly Haven model with its own textures. Exporting packs them into `<name>_sa.webp` and `<name>_sn.webp` beside the model, and `rig()` and `stage()` load them. It needs a Python with Pillow (`SB_PY`). `export_set(..., compact=.0006)` stores dense sets more tightly. `prop()` also takes `tone` (recolour to a mean), `leaves=True` (thin foliage card by card) and `warp` (reshape). `scan('acg:Ground080')` in `surfaces.py` reads ambientCG materials. `baked()` in the same file puts your own baked maps on any mesh, and `coin()` in `tests/spaceballs/fleet/relief.py` strikes a bas-relief medallion from a scanned bust.

`dunes(B, height, { a, b, trod })` in `sand.js` builds parallax-mapped sand with footprints; call `mesh.userData.sand.update(g)` each frame.
