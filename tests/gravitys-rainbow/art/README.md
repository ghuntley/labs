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

Light units follow three.js: `power` of a point or spot is irradiance at 1 m. The bake normalises exposure, so only ratios matter.

## Output

`games/gravitys-rainbow/assets/sets/<id>/` and `js/sets/data/<id>.js`. HDR values are stored as `log2(1 + 256x) / 14`. `lm` is irradiance without direct sun, `lmdir` the dominant direction, `lmaux` = sun visibility, occlusion, sky visibility. Optional behaviour goes in `js/sets/hooks/<id>.js`. A rebake replaces the folder except `CREDITS.md` and an `extra/` subfolder for files the hook loads.
