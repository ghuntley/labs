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
  sky: { zenith, horizon, glow, clouds: 0..1, cloudColor, cloudShade, cirrus, stars, moon, moonSize, sun, intensity, cloudSea },
  background: color,                                // flat backdrop instead of sky
  hdri: 'forest', hdriMix: 0.8, hdriRot: 0,         // see HDRIS in gfx/sky.js
  exposure, sat, contrast, bloom, vignette,         // or inside grade: { ..., lift: [r,g,b], gain: [r,g,b], tint }
  vol: 1,        // volumetric sun light through the shadow map
  dapple: 0.5,   // broken canopy light even without real trees overhead
  rays: 0.5, halo: 1, glow: 1, wet: 0.5,
  rim: 1.5 | { color, intensity }, fill: 1 | { color, intensity },   // character lighting
  under: { color: '#ff5a18', intensity: 1.5, height: 12, y: -20 },   // light from below (lava)
  wind: [x, z],  // metres per second-ish; length 1 is a breeze
  floor: 0,      // reference height for fog and grime
  shadow: { range: 12, far: 60, depth: 100 },
  gi: false | { box: [x0,y0,z0,x1,y1,z1], intensity: 1, occlusion: 0.6 },
  keep: true | ['fog', 'sun'],
}
```

When a scene picks a mood other than `def.light`, only `interior`, `wind`, `under` and the sun's azimuth carry over from `def.env`, unless listed in `keep`. Put per-mood overrides in a variant's `env` or in `g.light(id, over, dur)`.

`g.light('sunset', {}, 20)` blends smoothly; the sun travels along an arc. For a continuous sunset chain `g.light('golden', {}, 10)` then `g.light('sunset', {}, 10)` then `g.light('moonlit', {}, 10)`.

Moods (`LIGHTS`): see `moods.js`.

## Lights and effects

```js
const l = R.addLight({ type: 'point'|'spot', pos, target, color, intensity, range, angle, penumbra,
                       flicker: 0..1, shadow, halo: 1, priority: 1, parent, dynamic });
l.intensity = 5; l.visible = false; l.position.set(...); l.remove();
R.flash(pos, color, intensity, dur, range);
const s = R.addShaft({ from, to | dir, length, r, r1, color, intensity: 1, noise: 0.5, box: false, aspect: 1 });
s.set({ intensity: 0 }); s.remove();
R.addReflection(mesh, { strength, normal, distort, blur });   // planar; the most prominent one renders each frame
R.addProbe({ pos, color, intensity, radius });                 // extra bounce light
R.addProbe({ pos, capture: true, box | root | materials });    // local reflections
R.addHaze({ pos: Vector3, r });                                // heat shimmer, returns remove()
```

`addLight` returns a real `PointLight`/`SpotLight`. Any number may exist; the `R.q.lights` most important are lit each frame. One shadowed spot light is available on `high`. Fire effects from `fx.emit` bring their own light, so don't add a second one.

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

Baked lightmaps: `R.lightmap(material, path, intensity)` or extras `lightmap='assets/<realm>/x_lm.webp', lightmapIntensity=1` on the material (second UV set). `tests/shrek/gfx/bake.py` extends `blendkit` with AO and lightmap baking and export presets.

## Post

`g.grade({ fade, flash, hurt, desat, blur, dream, glow, vignette, exposure, white, sepia })`. `exposure` is relative (−0.5 halves, +1 doubles). Depth of field follows the camera's `focus` and `blur`.

## Tiers and debugging

`min low medium high ultra`. `min` renders without post. `?set=look-stage` (and `&variant=room`) opens the look-development stage. `R.tune.on` switches single features. `node tests/shrek/gfx/look.mjs shots.mjs` renders batches.

Rebuild assets: `python3 tests/shrek/gfx/{materials,skies,noise}.py` (numpy, scipy, pillow, opencv).
