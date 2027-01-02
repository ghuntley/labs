# Light baker

Path traces the light of a saved `bsgeo.Scene` and writes it beside the set.

```
sh tests/blindsight/light/setup.sh && . /tmp/bsenv/env.sh      # once; fetches Embree 4 and OIDN 2 into /tmp/bslight
python tests/blindsight/light/bake.py ship/drum.bin --preview   # quick path-traced pictures, nothing written to the set
python tests/blindsight/light/bake.py ship/drum.bin --cam 0,1.6,5,0,1.2,0 --preview /tmp/a.jpg
python tests/blindsight/light/bake.py ship/drum.bin -q draft    # fast bake of every variant
python tests/blindsight/light/bake.py ship/drum.bin             # final quality
python tests/blindsight/light/bake.py ship/drum.bin -v night --set exposure=1.5
```

Paths are relative to `games/blindsight/assets/` or ordinary file paths. Output: `<set>.lit.bin`, `<set>.<variant>.lit.bin` and `<set>[_l*].webp` images. The set itself gains `uv1` and `baked: {variant: file}`; `loadSet(file, { variant })` picks the bake up by itself. Rebaking reuses the lightmap layout; `--rewrap` starts over (needed to change density between draft and final).

`demo.py` builds a small example. Open the game with `?lightdemo=<path>&lightat=cell` to drop any set into a place.

## What gets what
`lit='auto'`: broad, simple pieces get a directional lightmap; small or dense ones get vertex light; instances and `sway*` tags read the irradiance volume. Override with `lit='map'|'vertex'|'volume'|'none'|'occluder'`. `density=2` doubles one piece's texels. Give moving pieces `moves=True`.

## Lights
Units are three.js units. A point light of intensity 10 gives irradiance 2.5 at 2 m. The log prints the mean irradiance of the set; about 0.3–1 suits an interior.

- `point`, `spot` (`dir`, `angle` half angle in radians, `penumbra`), `area` (`dir`, `size=(w,h)`, `up`; intensity is radiance), `tube` (`pos` to `to`; optional `dir` aims it).
- `color` or `kelvin`, `range`, `radius` (softness), `shadow=False`, `clear` (metres around the lamp ignored by shadow rays, for lamps inside housings), `near` (softens falloff close up), `twoSided`, `key=True|False` (prefer or avoid as a character key), `visible=False` (hide from reflections), `volumetric` (weight in haze).
- `mode`: `baked` (default), `mixed` (bounce baked, direct live), `dynamic` (live only).
- `flicker` / `pulse`: `True`, a depth 0..1, or `{'depth':.5,'hz':1}`. Lights sharing a `group` animate together; up to three groups. A piece or material with the same `group` dims its glow with it. `live=True` makes a group controllable at runtime.

## Materials
`avg` overrides the albedo the tracer sees. Emissive materials light the set automatically; `bake=0` stops that (use it on lamp meshes that have their own light) and `bake=2` doubles it. `unlit` and `backdrop` emit only with `bake`. Glass and decals are ignored.

## Sun and sky
`S.sun(dir, color, intensity)`. `S.sky(zenith=, horizon=, ground=, intensity=)` or `S.sky(hdri='golden' | polyhaven id | path, intensity=1, rotate=0)`. `S.sky(look='yard')` copies a look from `looks.js`. Outdoor sets with neither take the look named by the set id. Direct sunlight stays live; its bounce and visibility are baked.

## Probes and variants
`S.probe(pos, [x0,y0,z0,x1,y1,z1])` places a box-projected reflection probe (up to 8). Without any, the baker places them from the layout's rooms.
Variants share geometry. Identical lighting is baked once; `S.variant('ben', share='default')` forces sharing. A variant may carry its own `bake={...}`.

## Options (`S.d['bake']`)
`exposure` (1 or `'auto'`, with `target`, `exposureK`), `knee` (highlight rolloff, 8), `bounce`, `bounces`, `ambient`, `emit`, `autoLight`, `density`, `maxSize`, `spp`, `volume` (box; defaults to `bounds`), `cell`, `maxProbes`, `vertexCell`, `maxPoints`, `volumeOnly`, `groups`, `moving`, `reflections`, `reflectionSize`, `cams`, `gain`, `spec`, `runtime` (overrides of `light/tuning.js`).

## Runtime
`hub.services.light`: `setGain(k)`, `setGroup(name, k)`, `groupLevel(name)`, `attach(object3d)` → `{update(), dispose()}` for loose props, `rig`.
Look fields: `bakeGain`, `bakeTint`. Set `userData.noBake` on a material or object to leave it alone. `bind(mat, {mode:'object', kind, share})` shares one handle across a figure's materials.
- A `point` light with `dir` and `focus` (0..1) throws more of its light that way.

## Generated interiors
`relight.py` captures the generated interiors with `capture.mjs` and bakes volumes, per-lamp visibility and reflections into `assets/light/`. The nearest lamps stay live for crisp highlights; their shadows and all bounce come from the bake. `?norelight` turns this off.

## Characters
Indoors the light on each person is arranged as one key from the far side of the face, a quieter fill and a kicker, all taken from the scene's own lights and colour. The key of the subject nearest the middle of the view casts live shadows. Tune with `runtime={'faceShape': 0..1, 'faceKeyShare': .., 'faceGain': ..}`.
Vertex light is stored per sample, with the vertex-to-sample table kept once in the set. Animated groups carry their bounced light too.

## `pbr` material family
`S.material('wall', family='pbr', map=.., normalMap=.., ormMap=.., **relief.pack('h.png', 'earth/wall_h.webp', 0.02))`
Takes the standard fields plus: `heightMap`, `depth` (share of one repeat), `mean`, `cut` (carve silhouettes, default on), `limit`; `antiTile` (for organic tiles without relief), `macro` (0..1), `macroM`, `uvScale`; `mask=True` reads `mask` (r wear, g cavity, b wet, a occlusion); `wear`, `worn=[r,g,b,metal]`, `dirt`, `dirtColor`, `wet`, `age`, `imperfection`, `bevel`, `sheen`, `detailMap`, `detail`, `detailScale`.
Silhouette carving and corner wear need a single-material mesh; others still get flat parallax. `relief.py` packs height maps.
