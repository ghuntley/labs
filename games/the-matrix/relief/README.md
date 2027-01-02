# relief

Silhouette parallax occlusion mapping, surface imperfections, weathering, edge wear and subsurface scattering. The renderer installs it. Sets need no code beyond the settings below.

## Parallax relief

### Custom materials
Pack height into the blue channel of `normalMap` (1 = polygon plane, 0 = `depth` metres below) and set, before the first draw:

```js
material.userData.pom = { depth: 0.02, silhouette: true, shadow: 0.8 };
```

- `depth`: full relief in metres. Brick 0.01–0.02, rough stone 0.03–0.05, planks 0.005–0.01.
- `silhouette: false` keeps outlines uncut.
- `shadow`: strength of self-shadowing from the sun and the strongest lamps, 0..1 (default 0.8).

Keeping `pom` set always decodes the packed normal. Relief shallower than the tier's minimum (table below) is decoded but not marched. Relief deeper than 5 cm, as on facades and cavern walls, stays visible up to four times further. Fine ripple that covers a whole map, such as woven reeds, is filtered out where it spans only a few pixels, so it cannot shimmer.

All maps on the material follow the same offset. Texture repeat, offset and rotation, mirrored UVs, `normalScale` signs, instancing and quantized attributes are handled. Leave the stock `#include <map_fragment>`, `<normal_fragment_begin>` and `<normal_fragment_maps>` chunks in any `onBeforeCompile` hook. Code added after `<metalnessmap_fragment>` runs before surface finish.

### Library materials
On automatically, with cleaned height maps from `assets/relief/h/`. `R.material('brick', { pom: 0.03 })` sets a depth and `{ pom: false }` turns it off. glTF extras named `pom` work too, as a number or JSON text. Depths per material are in `library.js`. Puddles on wet library floors fill the joints around their rims first and cover the tops inside.

### Silhouettes
Convex edges, narrow bevels and curvature are found in ordinary geometry while the set loads. Outlines are cut on single-sided opaque materials within a few metres of the camera. Open borders, material borders, T-junctions, inner corners, thin slabs and edges that touch other geometry or lie under decals stay whole.

The geometry a set owns is never modified. Relief draws a stand-in copy and drops it as soon as the source is edited.

## Surface finish
Every opaque standard material in a set gets imperfections, weathering and edge wear.

```js
material.userData.finish = { kind: 'painted', imperfect: 0.6, weather: 0.5, wear: 0.7, sss: 0 };
material.userData.finish = false;
R.material('metal_dark', { finish: { wear: 0.8 } });
```

- `kind`: `stone concrete brick plaster wood metal painted tile fabric leather plastic glass ground organic`. Inferred from the material name, its texture name and its values when left out, so descriptive material names help.
- `imperfect`: smudges, fingerprints, scratches and roughness breakup.
- `weather`: grime in recesses, corners and at wall bases, dust on top faces, streaks, damp and rust.
- `wear`: chipped paint, bare metal, rubbed wood and leather, worn stone on convex edges and bevels.
- `sss`: subsurface scattering from the sun and lamps. Cloth, paper and leaves let light through; wax and flesh carry it around the terminator. `thin: 0..1` overrides that choice.

Amounts are 0..1. `grime` and `wear` set through the library's own parameters are kept and steer this layer. Characters, effects, emissive and transparent surfaces, screens, decals, mirrors and hand-built shaders that replace the stock surface chunks are skipped unless they set `finish`. A transparent material that sets `sss` explicitly gets scattering only.

### Per set
`env.finish = { imperfect, weather, wear }` scales each layer for the whole set, where 1 is the neutral amount. `env.finish = false` turns it off. Without it, each set gets a scale that suits its look: less in the interrogation room, offices and the lobby, more on the ship, in alleys and the subway, none in the Construct. Optional `damp` and `dust` (0..1) tune those two.

## Per mesh
`mesh.userData.pom = false` turns relief off for that mesh and its children. `mesh.userData.finish = false` does the same for finish.

## Cost
| Tier | March steps | Shallowest relief | Relief reach | Self-shadow | Silhouettes |
| --- | --- | --- | --- | --- | --- |
| min | off | | | | |
| low | 4–10 | 8 mm | 7 m | off | 3 m, from 20 mm on small meshes |
| medium | 5–16 | 4 mm | 12 m | sun + 1 lamp | 6 m, from 12 mm |
| high | 6–28 | 2 mm | 22 m | sun + 2 lamps | 14 m, from 8 mm |
| ultra | 8–40 | 1.5 mm | 32 m | sun + 3 lamps | 20 m, from 6 mm |

`discard` exists only in a second program used for nearby meshes that have cuttable edges. Depth is never written. Reflection and probe passes skip relief. Library materials keep sharing one program. Geometry analysis runs in a worker. All values are in `tuning.js`.

## Debug
- `?gfx=nopom`, `?gfx=nofinish`, `?gfx=nocut`, `?gfx=nogeo` disable parts. `?gfx=rlwear` shows wear, grime and damp as red, green and blue.
- `R.ext.live` has `pom`, `shadow`, `reach`, `cut`, `finish` and `sss` for live comparison.
- `R.ext.refresh(material)` rereads settings changed after the first draw.
- `R.ext.libPom(id, pom, scale)` gives the relief a library material gets on the current tier, before it is drawn.
- `R.ext.info(m)`, `R.ext.finish(m)`, `R.ext.geometry(mesh)` and `R.ext.stats()` report what was chosen. `await R.ext.settle()` waits for loading and analysis.

## Tools
```
node --test tests/the-matrix/relief/relief.test.mjs tests/the-matrix/relief/geom.test.mjs
node --test tests/the-matrix/relief/browser.test.mjs      # MX_BROWSER=webkit, MX_Q=high
node tests/the-matrix/relief/shoot.mjs edge round finish --out /tmp/relief
node tests/the-matrix/relief/sets.mjs dojo,hotel --out /tmp/relief-sets
```
`build_heights.py` and `build_detail.py` in the same folder regenerate the textures.
