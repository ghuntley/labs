# dress: decals, clutter and geometry detail

Every set is dressed automatically after its `build()` runs. `sets.js` picks a theme for each existing set. Override it with `env.dress` in the set definition (or a variant), or call `ctx.dress` from `build()`.

```js
// set definition
env: { interior: true, dress: { theme: 'alley', density: 0.8, keepOut: [[0, 0, 0, 4, 3, 4]],
  place: [{ decal: 'poster2', pos: [3, 1.6, -5], normal: [0, 0, 1] }, { prop: 'dumpster', pos: [-6, 0, -4.4], yaw: 0 }] } },
// or env: { dress: 'office' }, env: { dress: false }

// set view
export async function build({ root, dress }) {
  dress.config({ density: 1.2, avoid: ['graffiti'] });
  dress.keepOut({ at: 'console', r: 2 });
  dress.decal('crack', [1, 0, 2], { normal: 'up', size: 2 });
  dress.prop('crate', [4, 0, -3], { yaw: 0.4 });
  dress.scatter('can1_down*3 newspaper cup_down', { at: [0, 0, 5], r: 3, count: 20 });
  dress.cable([-4, 4, 0], [4, 4.2, 1], { sag: 0.5, count: 3 });
  dress.pipe([[5, 0, -4.9], [5, 3, -4.9], [-5, 3, -4.9]], { r: 0.05, color: '#6a4a3a' });
}
```

## Settings

| field | meaning |
| --- | --- |
| `theme` | `street alley office home hotel industrial ship subway roof ruin`. Styles built on them: `lobby tidy den club tenement market workshop waste cavity wreck deck plaza fine faint`. `wreck` is a stone hall after a gunfight: granite debris, dust and soot. An object `{from: 'alley', ...layers}` edits a recipe inline; `{from: 'custom', ...}` starts empty. |
| `density` | Overall amount, 1 is normal. `clutter` and `decals` scale one half; `false` turns that half off. |
| `auto: false` | Only your own placements. |
| `seed` | Any string or number. Defaults to the set id, so variants share a layout. |
| `area` | Limit automatic dressing to `[x0,y0,z0,x1,y1,z1]`, `[x0,z0,x1,z1]` or a list of them. |
| `zones` | `[{area, theme, density, share, avoid, layers, ...}]` gives parts of a set their own theme. `share` is the fraction of the budget it may use. |
| `outside` | Theme for open ground around an indoor set, such as `'alley'` or `{theme: 'alley', density: 0.6, avoid: ['drum']}`. Office, home and hotel themes split this off by themselves. `'none'` leaves it bare, `false` treats it like the inside. |
| `keepOut` | Areas to leave clear. See below. |
| `arenas` | More fighting floors, in any keep-out form, optionally with `pad`. `false` ignores recorded fights. See below. |
| `lanes` | `[{a, b, w}]`: straight paths `w` metres wide that stay clear, for background crowds. |
| `corridor` | Metres kept free of solid clutter on each side of recorded walking, for chases. |
| `aftermath: true` | For a variant only looked at after a fight: ignores recorded play, anchors and cover. `sources: [pos, ...]` adds spots debris gathers around, besides breakable props. |
| `place` | Hand placements: `{decal, pos, ...}`, `{prop, pos, ...}`, `{scatter: {...}}`, `{cable: {...}}`, `{pipe: {...}}`. `decals: [...]` and `props: [...]` are accepted too. |
| `avoid` | Decal or prop names, groups or tags never placed automatically. |
| `layers` | Scale, replace or disable layers: `{litter: 2, wall: false, 'decals.mid': 0.5, base: 'drum*2 crate', top: {rate: 1, mix: 'mug'}}`. |
| `add` | Extra entries for a layer: `{litter: 'brick*2', 'decals.floor': 'oil'}`. |
| `reach` | Metres from play that get dressed. `seeds` adds starting points. |
| `budget`, `maxDecals`, `distance` | Triangle cap, decal cap, multiplier on draw distance. |
| `clearance` | Multiplier on safety margins. `passage` scales the gap kept beside items. |
| `opacity` | Multiplier for automatic decals. `grime`, `wear`, `tint` adjust clutter. `mute` (0..1) sets how far loud colours and bright whites of automatic dressing are held back. `look: {grime, wear, wet, tint, bump, decalOpacity}`. |
| `skip`, `dynamic`, `static` | Node names (or `'prefix*'`) to ignore, treat as moving, or treat as fixed. |
| `contact: false`, `guard: false`, `routes: false`, `traces: false` | Turn off contact shadows, the live safety net, routes between anchors, recorded play traces. |
| `bevel` | `true`, a width or options: run `geo.autoBevel` on the set. |
| `replace: true` | Ignore the table entry entirely. |
| `min: true` | Draw hand placements on the `min` tier too. |

Clutter layers: `base corner litter open kerb kerbLitter top wall ceil runs`. Decal layers: `floor road fixtures kerb lines edge base upper mid wallFix ceil path`. A mix is `'name*weight name'`, an array or `{name: weight}`.

Your settings merge over the table. Lists (`keepOut`, `arenas`, `place`, `avoid`) add up. Setting your own `density` or theme drops the table's `clutter` and `decals` balance, and a different theme drops its `avoid`, `add`, `layers` and `zones`. A variant's `env.dress` merges over the set's; if the variant names another theme, the `keepOut`, `arenas`, `layers`, `avoid`, `add` and `zones` it restates replace the set's.

### Keep-out areas
`[x0,y0,z0,x1,y1,z1]`, `[x0,z0,x1,z1]`, `'anchor'`, `{at, r, h}`, `{pos, size}`, `{min, max}`, `{path: [a, b, c], r}`. Add `what: 'decals' | 'all' | 'solid'` (solid still allows flat litter). Default is clutter only.

### Fighting floors
`trace.mjs` plays every fight in every chapter with the autopilot and with simulated players, and stores the outline of the floor each encounter covered. That whole floor, a margin of 1.5 to 3 m around it, strips left against walls and any small room it mostly fills stay free of solid clutter and deep wall fittings. Flat litter and decals may remain. When a set is played in several variants, each keeps only its own fights, so a variant used for conversation stays dressed. `sets.js` adds the bounds some chapters enforce. Declare your own with `arenas: [[-10, -10, 10, 10], {at: 'duel', r: 6}]`. Rerun `trace.mjs` after moving or adding fights.

### Per object
`obj.userData.dress = false` keeps dressing off an object, `'skip'` ignores it, `'moving'` treats it as moving. On an `InstancedMesh` with `frustumCulled = false`, `'props'` says it holds fixed props that the set culls itself; fully filled opaque ones are recognised without it. On a material, `userData.dress = {kind: 'brick', decal: false}` or `false`.

## Calls

Calls made during `build()` are applied with the rest. Calls made later (from `g.view` or a hook) work too, each in its own draw call. They return a handle `{remove(), show(bool), ready, placed, box}`.

- `config(settings)`, `disable()`, `keepOut(area)` or `keepOut(at, r)`.
- `decal(name, pos, {normal, size, scale, rot, yaw, up, opacity, tint, flip, anchor, depth, to, count, spread, snap, free, tag})`
  `normal` points out of the surface: a vector or `'up' 'down' '+x' '-x' '+z' '-z'`. Without it the nearest surface is used. `size` is a width or `[w, h]`. `to` runs a strip from `pos` to that point. `anchor: 'top' | 'bottom'` puts that edge at `pos`.
- `prop(name, pos, {yaw, pitch, roll, scale, tint, normal, snap, shadow, lod, contact, tag})`. Floor props drop onto the ground below and wall props onto the nearest wall unless `snap: false`.
- `scatter(mix, {area | at, r, count, density, scale: [a, b], yaw, jitter, spacing, safe, exact})` or `scatter({decals: 'stain', ...})`.
- `cable(a, b, {sag, r, count, color})`, `cable(points, o)`, `pipe(points, {r, color, surface, flanges, bend, wall, standoff})`.
- `await model(name, {tint, scale, lod})` returns a standalone mesh you own. Call `mesh.userData.dispose()` when done.
- `tag` on any placement lets `V.dressed.tag(name, on)` toggle a group. `V.dressed.show(bool)`, `V.dressed.stats`.

Names may be exact ids, groups (`crack`, `poster`), prop tags (`#litter`) or prefixes (`poster*`). `dress.find(q)`, `dress.decals`, `dress.props`, `dress.groups` list them.

## Library

Decal groups: `crack impact stain grime spill dust contact leak drip salt damp mould edge peel exposed spall scuff scratches soot moss rust corrode oil puddle tyre gum manhole cover drain grate patch pothole line crossing arrow roadtext roadbox spraymark leaves litter poster bills torn flyer notice memo tag graffiti stencil buff vent diffuser hatch access seam panel stencil_ind stencil_ship hazard tape_line sign plate tape`. Full ids are in `decalmanifest.js`.

Automatic dressing holds loud colours and bright whites back to suit the film's palette. Hand placements keep their exact colours.

Stains darken the surface beneath and keep its texture and lighting. Oil, puddles and wet leaks add sheen. Everything else is lit paint with its own normal and roughness.

244 props in `kitmanifest.js`: litter, bags, boxes, crates, pallets, bins, drums, street furniture, household and office items, electrical gear, vents, air conditioners, pipes and cables, ship greebles, industrial equipment, rooftop plant, rubble and shattered granite.

## Geometry helpers

`dress.geo`, or `import geo from '../../../dress/geo.js'`. Each returns a `BufferGeometry` with UVs in metres for `R.material`.

```js
geo.box(w, h, d, 0.01)                       // or {bevel, segments, base, skip: ['-y']}
geo.extrude([[0,0],[1,0],[1,0.5]], 0.2, {bevel: 0.01, axis: 'y'})
geo.slab(w, h, d, radius)  geo.cylinder(r, h, {bevel, sides})  geo.lathe([[r, y], ...])
geo.panels(4, 3, {cell: [1, 1.5], gap: 0.01, depth: 0.02, stagger: 0.5, inset: 0.01, bolts: true})
geo.seams(4, 3, {every: 1, width: 0.01, depth: 0.006})
geo.greebles(1.2, 0.8, {depth: 0.08, seed: 3})
geo.trim([[0,0,0],[4,0,0],[4,0,3]], 'skirting', {scale, flip, loop})
geo.tube(points, r, {bend, smooth})  geo.pipe(points, r)  geo.cable(a, b, {sag})
geo.merge([{geometry, at, yaw}, ...])
const b = geo.builder(); b.box(c, s, o).cyl(a, b2, r); b.build();
mesh.geometry = geo.bevel(mesh.geometry, 0.005);
geo.autoBevel(root, {width: 0.006, budget: 30000, all: false});
```

Flat builders lie in XY facing +Z; pass `{at, normal, up}` or `{at, yaw}` to place them. Trim profiles: `skirting rail cornice cove ledge coping strip kerb beam channel angle frame plinth duct`, or your own `[[out, up], ...]`. The profile stands out to the left of travel seen from above. `autoBevel` handles `BoxGeometry` and `ExtrudeGeometry` meshes, or any simple mesh with `all: true`.

For Blender build scripts, `tests/the-matrix/dress/dresskit.py` offers `bevel bevel_all box panels seams recess trim greebles cable pipe_run roughen`.

## How it works

The set's render triangles are gathered and walkable floor is flooded outward from anchors and recorded play. Wall bases, corners, ledges, table tops, ceilings, kerbs, doorways and stairs are found from that. Decals are cut from the real triangles. Over parallax relief they sink to the mean depth of the surface, and rigid decals avoid deep relief.

Clutter keeps clear of anchors, routes between them, recorded walking and fighting, chase lines in `def.route` and `def.climb` (one path or several named ones), background crowds, interaction points, doorways, stairs, cover, vault and climb surfaces, props and scripted camera lines. Vehicles and low cover merged into static geometry are recognised by their colliders: nothing is put on them and vehicles take no decals. `traces.js` holds those recordings. At runtime an item an actor walks into or a shot looks through is hidden until the beat ends.

All clutter shares one material: one draw call for shadow casters, one for the rest, plus one per decal atlas in use.

| tier | clutter triangles | decals | decal triangles | atlas scale |
| --- | --- | --- | --- | --- |
| min | none | none | none | none |
| low | 14k | 90 | 2.5k | 0.5 |
| medium | 34k | 220 | 6k | 0.75 |
| high | 80k | 360 | 14k | 1 |
| ultra | 130k | 500 | 22k | 1 |

Phones get less and half-size atlases. `?dress=off`, `?dress=nodecals`, `?dress=noclutter` and `?dress=debug` help with review.

## Tools

In `tests/the-matrix/dress/`:

- `build.sh` rebuilds assets. `trace.mjs` rerecords play and fights.
- `survey.mjs` reports what every set got and what it cost.
- `shoot.mjs` renders before and after, from chosen viewpoints or inside chapters. `showcase.mjs` renders demo scenes. `gallery.mjs` shows the library.
- `replay.mjs [chapters] [--fights]` replays whole chapters against placed clutter and reports conflicts.
- `node --test tests/the-matrix/dress/*.test.mjs` runs the tests. `MX_BLENDER=1` includes the Blender helper. The browser test sweeps a few representative sets; `MX_SETS=all` sweeps every set, `MX_SETS=none` none, and `MX_BROWSER=webkit` runs it in WebKit.
