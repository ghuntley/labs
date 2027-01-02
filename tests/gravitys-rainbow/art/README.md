# Art pipeline

```sh
sh tests/gravitys-rainbow/art/pipe/setup.sh && export PATH=/tmp/gr/venv/bin:$PATH
cd tests/gravitys-rainbow/art/pipe
python demo.py && python build.py demo --fast        # a worked example
python build.py <id> --preview                       # path-traced preview of the shots -> /tmp/gr/work/<id>/preview.jpg
python build.py <id> [--fast]                        # bake and write into the game
node ../../tools/shoot.mjs "set=<id>&q=high" /tmp/shots [--shots a,b] [--size 1280x720] [--gfx webgpu]
python ../../tools/sheet.py /tmp/sheet.jpg /tmp/shots
```

Each set's sources live in `art/sets/<id>/` and must regenerate `/tmp/gr/work/<id>/scene.glb` and `scene.json`. Author in Blender (5.2, `/usr/local/bin/blender`), in Python with `pipe/scene.py`, or both. `pipe/fetch.py` downloads CC0 textures, models and HDRIs from Poly Haven and ambientCG.

## scene.glb

Static geometry in game space: metres, +y up. From Blender use `export_format='GLB', export_extras=True, export_apply=True` and export vertex colours if you paint masks.

**Object extras** (Blender custom properties), all optional:
`bake` = `lightmap` | `vertex` | `probe` | `none` | `hidden` (occluder only). Chosen automatically otherwise: broad simple surfaces get lightmaps, the rest vertex light.
`density` lightmap density multiplier. `tag` names a group the game can show and hide. `detail` 0–4 is the lowest tier that draws it (1 low … 4 ultra). `cast=0` casts no shadow in the bake. `inst=1` forces GPU instancing of a shared mesh. `tris` simplifies the mesh to that many triangles.

**Vertex colour** `COLOR_0`, when present, is a mask: R edge wear, G dirt, B wetness, A occlusion (1 = open).

**Material extras** (or `materials: {name: {...}}` in scene.json; in Blender a JSON string in `gr` also works):
- `kind`: `opaque` `cutout` `foliage` `blend` `decal` `glass` `water` `cloth` `add`
- `ph` / `acg`: take every map from that Poly Haven / ambientCG id. `tile`: metres per UV unit (UVs are divided by it).
- `map_c` `map_n` `map_e` `height`: image paths. `size` max texture size (default `texsize`, 1024). `color`, `rough`, `metal`, `ns`.
- `depth`: relief depth in metres. Turns on parallax occlusion mapping; flat rectangular faces with convex edges also get a carved silhouette.
- `emit` (kelvin or '#rrggbb') and `glow`. `lights=1` lets the emission light the bake (noisy; prefer real lights).
- `wear` `wearColor` `dirt` `wet` `moss` `snow` `rain` `macro` (anti-tiling / large-scale variation) `imperf` (smudges) `sss` `sheen` `clearcoat` `wind` `opacity` `two` `unlit` `flicker` `scroll` `nocast`.

## scene.json

```jsonc
{
  "sky": {"hdri": "kloofendal_48d_partly_cloudy_puresky", "power": 1, "rotate": 0, "tint": [1,1,1], "show": true, "showGain": 1, "clamp": 60},  // or {"file": "x.hdr"} or [r,g,b]
  "sun": {"elevation": 20, "azimuth": 90, "color": 4000, "power": 4},   // azimuth 0 = +z, 90 = +x; or "dir". Taken from the HDRI when omitted.
  "lights": [
    {"type": "point", "pos": [0,2,0], "color": 2700, "power": 5, "radius": 0.05, "range": 12},
    {"type": "spot", "pos": [0,3,0], "at": [0,0,0], "cone": 50, "inner": 25, "power": 20},
    {"type": "rect", "pos": [0,3,0], "u": [1,0,0], "v": [0,0,0.5], "power": 4},   // half axes; emits along cross(u,v); power is radiance
    {"type": "tube", "a": [0,3,0], "b": [2,3,0], "power": 5}
    // "bake": false makes a real-time light instead. "live": true also lists a baked light for volumetrics and highlights.
  ],
  "bake": {"spp": 128, "density": 24, "maxsize": 2048, "bounces": 3, "bounce": 1, "exposure": null, "gain": 1, "key": 0.11, "cell": 1, "probes": 6000},
  "volume": [x0,y0,z0,x1,y1,z1],          // probe volume; defaults to the walkable area
  "reflections": [[x,y,z] | {"pos": [...], "box": [x0,y0,z0,x1,y1,z1]}],
  "include": [{"file": "model.gltf", "matrix": [16 numbers, column major], "x": {object extras}, "mat": {"*": {material extras}}}],
  "wrap": 60,                              // for tiling lengths along z
  "layout": {"marks": {...}, "walk": [...], "block": [...], "patrols": [...]},   // overrides of js/core/layouts.js
  "look": {"exposure": 1, "fog": {"color": [r,g,b], "density": 0.01, "height": 10}, "saturation": 1, "tint": [1,1,1], "contrast": 1, "vignette": 0.25, "bloom": 0.18, "background": [r,g,b], "far": 4000},
  "shots": {"name": {"pos": [x,y,z], "at": [x,y,z], "fov": 55}},
  "fx": [{"name": "smoke", "pos": [x,y,z], "scale": 1}, {"weather": "rain", "k": 0.6}],
  "props": [{"id": "car", "pos": [x,y,z], "yaw": 0}],
  "spawns": {"crowd": [...]},
  "hide": ["tag"], "water": {}, "extra": {}
}
```

Light units follow three.js: `power` of a point or spot is irradiance at 1 m. The bake normalises exposure, so only ratios matter. Light and `emit` colours are kelvin, `'#rrggbb'` (sRGB) or a linear `[r,g,b]`.

## Output

`games/gravitys-rainbow/assets/sets/<id>/` and `js/sets/data/<id>.js`. HDR values are stored as `log2(1 + 256x) / 14`. `lm` is irradiance without direct sun, `lmdir` the dominant direction, `lmaux` = sun visibility, occlusion, sky visibility. Optional behaviour goes in `js/sets/hooks/<id>.js`. A rebake replaces the folder except `CREDITS.md` and an `extra/` subfolder for files the hook loads.

## Renderer keys

Everything below is optional. Strengths run 0–1 unless noted; colours are `'#rrggbb'` or linear `[r,g,b]`.

### More material keys
- Weathering: `wear` (edges and high points), `wearColor`, `wearMetal`, `wearRough`; `dirt` (low on walls, corners, streaks), `dirtColor`, `ground` (height dirt rises from); `moss`, `mossColor`; `snow`.
- Water on surfaces: `wet`, `puddle` (share of standing water, default 0.6), `rain` (ripples, drops on glass).
- Variation: `macro` (default 0.35 on tiled surfaces), `detile` (stochastic offsets; automatic for organic names with `macro`), `imperf` (smudges in the gloss), `vary` (tint per instance or patch), `gain`, `sat`.
- Response: `spec` (1 = 4 % reflectance) or `ior`, `refl` (reflection weight), `clearcoat`, `coatRough`, `aniso` (brushed along u), `sss`, `sssColor`, `sheen`, `sheenColor`.
- Relief: `pom` scales `depth` at runtime, `silhouette: 0` keeps edges uncut.
- Motion: `wind`, `windHeight` (metres; non-instanced meshes then sway by uv v), `flicker` (on emission), `scroll: [u, v]` per second.
- Glass: `opacity` (default 0.15), `frost`, `refract`.
- Other: `cutoff`, `fog` (weight), `clue: 1` (keeps its colour under the suspect look), `emitRaw: 1` (no roll-off of bright emission), `nocast`.
- Water (`kind: 'water'`, or defaults for the set in `scene.json` `water`): `deep`, `shallow`, `clarity` (metres), `waves`, `waveScale`, `flow: [x, z]`, `speed`, `swell` (metres of vertex motion), `foam`, `caustic`, `rain`, `refl`.

### Lights
- `bake: false` real-time light. `shadow: true` gives it a shadow map (one on medium, two on high; best on spots). `flicker` 0–1.
- `vol` scales its glow in volumetric haze. `set.lights` holds real `THREE` lights for these; hooks may change `intensity`, `color`, `visible` and position.
- Point and spot lights that other code adds to the scene light the set too.

### More `look` keys
- Grade: `grade` = `neutral winter dawn tungsten noir night summer bleach dusk sickly sepia` or an object of the keys here. `temp` (-1..1), `green`, `lift`, `gamma`, `gain`, `shadows`, `highlights` (split toning), `grain`, `aberration`, `sharpen`, `bloomThreshold`.
- Exposure: `autoExposure: {key: 0.13, min: 0.55, max: 1.7, strength: 0.6, speed: 1.5}`, a number for strength, or `false`. `localTone` 0–1 compresses broad bright and dark areas. `autoBase: 0` turns off the gentle base correction.
- Light balance: `sun`, `sunTint`, `sunLimit` (knee above which strong sun is rolled off), `sunMax`, `bake` (baked light), `emit`, `emitKnee`, `specular`, `reflections`, `autoBox: false` (do not guess room boxes for reflections), `hot` (outgoing diffuse level above which surfaces under lamps are eased), `sunPure: 1` (keep an extremely saturated sun colour), `outdoor` 0–1 (overrides the guess of how open the set is).
- Shadows: `shadowSoft`, `shadowFar`, `shadowReach`, `contact`.
- Screen effects: `ao`, `aoRadius`, `ssr`, `gi`, `motionBlur`, `scatter` (screen-space diffusion in skin).
- Fog `fog`: `color`, `density`, `height` (falloff height), `base`, `start`, `max`, `sun` (inscatter), `sunColor`, `g`, `sky`.
- Volumetric light `vol`: a density or `{density, height, base, far, g, noise, ambient, sun, lights, color}`; `0` turns it off. A light default applies when omitted.
- Sky: `skyGain`, `skyTint`, `skyCap`, `sunDisc`, `skyAuto: false`. A sky far above the exposure is dimmed as a whole unless `sky.showGain` was given. `sky: {top, horizon, bottom, clouds, sun, gain, tint}` draws a gradient sky instead.
- Whole-set weather: `wet`, `rain`, `snow` (kept out of `extra.indoors` and enclosed places; set the key on a material to force it), `wind`, `windDir: [x, z]`, `windStrength`, `macro`, `ground`.
- Characters: `figures: {gain, fill, rim, floor}`.
- Camera and rides: `near`, `far`, `tileFar` (metres of repeated tunnel).

## Lighting characters and props

`const lit = set.attach(root, opts)` feeds the set's light (probe volume, sun and its shadows, local reflections, real-time lights) into every lit material under `root`. Node materials are kept as they are, so later edits show; classic materials are converted once and follow edits to the common properties. Meshes added later and swapped materials are picked up. `lit()` refreshes, `lit.light` holds this object's uniforms (`c0 cx cy cz sun keyDir key fillDir fill rimDir rim`), `lit.detach()` releases.

Options: `offset`, `person`, `crowd` (read the volume per vertex; automatic for spread-out instanced or very large objects), `gain`, `fill`, `rim`, `shadow`, `receiveShadow`, `occlude`, `radius`, `height`.

`MeshStandard`, `MeshPhysical`, `MeshSSS`, `MeshLambert`, `MeshPhong` and `MeshToon` materials work with all their features, as do subclasses with their own `setupLightingModel`. Custom models receive `lightDirection`, `lightColor`, `reflectedLight`, `lightNode` plus `shadow`, `unshadowedColor`, `kind` (`sun key fill light`) and `softness`. Basic and unlit materials are left alone.

Hints in `material.userData` (or `userData.gr`):
- `shade`: `'skin' | 'hair' | 'eye' | 'cloth'` adds built-in shading. Skin: `sss` (number, node or `{wrap, color, thickness}`), `sssColor`, `thickness` (thinness for transmission), `scatter`. Hair: `strand` (`'v'`, `'u'` or a world-space node), `shift`, `shine`.
- `direct(l, acc, s)` replaces per-light shading: `l = {L, Lview, color, unshadowed, shadow, kind, soft, base()}`, `acc = {diffuse, specular}`, `s = {P, N, Ng, V, Nview, Vview, albedo, rough, field}`. `indirect(i, acc, s)` with `i = {E, radiance(R, rough), R, sh, ao, base()}`. Give `key` so equal hooks share a program.
- `alphaToCoverage` or `softAlpha: true` gives soft cut-out edges resolved by temporal antialiasing. Ordinary transparent blending works as usual.
- `backLight`, `rim`, `keepEnv`, `castShadow`, `receiveShadow`, `ssr: false`, `clue`, `noAttach`.

For shaders that light themselves, `set.field` offers TSL: `irradiance(N)`, `each(fn, {P, N, back})` (inside an `Fn`), `sunVisibility(P, N)`, `sunDir`, `sunColor`, `reflection(R, rough)`, `fog(c)`, `dither()`, `sh`, `keyDir`, `key`, `fillDir`, `fill`, `rimDir`, `rim`. `set.field.at` is the same read from the volume at each point, for crowds and effects. `figureLight` in `js/gfx/figure.js` holds the per-object nodes independently of the set. `set.surface(desc, maps)` builds a material like the set's own.

`look.night` (0–1) exposes and grades a set as night; bakes set it by themselves for known night HDRIs or `sky.night: true`.
