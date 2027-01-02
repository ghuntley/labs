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
  fit: 0.5 | false | { q: [8, 24, 80], lift: 0.3 }, // see "Exposure and grade"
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
  shotLight: 'soft' | false | { ... },              // see "Shot light"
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

When a scene picks a mood other than `def.light`, only `interior`, `wind`, `under`, `ember`, `shotLight` and the sun's azimuth carry over from `def.env`, unless listed in `keep`. Put per-mood overrides in a variant's `env` or in `g.light(id, over, dur)`.

`g.light('sunset', {}, 20)` blends smoothly; the sun travels along an arc. For a continuous sunset chain `g.light('golden', {}, 10)` then `g.light('sunset', {}, 10)` then `g.light('moonlit', {}, 10)`.

Moods (`LIGHTS`): see `moods.js`.

### Dim moods

`lava`, `keep_dark`, `tower_room`, `lair`, `hearth`, `dungeon`, `bedchamber`, `windmill_night`, `cathedral`, `cathedral_dusk`, `moonlit` and `sunset` are lit for deep shade and pools of light. Leave `ambient`, `sun.intensity`, `exposure` and `key` unset in them unless the result needs adjusting.

- **Character rig.** Outside staged shots characters keep a steadier exposure, so faces read without glowing. `level` sets their brightness (1 is normal), `tint` the colour of their light and `clean` (0..1) how far scene light is pulled toward it. `lamps` and `under` scale what they take from lamps and from glow below, `key` is a soft key from the direction of the scene's main light, `flat` holds back pale cloth. `level` also scales shot light. `rig: false` lights them like the set and turns shot light off unless `shotLight` is given.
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

## Exposure and grade

Each story mood knows how the film looks in the scenes that use it: the luma of its shadows, middle and highlights, the colour of its darker and brighter parts, and its saturation (`FILM` in `grade.js`). The renderer meters every frame and moves exposure, contrast, colour and saturation part of the way there, within limits. A set already lit like the film is barely touched, and one that is too bright or flat is brought closer. Cutscenes take the full correction. Play keeps 85% of it and never aims below a readable level.

- Close-ups and bursts of fire or magic lean on the correction usual for the mood, so a face or a blast of dragon fire does not drive the exposure.
- The same table (`FIT`) deepens the ratio of lit to unlit: less ambient and fog, a little more sun by day, stronger fires at night, a dimmer sky under a low sun. The people in frame are spared part of the correction, so faces hold steadier than the set around them.
- At night, fires nearby warm the side of every character turned to them, also outside staged shots.

```js
env: { fit: 0.5 }                          // half strength; false turns it off
env: { fit: { q: [8, 24, 80] } }           // aim for these display levels (0..255) at the 10th, 50th and 90th percentile
env: { fit: { lift: 0.5, ev: [-1, 0.5], tone: 0.5, tint: 0.3, vib: 0.5, vivid: 0.4, lo: [1.1, 0.8], hi: [1.2, 0.7] } }
g.cam.frame('fiona', 'close', { light: { grade: { ev: -0.5, contrast: 1.1, sat: 0.9, tint: '#ffe0c0', vignette: 0.1 } } });
```

`lift` shifts the aim in stops, `ev` limits the correction, `tone`, `tint` and `vib` set how far contrast, colour and saturation move. `lo` and `hi` are red/green and blue/green ratios, `vivid` the saturation aimed for. `keep` is the share spared on the people in frame, and `strength` inside the object scales it all. The other keys of `FIT` work too.

**Grading by hand.** An `env` or `g.light` override with a `grade: { ... }` object, or with `balance: false`, is taken as hand graded and gets no fit. Add `fit: 1` (or a share) to keep it. Because the fit answers what it measures, nudging `exposure` or `key` moves the picture less than before; prefer `fit: { lift }` or a per-shot `grade`.

A per-shot `grade` goes in any shot light description and leaves the shot's lighting automatic. `ev` is in stops, `contrast` and `sat` multiply, `tint` shifts colour at the same brightness, `vignette` adds, and `fit` (0..1 or `false`) scales the automatic correction for that shot.

`?gfx=nofit` or `R.tune.on.fit = false` switches the fit off. `min` renders without it. To refit: `node tests/shrek/gfx/survey.mjs shots.json out --hdr`, then `python3 tests/shrek/gfx/fit.py fit out`.

## Shot light

In staged shots the renderer lights whoever the shot is about. It turns the scene's own light down on them and gives them a key from the side, a controlled fill and one restrained rim. The side, angle and colour of the key come from the strongest light of the set nearby: the sun, a torch or hearth, or a window shaft indoors. At night fires lead and the moon rims. The key's level follows the light measured at that spot part of the way, so a face in shade sits darker than one in the sun. On `medium` and up the key casts its own soft shadow across the face. The set itself is left alone.

Up to three people in one shot are lit. Two who face each other are cross lit, each from the side they look toward. Donkey and Dragon are lit along their longer heads and necks. Without a description the rig works in close and medium shots and fades out in wide ones. It stays off behind the gameplay camera and on `min`.

```js
g.cam.frame('fiona', 'close', { light: 'soft' });
g.cam.shot({ from, at, subject: 'shrek', light: { preset: 'side', side: 'left', key: 1.2, from: [4, 2, -3] } });
g.cam.orbit('donkey', { light: false });
g.talk('supper', { light: 'candle' });                 // or `light` on a single line
g.cam.light({ ev: -0.5 });                             // the shot in progress
g.cam.light({ preset: 'three', fill: 0.2 }, undefined, true);   // the rest of the scene
env: { shotLight: { from: 'hearth', fill: 0.15 } }     // default for a set; also in g.light(id, { shotLight })
R.shotLight('back'); R.shotLight(null);                // from view code, until the scene ends
```

Layers apply in this order, each overriding the fields it names: the mood's defaults (`shotcfg.js`), `env.shotLight`, `R.shotLight()`, the scene's light, the shot's light. A description is `false` (off), `true` (on), a number (`strength`), a preset name or an object. A shot that gives its own description is lit at any distance.

Presets: `auto side back three front top under soft hard silhouette natural candle off`.

| field | meaning |
| --- | --- |
| `preset` | One of the presets to start from. `'auto'` returns to the mood's defaults. |
| `side` | `'left'` or `'right'` on screen. `'short'` lights the side of the face turned away, `'broad'` the near side. |
| `angle`, `elevation` | Degrees. `angle` 0 is from the lens, 90 from the side, 180 from behind. `elevation` is above the face. |
| `range` | `[min, max]` within which the set's light may move `angle`. |
| `key` | Level of the key. 1 is normal for the mood. |
| `fill` | Light on the shadow side as a share of the key. 0.15 is about 7:1, 0.3 is open daylight. |
| `rim` | Level of the rim. 1 is the restrained default, 0 none. |
| `color`, `fillColor`, `rimColor` | Colours. By default they come from the motivating light and the surroundings. |
| `from` | What motivates the key: a world point, a mark, an actor or the `id` of a light. |
| `ev` | Stops on the subject. |
| `strength` | 0..1 blend between the scene's light and the rig. |
| `soft`, `shadow`, `specular` | Softness of the key (1 normal), strength of its shadow (0..1 or `false`), highlight strength. |
| `reach` | How far the key carries down the body. 1 is normal. |
| `keep` | Share of the scene's own light left on the subject. `keepSun` and `keepAmbient` set parts of it. |
| `motivate`, `tint`, `follow` | 0..1: how far the set's lights steer the key, how much of their colour it takes, how far its level follows theirs. |
| `rimAngle`, `rimElevation`, `rimSide` | Rim placement. `rimSide` -1 is opposite the key, 1 the same side. |
| `subject`, `with`, `second`, `cross` | Who to light, others to light too, their share of the key (0 for none), and `cross: false` to keep one side for all. |
| `wide` | `true` keeps the rig at any distance. A number or `[full, none]` is the frame height, in head sizes, over which it fades (default `[9, 16]`). |
| `play` | Share kept behind the gameplay camera. Default 0. |
| `lock`, `track` | `lock: 'world'` holds the direction for the shot (orbits do by default). `track: true` keeps following the face, `false` ignores it. |
| `flicker`, `fade` | Fire flicker on the key (0..1), and seconds to ease changes within a shot. Cuts are instant. |
| `grade` | `{ ev, contrast, sat, tint, vignette, fit }` for the whole frame. See "Exposure and grade". |
| `zones` | `[{ box: [x0, y0, z0, x1, y1, z1], light: {...} }]` chosen by where the camera looks. |

Lights take part by themselves. On a light, `motivate: 2` doubles its pull, `motivate: false` (or `motive: false`) ignores it, and `keep: true` leaves it at full strength on lit subjects, as flashes and effect lights are.

`look.shotLight` in a set built with the swamp kit is read the same way when `env.shotLight` is absent, with its `level` and `color` translated.

`R.shotInfo` reports `{ on, strength, subject, with, side, angle, elevation, key, fill, rim, source, color, shadow, preset }`. `R.tune.on.shotLight = false` switches it off.

For character shaders: the key arrives through `RE_Direct` like any other light, so custom responses apply. `fig.tone` (linear `[r, g, b]` of the skin) lets the rig even out exposure between pale and dark faces; without it the rig reads the `cCol` and `cSurf` attributes. Keep `castShadow` on heads and hair. `mesh.userData.noShotShadow = true` leaves a mesh out of the key's shadow. In GLSL added to a character material, `gSw` is the rig's weight at this pixel.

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

## Temporal antialiasing and motion blur

On `high` and `ultra` the scene is drawn with a sub-pixel jitter and resolved over several frames, with motion vectors for moving, skinned, instanced and crowd meshes. When the governor lowers resolution the same pass upscales to full size. Lower tiers keep FXAA. History resets on cuts, sudden camera jumps and skipped frames.

- `R.q.taa` says whether the tier uses it. While it runs `R.taa` is `{ frame, phase, jitter, scale }`: `frame` 0..63, `phase` a 0..1 offset for per-pixel noise, `scale` the internal resolution. Otherwise `null`.
- `R.converge(frame, n)` gathers `n` frames (default `R.settleFrames`, 6) of one held moment. `T.still()` and `T.converge()` in capture call it. Call it from your own viewer before reading the canvas.
- Motion blur follows the same vectors and scales with `settings.motion`. `settings.motionBlur` and `settings.sharpen` scale each on its own.
- `?gfx=notaa`, `?gfx=nomblur`, `?gfx=upscale=0.67` (internal resolution) and `?gfx=taa` (also on `low` and `medium`) are for comparison. `R.setUpscale(k)` does the same at runtime.

**Coverage** for hair, fur, lashes and foliage. In fragment code of any standard material:

```glsl
#ifdef GFX
if (!gCoverage(alpha, 0.5, gl_FragCoord.xy)) discard;        // draw a share `alpha` of pixels; a cut at 0.5 without TAA
if (!gSoftCut(alpha, 0.4, 0.4, gl_FragCoord.xy)) discard;    // the same, ramped over 0.4 of alpha around the cut
float n = gDither(gl_FragCoord.xy);                          // per-frame noise 0..1
vec4 c = texture(map, uv, GFX_LODBIAS);                      // suggested texture bias
if (GFX_TAA) { ... }                                         // gTaa.x is the frame index
#else
if (alpha < 0.5) discard;
#endif
```

Keep the `#else` branch for viewers that run without the renderer. `alphaTest` edges are spread over frames by default; `material.userData.dither = 0.6` sets the width and `false` keeps a hard cut. `alphaHash` varies per frame too. Draw such coverage opaque with depth writes, so it gets motion vectors.

**Effects.** Pixels that particles and effects changed shed their history. Effects from `fx/` do this by themselves. `userData.reactive = true | false` on an object or material decides it for your own.

**Motion vectors.** `object.userData.velocity = false` opts out, `true` keeps following instances whose count changes. Geometry shaped in a vertex shader is followed through `customDepthMaterial`. For exact motion:

```js
mesh.userData.velocity = {
  pars: 'uniform float uPrevTime;', uniforms: { uPrevTime },
  prev: 'transformed = deform(position, uPrevTime);',   // where the vertex was a frame ago, in object space
  // history: 'uBones',   // a float DataTexture uniform; gvOldRig then holds last frame's copy
  // vertexShader: optional replacement ending in #include <project_vertex>
};
```

## Tiers and debugging

`min low medium high ultra`. `min` renders without post. `?set=look-stage` (and `&variant=room`) opens the look-development stage. `R.tune.on` switches single features. `R.stats()` reports `calls` and `tris` of the main pass, with `passes` (main, shadow, reflect, post) and `total` beside them.

`node tests/shrek/gfx/temporal.mjs` checks temporal antialiasing in a browser, `node tests/shrek/gfx/look.mjs shots.mjs` renders batches (`tests/shrek/gfx/sets.mjs` covers the story sets), `node tests/shrek/gfx/cost.mjs <set>` breaks down load time and draw cost, and `node --test tests/shrek/gfx/gfx.test.mjs` checks the pure logic.

Rebuild assets: `python3 tests/shrek/gfx/{materials,skies,noise}.py` (numpy, scipy, pillow, opencv) and `node tests/shrek/gfx/clouds.mjs` for the cloud panoramas.
