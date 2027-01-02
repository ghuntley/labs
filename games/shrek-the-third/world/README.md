# world: shared environment kit

`createWorld(R)` returns the kit that set views receive as `ctx.world` (also `V.world` and `R.world`). Everything in the original placeholder contract still works.

```js
export async function build({ R, root, world, def }) {
  await world.preload(['oak', 'house', 'fountain']);
  const t = world.terrain({ bounds: [-150, -150, 150, 150], height: def.terrain, preset: 'meadow', paths: [{ path: [[0, 50], [5, 0], [0, -50]], width: 3 }] });
  root.add(t);
  root.add(world.grass({ on: t, bounds: [-40, -40, 40, 40], kind: 'meadow' }));
  root.add(world.scatter('oak', [[20, -10], [-25, 5], [30, 20]], { height: def.terrain }));
  const f = world.prop('fountain'); f.position.set(0, 0, 0); root.add(f);
  root.add(world.backdrop({ kind: 'hills', radius: 400 }));
  return {};
}
```

List the kinds a set uses in `def.kit` or a chapter's `props`, or `await world.preload([...])`. Without that, objects fill in a moment later and `R.endSet` waits for them. `obj.userData.ready` is a promise while a model is still loading.

## Props: `world.prop(kind, o)`

Origin at the base centre, front toward +Z. Sizes follow `sizes.js`.

| Option | Meaning |
| --- | --- |
| `variant` | Name or index. `world.prop('oak:b')` works too. `world.variants(kind)` lists them. |
| `seed` | Picks a variant. Game props of interchangeable kinds (trees, houses, stalls, paintings) vary by position. |
| `tint` | Recolours the main cloth, paint or foliage of the model. |
| `autumn` | `true` (or `variant: 'autumn'`) turns deciduous foliage red, orange and gold, a different hue per tree. `env.autumn: 0..1` does it for the whole set. |
| `scale` | Number or `[x, y, z]`. `fit: true` stretches the model to `size`. |
| `open` | 0..1 starting state of doors, lids and gates. |
| `lit` | `false` starts fires and lamps unlit. |
| `fx`, `light`, `fxColor` | `fx: false` drops attached effects. `light: false` or a multiplier controls their light. `fxColor` recolours flames and steam. |
| `cloth`, `emblem` | `cloth: false` keeps the static banner. `emblem` as in `fx.cloth`. |
| `moss`, `grime`, `wet`, `glow`, `shadow`, `lod`, `static` | Surface and rendering overrides. `static: true` merges moving parts. |

On game props (`def.props`, `g.addProp`) these options can sit on the prop, in `data` or in `look`.

**State.** `prop.set({ state: 1 })` or `prop.to({ state: 1 }, 1)` opens doors, gates, chests, wardrobes, the outhouse and raises the cannon barrel. For fires, candles, lamps and fountains `state: 1` flips the starting state: it puts out a lit fire, or lights one that began with `lit: false`. Changing `data.lit` or `data.open` and calling `prop.sync()` works too. Strings `'open' 'closed' 'on' 'off'` and `{ open, on, snap }` also work through `obj.userData.set`. Wheels turn as carts, carriages, wagons and prams move. `userData.parts` exposes moving nodes and `userData.marks` the attachment points.

Fires, candles, fountains, chimneys, cauldrons and flags carry their own effects. A prop skips its fire or light when the set already has one at the same spot. Lampposts light up at dusk.

`world.prop(kind, { pickup: true })` gives `coin`, `secret` (golden onion), `heart` or any held item centred on the origin. A held id used as an ordinary prop stands upright on its origin.

## Many props

`world.scatter(kind, list, o)` instances one kind with distance LODs. Entries are `[x, y, z, yaw, scale]`, `[x, z]`, the `[x, z, yaw, scale]` output of `core/kit.js` `scatter()`, or `{ pos, yaw, scale, variant, tint }`. Options: those of `prop`, plus `height` or `y` for 2D entries, `sink`, `variants` (count or list), `tints`, `tilt`, `near` and `far` distances, `thin`, `cull: false`. Larger fields skip copies outside the view and the shadow area.

`world.batch([{ kind, pos, yaw, scale, variant, tint }])` merges mixed static props into a few draw calls.

## Terrain: `world.terrain(o)`

`{ bounds: [x0, z0, x1, z1], height(x, z), y, res, mat, tint, scale, layers, preset, paths, water, seed }`

Layers blend by their height maps, so grass creeps between stones and sand fills hollows. Steep ground is projected from the side, distant ground hides tiling, and hollows are shaded.

- With only `mat`, natural ground gets gentle variation and rock on steep slopes. `auto: false` turns that off. Built surfaces such as `planks` or `cobble` use the plain library material.
- `preset`: `meadow` `grass` `forest` `autumn` `swamp` `beach` `mountain` `snow` `dirt` `garden` `village`.
- `water: y` adds a shore band and dampens the ground above the waterline. Defaults to `def.water`.
- `paths: [{ path: [[x, z], …], width, mat }]` paints tracks on top.
- `height` may return `null` for a hole.

`layers` is a stack painted bottom to top. The first entry is the base (or give `mat`). Each later entry covers what lies beneath wherever its rules hold:

```js
layers: [
  'grass',
  { mat: 'meadow', noise: 0.4, noiseScale: 20 },
  { mat: 'sand', below: 1.5, soft: 1 },
  { mat: 'rock', slope: [32, 90], scale: 2 },
  { mat: 'snow', above: 40 },
  { mat: 'dirt', path: [[0, 0], [10, 20], [30, 25]], width: 3 },
  { mat: 'cobble', circle: [0, 0, 8] },
  { mat: 'mud', mask: (x, z, y, slope) => … },
]
```

| Rule | Meaning |
| --- | --- |
| `mask(x, z, y, slopeDeg)` | Returns 0..1. |
| `slope: [min, max]` | Degrees. A single number is a minimum. |
| `height: [min, max]`, `above`, `below` | Metres. |
| `shore` | Up to this many metres above `water`. |
| `path` / `paths` + `width`, `circle` / `circles: [x, z, r]`, `rect` / `rects`, `poly` | Painted shapes, united. |
| `noise`, `noiseScale` | Share of the ground covered by patches, and their size in metres. |
| `image` | `{ data, width, height }` mask; `channel` picks one. |
| `amount`, `soft`, `invert`, `wobble` | Strength, transition width, inversion, raggedness of edges. |

Rules on one layer multiply. Per layer: `tint`, `scale`, `rough`, `wet`, `moss`, `normal`, `pom`. Up to eight layers.

Other ways to paint: `paint(x, z, y, slope)` returning a material id, a layer index, an array of weights or `{ id: weight }`; `splat: { data, width, height }` with one channel per layer; `color(x, z, y, slope)` multiplies per vertex.

The returned mesh has `userData.heightAt(x, z)`, `normalAt`, `slopeAt`, `matAt(x, z)`, `cover(x, z, id?)` and `dispose()`.

## Ground cover: `world.grass(o)`

`{ bounds | radius + center, height | y | on, kind, density, mask(x, z), keepOut, size, tint, colors, flowers, wind, far, seed }`

Kinds: `grass` `lawn` `meadow` `tall` `dry` `wheat` `flowers` `reeds` `ferns` `weeds` `clover` `swamp` `dune` `forest`. `on` takes a terrain mesh and grows only on its grassy layers. `colors` sets the flower palette and `flowers` their share. Blades sway in gusts and part around the player. Cover streams in around the camera.

## Decals: `world.decal(kind, o)`

`{ pos, normal | yaw, size, rot, opacity, tint, variant, glow, height }`. `size` is the full width in metres or `[w, h]`. Floor decals drape over kit terrain or a given `height`. `world.decals([{ kind, … }])` draws many in one call.

Kinds: `crack` `stain` `spill` `moss` `puddle` `leaves` `autumn` `scorch` `mud` `splat` `dirt` `sand` `dust` `ash` `grime` `drip` `chipped` `cobweb` `footprints` `pawprints` `ruts` `straw` `petals` `blossom` `confetti` `ivy` `rune` `hopscotch` `tally` `mark` `graffiti` `poster` `wanted` `notice` `papers` `embers` `medallion` `grate` `scuff` `soot` `wet`. Most have several variants. Aliases include `burn paint goo cream web tracks hay vines leak drain`.

## Clutter: `world.clutter(o)`

`{ theme, bounds | radius + center, height | y | on, density, count, keepOut, seed, items, add, skip, mask, anywhere, decals }`

Themes: `palace` `cottage` `tavern` `street` `market` `docks` `forest` `swamp` `meadow` `beach` `dungeon` `school` `theatre` `backstage` `camp` `garden` `ship` `autumn` `ruins` `nursery` `library` `cave`. Bigger pieces gather at the edges of the area and small ones scatter across it. `items: ['barrel', 'c_bucket', 'crate:b*2']` replaces the theme's list. `keepOut` entries are `[x, z, r]`, `[x0, z0, x1, z1]`, `{ pos, r }` or `{ path, width }`.

## Automatic dressing: `def.env.dress`

```js
env: { dress: { theme: 'tavern', density: 0.5, keepOut: [[0, 0, 4]] } }
```

After the set is built, `dress` reads its colliders and visible geometry, then adds clutter along walls, decals on floors and walls, and grass on green ground. It stays on ground reachable from the marks and keeps clear of marks, the routes between them, props and `keepOut`.

Optional: `bounds`, `paths`, `seed`, `items`, `add`, `skip`, `maxHeight`, `markClear`, `pathClear`, `clutter: false`, `decals: false | ['moss', …]`, `wallDecals: false`, `grass: false | true | kind | {…}`, `air: true | emitter`, `autumn`, `edges` (also line drop-offs). A list of such objects dresses several areas.

## Backdrops: `world.backdrop(o)`

`{ kind, radius, seed, y, center, height, color, haze, density, arc, yaw, castle, ground, inner, follow }`. Kinds: `hills` `forest` `mountains` `city` `sea` `autumn` `swamp` `village` `cliffs` `dunes` `snow`. `arc` is `[from, to]` in radians or a width around `yaw`. `castle: true` (or a yaw) puts the far castle on the horizon. `ground: false` omits the apron of land.

## Held items: `world.held(id, o)`

Every id in `HELD`. Origin at the grip, +Z along the handle. Loads, books and papers, shields and horns settle themselves between the hands or toward the reader. Weapons follow the figure's own grip when it has one. `carry: false` disables this. `tint` recolours.

## Other

`world.has(kind)`, `world.list` (all ids by category), `world.update`, `world.trim`. Objects clean up with their set; each also has `userData.dispose()`. Tuning lives in `tuning.js`.

## Variants

The first is the default. A few specialised variants are larger than the nominal size and appear only when named: `palm:tall` (15 m boulevard palm), `oak:umbrella` (broad flat crown), `cypress:swamp` and `cypress:snag` (15 m bald cypress with hanging moss), `boulder:crag`, `stack` and `slab` (6–13 m rock masses) and `ship:cog` (single-masted, stern deck at y = 2.4). Every ship's deck is at y = 0, its waterline at y = −3 and its bow toward +Z.

| Prop | Variants |
| --- | --- |
| `apple_tree` | a, b |
| `armchair` | red, green, wing |
| `balloons` | bunch, single, hearts |
| `banner` | red, blue, green |
| `barrel` | a, b, open |
| `bars` | a, door |
| `basket` | empty, apples, bread |
| `bed` | a, quilt, single |
| `bench` | a, garden, pew |
| `birch` | a, b |
| `bollard` | iron, wood |
| `books` | stack, row, open |
| `bookshelf` | a, wide |
| `bottles` | wine, potions, tavern |
| `boulder` | a, b, c, mossy, crag, stack, slab |
| `brazier` | iron, bronze |
| `bridge` | wood, stone, rope |
| `bunting` | party, royal |
| `bush` | a, b, flowering, berry |
| `cake_tier` | wedding, chocolate, royal |
| `campfire` | a, spit, cold |
| `candelabra` | floor, table |
| `candle` | a, dish, trio |
| `carriage` | royal, coach, pumpkin |
| `cart` | empty, hay, goods, apples |
| `castle_far` | hill, plain |
| `cauldron` | brew, empty, stew |
| `chair` | ladder, slat, fine, tavern |
| `chandelier` | gold, wheel, crystal |
| `chest` | a, fine |
| `crate` | a, b, long |
| `cypress` | a, b, swamp, snag |
| `dead_tree` | a, b, swamp |
| `door` | oak, red, plank, gothic |
| `door_grand` | castle, palace |
| `dresser` | a, mirror |
| `dummy` | straw, knight |
| `feast` | banquet, tavern, tea |
| `fence` | rail, picket, iron, wall, wattle |
| `fern` | a, b |
| `fireplace` | stone, marble, brick |
| `fish_crate` | fish, empty |
| `flag` | red, blue, pennant |
| `flowers` | mixed, red, yellow, blue, white |
| `fountain` | classic, frog |
| `fruit_bowl` | a, gold, apples |
| `gate` | iron, wood |
| `gift_pile` | bright, baby, royal |
| `haybale` | square, round |
| `hedge` | a, low, tall |
| `house` | tudor, gable, cottage, villa |
| `house_tall` | tudor, tower, manor, crooked |
| `keep_tower` | spire, battlement, watch, dark |
| `lamppost` | a, double |
| `lilypad` | a, flower |
| `log` | a, pile |
| `mugs` | a, pewter, spilled |
| `mushrooms` | red, brown, glow |
| `oak` | a, b, c, umbrella, umbrella2 |
| `onion_patch` | onions, cabbages, pumpkins |
| `outhouse` | swamp, plain |
| `painting` | king, queen, prince, frog, landscape, still, seascape, ship, flowers |
| `palm` | a, b, tall |
| `piano` | upright, grand |
| `pillar` | round, square, marble, ruin |
| `pine` | a, b, c |
| `plates` | setting, stack, dirty |
| `pram` | a, wicker |
| `pumpkin` | a, pile, lantern, white |
| `reeds` | a, b |
| `rocks` | a, b, c |
| `rowboat` | a, blue |
| `rug` | red, blue, round, runner |
| `sack` | a, b, pile |
| `shield_wall` | a, b, c, round |
| `ship` | galleon, pirate, furled, cog |
| `shopfront` | bakery, apothecary, tavern, boutique, smithy |
| `sign_hanging` | mug, bread, shoe, potion, crown, sword, apple, boot |
| `signpost` | a, single, keepout |
| `sofa` | red, blue, rose |
| `stall` | fruit, bread, pottery, cloth |
| `statue` | frog, knight, bronze |
| `stool` | round, square, foot |
| `stump` | a, b |
| `suit_of_armour` | a, gold, halberd |
| `table` | a, rustic, cloth, fine |
| `table_long` | a, rustic, banquet |
| `table_round` | a, cloth, cafe |
| `tapestry_hang` | a, crest, royal |
| `tent` | pavilion, camp, wedge |
| `throne` | gold, wood |
| `topiary` | balls, cone, spiral |
| `urn` | stone, planted, bronze |
| `vase` | blue, flowers, amphora, gold |
| `wagon` | covered, caravan, open |
| `wardrobe` | a, painted |
| `weapon_rack` | spears, swords |
| `willow` | a, swamp |

Small dressing pieces work as props too: `c_ball`, `c_bedroll` (a, rolled), `c_birdbath`, `c_bones` (a, skull), `c_books` (a, fallen), `c_bottles` (a, crate), `c_branch`, `c_broom`, `c_bucket` (a, tipped), `c_cannonballs`, `c_capstan`, `c_chains`, `c_confetti`, `c_cookpot`, `c_costumes`, `c_crates`, `c_cushions` (a, b), `c_driftwood` (a, b), `c_firewood`, `c_flat`, `c_gifts`, `c_gnome`, `c_handcart`, `c_kegs`, `c_laundry`, `c_leafpile` (autumn, green), `c_litter` (a, b), `c_lumber`, `c_net`, `c_oars`, `c_onions`, `c_pack`, `c_paint`, `c_papers` (a, b, wads), `c_pebbles` (a, b), `c_pedestal` (bust, urn), `c_pennants`, `c_pinecones`, `c_planks` (a, b), `c_plant` (fern, palm, flowers), `c_planter` (box, round), `c_pots` (a, b, broken), `c_produce` (apples, cabbage, melons, carrots), `c_roots`, `c_roses`, `c_rubble` (a, b, bricks), `c_sacks`, `c_sandbags`, `c_sandwich_board`, `c_satchel`, `c_scraps`, `c_scrolls`, `c_seaweed`, `c_shells` (a, star), `c_shrooms_big`, `c_sidetable`, `c_straw`, `c_tools`, `c_toys`, `c_trap`, `c_trunk`, `c_twigs` (a, b), `c_wateringcan`, `c_weeds` (a, dry, clover), `c_wreck`.

## Rebuilding

`sh tests/shrek-the-third/world/build.sh [names or groups]` rebuilds the models in Blender (needs `npm i --prefix /tmp/pw meshoptimizer`). `foliage.py`, `pictures.py` and `decals.py` in the same folder paint the atlases.

`node --test tests/shrek-the-third/world/*.test.mjs` runs the unit tests, `node tests/shrek-the-third/world/browser.mjs` the browser checks, and `node tests/shrek-the-third/gfx/shoot.mjs tests/shrek-the-third/world/scenes.mjs village,woods` renders the showcase.
