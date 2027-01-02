# gfx: renderer, lighting and materials

`createRenderer(canvas, { tier, capture, assets, settings })` returns `R`. Every `MeshStandardMaterial` and `MeshPhysicalMaterial` in `R.scene` automatically receives the shared lighting: cascaded sun shadows, bounce light, height fog and, on characters, key/fill and rim light. Your own `onBeforeCompile` keeps working; it runs first.

## Units

- Sun: `intensity` 3–3.5 is full daylight, 0.5–1 is moonlight. `dir` points **toward** the sun.
- Lamps use three.js physical units (candela, decay 2): candle 1–3, torch 8–15, campfire 20–40, big hall light 60–200. `range` is the cut-off in metres.
- Colours anywhere: `0xrrggbb`, `'#rrggbb'` or linear `[r, g, b]`. Sky and fog colours are authored as they should appear on screen.
- Emissive `glow` 1–3 reads as lit, 5+ blooms strongly.

## `def.env` and `g.light(id, over, dur)`

Both take the same keys. Everything is optional.

```js
env: {
  interior: true,                                   // enclosed space: tighter bounce volume, no sky leak in volumetrics
  sun: { dir: [x, y, z] } | { elevation: 40, azimuth: 130 },   // degrees; azimuth 0 = toward +Z, 90 = toward +X
         // plus color, intensity, shadow (0..1), soft (1 = default)
  ambient: 1.2 | { sky, ground, intensity },
  fog: false | density | { color, density: 0.004, falloff: 0.03, height: 0, start: 0, max: 0.97, sun: 0.5 },
  mist: false | density | { color, density: 0.03, height: 3 },   // low-lying layer
  sky: { zenith, horizon, glow, clouds: 0..1, cloudType: 'fair'|'low'|'broken'|'storm'|'overcast', cloudColor, cloudShade, cirrus, stars, moon, moonSize, sun, intensity, cloudSea },
  background: color,                                // flat backdrop instead of sky
  hdri: 'forest', hdriMix: 0.8, hdriRot: 0,         // see HDRIS in gfx/sky.js
  exposure, sat, contrast, bloom, vignette,         // or inside grade: { ..., lift: [r,g,b], gain: [r,g,b], tint }
  key: 0.15, ev: [-0.6, 0.6],                       // auto exposure target and its range in stops
  vol: 1,        // volumetric sun light through the shadow map
  dapple: 0.5,   // broken canopy light even without real trees overhead
  canopy: 0.7 | false | { shade: 0.7, open: 0.4, size: 20 },   // broad shade with scattered pools of sun (size in metres)
  gaps: 0.5,     // 0..1 sunlight let through tree crowns
  shafts: 0.6,   // brightness of all shafts
  beams: 1.5 | { intensity, spill: 0.15, hard: 0..1 },   // light that shafts throw on surfaces indoors (0 off); hard makes window-shaped slabs
  lamps: 0.8 | { intensity, reach, sat },           // scales every fixed lamp of the set
  glint: 1, sheen: 0.3,   // sparkle and sheen on metal (treasure)
  emit: 1,       // scales emissive surfaces such as windows
  adapt: false,  // see "Dark stone" below
  rays: 0.5, halo: 1, glow: 1, wet: 0.5,
  rim: 1.5 | { color, intensity }, fill: 1 | { color, intensity },   // character lighting
  charLight: 0.8,                                   // scales all light on characters
  rig: false | { tint, level, clean, lamps, under, key, flat },      // see "Dim moods"
  under: { color: '#ff5a18', intensity: 1.5, height: 12, y: -20, cover: true },   // light from below (lava)
  ember: 1 | false | { intensity, dir },            // red glow raking across rock faces
  pitGlow: 0.5,  // glow in the air over a distant pit
  wind: [x, z],  // metres per second-ish; length 1 is a breeze
  floor: 0,      // reference height for fog and grime
  shadow: { range: 12, far: 60, depth: 100 },
  gi: false | { box: [x0,y0,z0,x1,y1,z1], intensity: 1, occlusion: 0.6 },
  keep: true | ['fog', 'sun'],
}
```

When a scene picks a mood other than `def.light`, only `interior`, `wind`, `under`, `ember` and the sun's azimuth carry over from `def.env`, unless listed in `keep`. Put per-mood overrides in a variant's `env` or in `g.light(id, over, dur)`.

`g.light('sunset', {}, 20)` blends smoothly; the sun travels along an arc. For a continuous sunset chain `g.light('golden', {}, 10)` then `g.light('sunset', {}, 10)` then `g.light('moonlit', {}, 10)`.

Moods (`LIGHTS`): see `moods.js`.

### Dim moods

`lava`, `keep_dark`, `tower_room`, `lair`, `hearth`, `dungeon`, `bedchamber`, `windmill_night`, `cathedral`, `cathedral_dusk`, `moonlit` and `sunset` are lit for deep shade and pools of light. Leave `ambient`, `sun.intensity`, `exposure` and `key` unset in them unless the result needs adjusting.

- **Character rig.** Characters keep their own exposure, so faces read without glowing. `level` sets their brightness (1 is normal), `tint` the colour of their light and `clean` (0..1) how far scene light is pulled toward it. `lamps` and `under` scale what they take from lamps and from glow below, `key` is a soft key from the camera's side, `flat` holds back pale cloth. `rig: false` lights them like the set.
- **Dark stone.** `lava`, `keep_dark`, `tower_room` and `lair` measure the set's albedo at load and lift very dark surfaces, so a set built from near-black stone still reads. `adapt: false` turns that off for a set whose materials are already balanced; a number sets the albedo it aims for (default 0.08).
- **Pools.** Lamps reach less far, and in `lair` strong lamps hung high (100+, over 7 m up) throw a cone downward. Each shaft lights what it lands on and spills a little around it; `light: 0` on a shaft turns that off.
- **Pits.** On sets without terrain, floor colliders standing over the `under` height keep the glow off what stands on them, and walls beside those floors shut it out. `under: { ..., cover: false }` disables this.

Some moods rescale authored levels so that numbers written on the daylight scale still give their look. `balance: false` takes every number as written.

| mood | authored levels are multiplied by |
| --- | --- |
| `hearth`, `moonlit` | ambient × 0.5 |
| `lair` | ambient × 0.4 |
| `cathedral` | ambient × 0.55, fog × 0.6 |
| `cathedral_dusk` | ambient × 0.5, fog × 0.6, ambient colour pulled toward blue-violet |
| `lava` | ambient × 0.9, sun × 1.5, under × 0.6 |
| `keep_dark` | ambient × 0.9, sun × 1.4, key × 0.75, exposure × 0.9, ambient and fog colours pulled toward cool grey-blue |

## Lights and effects

```js
const l = R.addLight({ type: 'point'|'spot', pos, target, color, intensity, range, angle, penumbra,
                       flicker: 0..1, shadow, halo: 1, priority: 1, parent, dynamic });
l.intensity = 5; l.visible = false; l.position.set(...); l.remove();
R.flash(pos, color, intensity, dur, range);
const s = R.addShaft({ from, to | dir, length, r, r1, color, intensity: 1, noise: 0.5, box: false, aspect: 1, light: 1 });
s.set({ intensity: 0 }); s.remove();
R.addReflection(mesh, { strength, normal, distort, blur });   // planar; the most prominent one renders each frame
R.addProbe({ pos, color, intensity, radius });                 // extra bounce light
R.addProbe({ pos, capture: true, box | root | materials });    // local reflections
R.addHaze({ pos: Vector3, r });                                // heat shimmer, returns remove()
```

`addLight` returns a real `PointLight`/`SpotLight`. Any number may exist; the `R.q.lights` most important are lit each frame. One shadowed spot light is available on `high`. Fire effects from `fx.emit` bring their own light, so don't add a second one. `dynamic: true` marks moving lights, which `env.lamps` leaves alone.

Outdoors, a shaft without a fixed `color` opens a pool in the canopy shade where it lands.

## Materials

`R.material(id, o)` for every id in `MATERIALS`, plus `bark_red`, `bark_birch`, `bark_plane`, `lava_crust`. UVs are in metres (glTF convention, v down). Stock three.js primitives with untouched 0..1 UVs are re-projected in metres automatically.

| option | meaning |
| --- | --- |
| `color` / `tint` | multiplies the texture. `cloth`, `linen`, `velvet`, `silk` are neutral and take the colour directly |
| `scale` | size multiplier of the texture (2 = twice as large) |
| `rough`, `metal`, `bump` | mean roughness, metalness, normal strength |
| `wet`, `moss`, `wear`, `weather`, `imperfect`, `macro` | 0..1 |
| `sss`, `sssColor`, `trans` | subsurface amount, colour, back-lit transmission |
| `pom` | multiplier of the default relief (0 off). `depth` sets relief in metres. `carve: false` keeps outlines straight |
| `strata`, `strataScale` | layered rock on steep faces (on by default for `basalt` and `lava_crust`) |
| `ember` | 0..1 share of crater glow the surface catches |
| `facet` | 0..1 blend toward flat face normals, so smooth-shaded meshes with shared vertices still look chiselled |
| `emissive`, `glow` | emission; `glow` alone makes the albedo glow |
| `side: 'double'`, `opacity`, `vertexColors`, `finish: false` | |

In glTF name the material `lib_<id>` or `lib_<id>__<tag>` and put the same options in extras. Vertex colours multiply albedo.

### Parallax on custom materials

One convention: **height is white at the top of the relief and black at its floor, stored in the alpha channel of the base colour map**, or in the red channel of a separate map.

```js
material.userData.pom = { depth: 0.03 };                       // height in map alpha
material.userData.pom = { depth: 0.03, map: 'assets/swamp/wall_h.webp' };   // or a THREE.Texture
material.userData.pom = { depth: 0.03, map: tex, channel: 'g' };
```
In Blender extras use `pomDepth=0.03, pomMap='assets/<realm>/x_h.webp'` (or a JSON string in `pom`). A glTF displacement map is also accepted. Prefer a separate greyscale map for glTF, because glTF exporters may treat base-colour alpha as transparency. `depth` is in metres. Outlines are carved automatically on sharp convex box edges and on smooth curved forms.

### Surface finish

`R.surface(material, { finish: { kind, wear, weather, imperfect, sss, sssColor, moss, wet, macro }, pom })` or the same in `userData`. `finish: false` disables it. Kinds: `stone wood bark paint metal cloth velvet silk leather paper wax bone clay polish plaster ground leaf skin plain`. Custom glTF materials loaded through `R.model` get a gentle finish automatically. `userData.gfx = false` opts out of all shared lighting; `userData.rim = false` opts a character material out of rim light.

`R.shade(material, key, shader => {...}, uniforms, defines)` adds GLSL on top of the shared lighting. Available there: `gWP` (world position), `gSun`, `gSunCol`, `gAmb`, `gGnd`, `gWind`, `gNoise`, time in `gSun.w`, and the writable `gSss`, `gSssCol`, `gTrans`, `gWrap`, `gOcc`, `gSelf` (set before `<lights_fragment_begin>`).

## Bounce light and baking

A coarse irradiance volume is voxelised from the set at load and gives sky occlusion and one bounce of sun and lamp light. Screen-space bounce adds local colour bleed on `high`. Mark helpers that should not occlude with `obj.userData.noGi = true`.

Baked maps use the second UV set: `R.lightmap(material, path, intensity)` or extras `lightmap='assets/<realm>/x_lm.webp', lightmapIntensity=1` and `aoMap='assets/<realm>/x_ao.webp', aoIntensity=1` on the material.

`tests/shrek/gfx/bake.py` builds on `blendkit` and writes those extras for you:

```python
import bake
bake.vertex_ao(objs, distance=2.0)                    # cheapest: occlusion in COLOR_0
bake.ao_map(objs, 'assets/swamp/hut_ao.webp')
bake.lightmap(objs, 'assets/swamp/hut_lm.webp', lamps=[dict(pos=(0, 2, 0), color='#ffb060', intensity=20)],
              sun=dict(dir=(.4, .8, .3)), direct=False)   # direct=False when the same lamps shine at runtime
bake.export('assets/swamp/hut.glb', objs, preset='set')   # set prop hero far animated raw
```

## Post

`g.grade({ fade, flash, hurt, desat, blur, dream, glow, vignette, exposure, white, sepia })`. `exposure` is relative (−0.5 halves, +1 doubles). Depth of field follows the camera's `focus` and `blur`.

## Tiers and debugging

`min low medium high ultra`. `min` renders without post. `?set=look-stage` (and `&variant=room`) opens the look-development stage. `R.tune.on` switches single features. `R.stats()` reports `calls` and `tris` of the main pass, with `passes` (main, shadow, reflect, post) and `total` beside them.

`node tests/shrek/gfx/look.mjs shots.mjs` renders batches (`tests/shrek/gfx/sets.mjs` covers the story sets), `node tests/shrek/gfx/cost.mjs <set>` breaks down load time and draw cost, and `node --test tests/shrek/gfx/gfx.test.mjs` checks the pure logic.

Rebuild assets: `python3 tests/shrek/gfx/{materials,skies,noise}.py` (numpy, scipy, pillow, opencv) and `node tests/shrek/gfx/clouds.mjs` for the cloud panoramas.
