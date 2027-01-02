# attire

Clothing for kit characters: tailored garments that fit any cast body, the `cloth` material, and secondary motion for skirts, robes and cords.
Paths below are relative to `tests/book-kit/`. Hair and beards use the same recipe and are documented by the hair module.

## Quick start

```sh
node tools/install.mjs <slug> --modules cast,attire
node tools/attire/fetch.mjs --list                                   # what exists
node tools/attire/fetch.mjs casual_jacket monk --game <slug>         # into games/<slug>/assets/kit/attire
```

```js
import { install as installCast } from './kit/cast/index.js';
import { install as installAttire } from './kit/attire/index.js';

const attire = await installAttire(engine);          // reads assets/kit/attire/index.bin
const cast = await installCast(engine);
await Promise.all([cast.load(['mara']), attire.load(['casual_jacket'])]);

const fig = cast.create('mara', { attire: 'casual_jacket' });
engine.scene.add(fig.root);
await fig.ready;                                     // fig.attire is the Look

fig.attire.setColor('jacket_field', '#6a4a3a');
fig.set('wet', 0.6);                                 // cast forwards states to the clothes
```

Or put the recipe in the cast file, under `"attire"` on a figure, a costume or `defaults`. The cast builder then stores a few kilobytes of fit data per figure and cast dresses it on creation. Afterwards `node tools/attire/fetch.mjs --cast ../../games/<slug>/assets/kit/cast --game <slug>` copies exactly what that cast wears.

## What exists

| id | what | cuts |
| --- | --- | --- |
| `casual_jacket` | outfit: `jacket_field`, `tshirt`, `jeans`, `belt_leather`, `boots_work` | m, f, teen |
| `monk` | outfit: `robe_monk`, `hood_up`, `cord_belt`, `sandals` | m, f |
| `jacket_field`, `tshirt`, `jeans`, `boots_work` | single garments | m |
| `robe_monk`, `hood_up`, `hood_down`, `cord_belt`, `sandals` | single garments | m |

Prefer whole outfits: one draw call, layers cut together, hidden faces removed. Every garment is refitted to the wearer's body, so a missing cut still fits. `belt_leather` comes only with its outfit. Other ids in `catalog.js` are planned; an id that is not installed is skipped and listed in `look.missing`, and a figure left with nothing covering the body keeps cast's stand-in clothes.

## Recipe

```json
{
  "outfit": "casual_jacket",
  "remove": ["belt_leather"],
  "items": [
    { "id": "jacket_field", "hex": "#5b5a40", "fabric": "canvas", "wear": 0.5,
      "decals": [{ "shape": "shield", "at": "armL", "color": "#c8a050" }] },
    { "id": "tshirt", "hex": "#7a2a24", "pattern": { "id": "stripes", "scale": 1.5 } },
    { "id": "jeans", "colors": { "main": "#2c3a52", "thread": "#b08a50" } }
  ],
  "dirt": 0.2, "seed": 7
}
```

A string is an outfit id and an array is `items`. Colours are `'#rrggbb'`, `0xrrggbb` or linear `[r, g, b]`.

| field | meaning |
| --- | --- |
| `outfit` | preset set of items |
| `items` | ids or item objects. An id already in the outfit overrides that item |
| `remove` | ids left out of the outfit |
| `colors` | `{ slot: colour }` for every garment in the look that has the slot |
| `pattern` | print on every covering garment |
| `decals` | decals on the outermost garment |
| `wear dirt fray wet snow damage` | 0..1 for the whole look |
| `seed`, `vary` | small deterministic variation of colour (`vary` defaults to 0.04) |
| `hair`, `beard` | grooms, see the hair module |

Item: `{ id, hex | color, trim, accent, colors: { slot: colour }, fabric, fabrics: { slot: fabric }, pattern, decals, wear, dirt, fray, wet, snow, damage, opts }`.
Slots in use are `main`, `lining`, `trim`, `thread`, `metal`, `sole`; `attire.info(id).slots` lists an item's. Linings follow `main` unless given their own colour. A hood takes the colour and fabric of the robe under it.

`opts` applied at runtime: `hood: 'up' | 'down' | 'none'`, `outgrown: 0..1` (sleeves and trouser hems drawn up by at most a quarter of the forearm or shin), `pattern`, `emblem`, `decals`.

### Prints
`pattern: 'plaid'` or `{ id, color, color2, scale, angle, strength }`.
`stripes hoops pinstripe gingham plaid check dots floral paisley bandanna camo chevron argyle houndstooth`. Aliases: `tartan`, `flannel`, `breton`, `polka`, `camouflage`.

### Decals
Up to four per garment mesh. A string is an emblem name, an image path or lettering.
`{ image | text | shape, at, size, offset: [x, y], angle, color, bg, glow, font, weight }`, or `pos` and `normal` in bind space.
- `image`: path from the asset root, a canvas or a texture. `glow: 1` makes it emissive.
- `shape`: `circle ring star shield chevron diamond cross triangle barcode stripes`.
- `at`: `chest chestL chestR back belly armL armR thighL thighR hipL hipR`. `size` is the width in metres on a 1.8 m body.

## Runtime

| call | |
| --- | --- |
| `install(engine, { base, wind, gravity, tuning })` | registers the `cloth` family; also `engine.services.attire` |
| `load(ids)` | prefetches ids or recipes. `load([])` loads the shared weave textures |
| `dress(figure, recipe, { lod })` | replaces the figure's look and resolves to the new Look |
| `list(q)`, `info(id)`, `has(id)` | catalogue by kind, setting, slot or tag; entry with `slots`, `tris`, `bytes`; whether installed |
| `setWind([x,y,z])`, `setGravity(g)`, `setFloor(y \| fn \| null)` | for every figure. Defaults: `engine.env.wind`, 1, the figure's feet |
| `trim(keep)`, `stats()`, `dispose()` | |

Look (`figure.attire`):

| member | |
| --- | --- |
| `set(name, v)`, `get(name)` | `wear dirt fray wet snow damage`, and the effects below. `open` sweeps coat fronts aside |
| `setColor(id \| slot \| '*', [slot,] colour)` | recolour one garment, or every garment of a body slot such as `'top'` |
| `dye(slot, colour)`, `dye({ main, trim })` | recolour a material slot across the whole look |
| `setPattern(id, pattern)` | |
| `show(id \| slot, on)` | hide or show a piece |
| `setWind(v)`, `setGravity(g)`, `setFloor(f)` | per figure; `setGravity(0)` is weightless |
| `setCarrier(on, inertia = 0.15)` | riding something fast: cloth ignores most of the travel and the floor. `setInertia(k)` alone sets the share felt |
| `reset()` | settle cloth at once. `figure.teleport()` and jumps over 2.5 m do this |
| `setLod(n)`, `setLight(sample)` | normally follow the figure |
| `meshes`, `parts`, `refused`, `missing`, `hidesHair`, `covers` | |
| `dispose()` | cast's stand-in clothes come back |

Effects, 0..1: `fade` (1 is gone), `dissolve`, `flash`, `glow` (or `aura`), `hologram`, `shimmer`, `tint`, `mono`, `glitch`, with `flashColor glowColor hologramColor shimmerColor dissolveColor tintColor`. `set('glow', '#ff3010')` sets colour and strength. On cast figures call `figure.set` so skin and clothes match.

Motion runs in the figure's `post` stage at order 10, after IK. Tuning values are in `tuning.js`.

## The `cloth` material

```js
await attire.load([]);
const m = engine.material('cloth', { fabric: 'velvet', color: '#601020', wear: 0.3 });
m.userData.kit.set('wet', 0.5);
```

For your own meshes. Params: `fabric`, `color`, `map`, `normalMap`, `roughness`, `metalness`, `ormMap` (or `roughnessMap`, `metalnessMap`, `aoMap`), `vertexColors`, `pattern`, `wear dirt fray wet snow damage`, `uvm` (metres per uv unit, default 1), `scale` and `detail` of the weave, `side`, `bake`, `cutaway`, `character`. With `map` or `vertexColors` the default colour is white. `mask: true` reads a `mask` vertex attribute (r wear, g dirt, a occlusion).

Fabrics: `cotton jersey shirting twill canvas sateen denim linen wool heavywool flannel suiting tweed felt knit rib silk satin velvet brocade leather leather_worn suede patent fur shearling burlap corduroy nylon ripstop webbing quilt puffer mail plate steel iron gold brass bronze chrome painted painted_matte composite plastic rubber horn wood glass visor chiffon mesh lace glow`.
`fetch.mjs` copies only the weaves the chosen garments use; add `--fabrics velvet,silk` or `--all-weaves` for others.

## Figures under 18
Enforced in code whenever `meta.minor` is set or `age < 18`.
- Only items marked suitable are worn. Others are swapped for a modest equivalent or refused (`look.refused`).
- cast's locked cover stays underneath and takes the colours of the garments over it. Figures not made by cast get a generated cover.
- Covering garments cannot be hidden, sheer fabrics become cotton, skin-toned colours are replaced, `damage` opens no holes and is capped along with `wear`, `dirt` and `fray`. Only `hood`, `outgrown`, `pattern` and decal options pass.
- Clothes fade, dissolve or turn to hologram only together with the whole figure.

## Offline options
In a cast recipe's `attire`:
- `"fit": "unique"` cuts and bakes the garments for that body alone (about 1 MB at `hero`, 0.5 at `support`, 0.2 at `extra`). Any `opts` beyond the runtime ones implies it, for example `jacket_field` `open: false`, `robe_monk` `bottom`, `flare`, `sleeve`, `bell`, `folds`.
- `"quality": "hero" | "support" | "extra" | "crowd"` overrides the tier of a unique look. `ATTIRE_BUDGET_MB` (or `"budget_mb"`) caps all unique looks of one build.
- `"trim_skin": true` deletes covered skin from the figure for good.

## Cost
| | triangles (LOD 0/1/2) | draw calls | download |
| --- | --- | --- | --- |
| `casual_jacket` | 34k / 13.5k / 5k | 1 | 0.95 MB (f and teen cuts 0.55) |
| `monk` | 26.5k / 10.6k / 4k | 1 | 0.65 MB (f cut 0.38) |
| single garment | 3.5k–14k | 1 each | 0.03–0.35 MB |

Shared textures add 0.2 MB plus about 45 KB per weave. A 2048 px outfit holds about 50 MB of texture memory on `high`, 12 on `medium`, 3 on `low` and under 1 on `min`. Cloth motion for the robe costs about 0.4 ms per frame on `high` and 0.3 on `low`, and stops beyond 22 m. Fitted clothes cost nothing per frame.

## Tools
```sh
sh tools/attire/setup.sh scans            # once
sh tools/attire/build.sh                  # regenerates /tmp/kit/lib/attire
node tools/attire/fetch.mjs --publish
node tools/attire/shoot.mjs /tmp/out "a:body=base_m,wear=monk@front,back,close,q3.walk"
node --test test/attire.test.mjs
```
Garments are defined in `py/attire/wardrobe/`. After editing `catalog.js` or `fabrics.js` run `node tools/attire/catalog.mjs --sync`.
