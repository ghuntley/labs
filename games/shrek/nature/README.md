# nature: terrain, plants, water, dressing and props

`nature.dress(ctx, built)` runs for every set and builds `def.terrain`, `def.water` and `def.nature`. The handle's `placed` lists `[kind, [{ x, y, z, s, ... }]]` for everything scattered.

## Quickest route: a biome

```js
{ id: 'swamp-home', light: 'swamp_day', bounds: [-50, -10, -50, 50, 40, 50],
  terrain: { size: [160, 160], hills: { amp: 1.5, scale: 30 }, shapes: [{ hill: [20, 10, 15, -2.5] }, { path: [[0, -60], [0, 60]], width: 3 }] },
  water: [{ kind: 'swamp', y: -0.6 }],
  nature: { biome: 'swamp', avoid: [[0, 10, 8]] } }      // or just nature: 'swamp'
```

A biome supplies ground, trees, undergrowth, grass, backdrop hills, ambient effects and light shafts. Try `?set=look-swamp` (`look-forest`, `look-woods`, `look-meadow`, `look-sunflowers`, `look-farmland`, `look-volcanic`, `look-crater`, `look-waste`).

| biome | look | suggested light |
| --- | --- | --- |
| `swamp` | stilt-rooted trees, willows, hanging moss, reeds and lilies around water | `swamp_day` |
| `forest` | giant redwoods, ferns, mossy boulders | `forest_day` |
| `woods` | pale twisting sycamores, red bushes, bluebells | `forest_day`, `sunrise` |
| `meadow` | open grass, wildflowers, scattered oaks | `meadow_day`, `sunset` |
| `sunflowers` | a dense sunflower field on red soil | `meadow_day` |
| `farmland` | plots of wheat, corn, cabbage, sunflowers, pumpkins | `meadow_day` |
| `volcanic` | jagged, layered black crags, ash, glowing cracks | `volcano`, `lava` |
| `waste` | pale ash, twisted dead trees, a volcano on the horizon | `overcast` |

Biome trees and big rocks are visual only. Place trees that matter for collision yourself with `points` and add `cyl` colliders.

## `def.nature`

Everything is optional. `nature: false` turns all of it off.

```js
nature: {
  biome: 'forest', seed: 3,
  density: 1, trees: 1 | false, cover: 1 | false,   // multipliers for biome planting
  skip: ['pine'],                                   // biome kinds to leave out
  belt: 1 | 0,                                      // thicker wood beyond the walked ground (forest, woods)
  center: [x, z], clear: 8,                         // tree-free radius around the middle of play (default: middle of the marks)
  clearings: [[x, z, r] | region],                  // no biome trees, bushes or crops; grass is mown ({ mow: 0..1 })
  avoid: [[x, z, r] | [x0, z0, x1, z1] | region],   // nothing scattered here; { ..., bare: true } removes grass too
  plants: [scatter, ...],                           // your own planting, placed first
  crops: [{ kind: 'wheat', area, density }] | false, field: [x0, z0, x1, z1],
  ground: 'forest' | { palette, base, alt, path, shore, rock, patches: 0..1, slope, bank, wet, scale, grey: 0..1, strata: 0..1 },
  terrainShadows: true | false,                     // by default only steep ground casts shadows
  paint: [{ mat: 'cobble' | layer: 'path', ...region, edge, k, tint }],
  grass: false | 0.5 | { density, height, color, tip, dry, dryness, everywhere, ...region | zones: [region] },
  backdrop: false | 'hills' | 'mountains' | 'forest' | 'swamp' | 'volcanic' | 'dunes' | { kind, height, color, trees, open: yaw, flat: [[x, z, r]], crag: 0..1, peak: yaw },
  far: ['oak'],                                     // kinds on the distant treeline, or false
  tint: '#ffffff',                                  // multiplies all foliage
  theme: 'village', clutter: 1 | false,             // procedural dressing
  zones: [{ ...region, theme, items: ['pot', ['barrel', 2]], density, y }],
  items: [{ id: 'sacks', at: [x, z], yaw, scale }], // hand-placed dressing, merged into a few draw calls
  dress: { items, per, wall, max, decals, walls },  // override the theme table
  stains: false,                                    // no automatic decals
  decals: [{ kind, pos, n, size, rot, color, opacity, variant }],
  fx: false | ['fireflies', { fx: 'mist', pos, size }] | { day: [...], night: [...] },
  shafts: 5 | [[x, z], ...],
}
```

The `belt` fills in trees and tall bushes 16–50 m from marks, paths and clearings, so that views through a wood end in foliage. It is off by default when the backdrop has `open` or is `false`; set `belt: 0` if players roam far from the marks. `peak` places a lone volcano on a craggy backdrop.

Regions: `{ area: [x0, z0, x1, z1] }`, `{ disc: [x, z, r] }`, `{ ring: [x, z, r0, r1] }`, `{ ellipse: [x, z, rx, rz] }`, `{ path: [[x, z]...], width }`, `{ poly: [[x, z]...] }`.

### Ground
Palettes: `meadow swamp forest woods farmland sunflowers volcanic ash rocky`. Each layer (`base alt path shore rock`) is a library id or `{ mat, tint }`. Up to three extra materials can be painted. A terrain path with `mat: 'cobble'` or `surface: 'mud'` picks the path layer; `paint: false` on a path shape hides it; a sunken path that carries a stream is hidden automatically. `grey` drains colour from the textures and `strata` layers steep faces.

### Scatter
```js
{ kind: 'oak', ...region | points: [[x, z] | [x, y, z, yaw, scale]],
  count | density,          // density multiplies the kind's natural density
  scale: 1.2 | [0.8, 1.4], variant, yaw, jitter, tilt, sink, up, seed,
  clump: 0.6, clumpSize: 12, spacing, slope: 0.35, avoid, where: (x, z) => bool,
  habitat: 'land' | 'wet' | 'bank' | 'shore' | 'water', on: 'grass',
  anywhere: true, onPath, pathGap, markGap, exact: true,   // exact ignores the quality tier
  tint, barkTint, rockTint, moss, mat: 'basalt',           // mat replaces rock
  every: 8, sides: 'both' | 'left' | 'right' | 'mid', offset, align: true,   // with path: an avenue or border
  rows: 1.2, soil: false,   // crops
  lod, shadow, range }
```
Scattering keeps off paths, water, steep slopes, colliders, marks and `avoid` zones. `points` are placed exactly.

Kinds: every id in `PLANTS` and `SCATTER`, plus `elm` (round storybook crown), `sycamore` (pale twisting giant), `redwood` (44 m trunk), `bush_red`, `bush_flower`, `dandelions`, `cabbage`, `pumpkin`, `stook` (bound sheaf), `spire`, `slab`, and `grove`, `grove_fir`, `grove_marsh` (whole stands for distant treelines).
`ivy` lies in the XY plane facing +Z. `vines` and `moss_hanging` hang down from their point. `hedge` is 2 m along X. Sunflower heads face +Z. A `grass` region drives the blade grass; add `tufts: true` for card tufts.

## `def.water`
```js
{ kind: 'swamp' | 'pond' | 'stream' | 'river' | 'puddle' | 'mud', y, ...region,   // no region covers the whole terrain
  color | shallow, deep, clarity, waves, speed, flow: [x, z], foam, scum, scumColor, reflect, mirror, refract, caustics, depth, hard }
{ kind: 'stream', path: [[x, y, z]...], width: 5, stones } // flows along the path; carve a bed with a terrain path
{ kind: 'waterfall', from: [x, y, z], to: [x, y, z], width }
{ kind: 'lava', y, area | disc }                          // handed to fx.lava
```
On terrain, depth and shoreline come from the ground. In a carved bed a stream spreads until it meets its banks; give `depth` to keep a fixed ribbon. Streams get stones in the water (`stones: false` or a multiplier). Clear water refracts what lies beneath on `medium` and up (`refract: false` opts out).

## Themes and decals
Themes: `swamp forest meadow village cottage duloc dungeon castle cathedral camp windmill lair`. Indoors, dressing gathers against wall colliders and keeps clear of marks and props.
Dressing ids: `pot jug amphora bowl books scrolls papers basket veg_crate bread broom firewood planks broken_planks rubble blocks column_fallen shards straw_pile sacks barrels crates shackles bone skull big_bones coins goblet helmet shield sword spear candles candelabra urn flowerpot topiary bollard lamp_post bedroll cookpot stump_axe wheel gear millstone rope_coil tools bottles dishes rug cushion trough lily_debris pinecones driftwood`. Any of them also works as a prop model named `c_<id>`.

Decals: every `DECALS` id plus `ogre_prints cobweb spill straw shadow`.

## Props
`g.addProp(id, { model: 'barrel', at, size, data })` or `V.model('barrel', { size, data })`. Front faces +Z.
- No `size`, or `[1, 1, 1]`, keeps the natural size. A cube scales uniformly; other sizes fit with limited stretch. `data.fit = 'exact'` stretches fully, `data.fit = false` ignores size, `data.scale` multiplies.
- `data.color` tints cloth. `data.text` writes on a `sign`. `data.glow` adds a pickup halo.
- `chest` and `cage` open with `state` 0..1.
- `campfire`, `torch_post`, `lantern`, `candle`, `chandelier` burn by themselves. `data.lit = false` starts unlit, `data.light = false` drops the light, `p.set({ state: 'off' | 'on' })` switches. `obj.userData.flame` is the anchor.
- `fence` repeats to fill a long `size[0]`. `banner` uses simulated cloth where available.
- `keepsake` is a floating golden onion; `ball` is a stitched leather ball centred on its origin.

## Direct calls
`nature.terrain(def, { ground })`, `nature.plant(kind, { scale, variant, yaw, tint })`, `nature.scatter(spec, world)`, `nature.water(spec)`, `nature.ripple(pos, k)`, `nature.waterAt(x, z)`, `nature.decal(kind, pos, normal, { size, w, h, rot, color, opacity, variant, life })`, `await nature.prop(id, p)`. Add the returned objects to your root; call `obj.userData.dispose?.()` to free early.

## Rebuilding
```
python3 tests/shrek/nature/atlas.py && python3 tests/shrek/nature/water.py && python3 tests/shrek/nature/decals.py
blender -b --python tests/shrek/nature/build.py
blender -b --python tests/shrek/nature/build_props.py
node --test tests/shrek/nature/nature.test.mjs
node tests/shrek/gfx/look.mjs tests/shrek/nature/shots.mjs
```
