# gfx: renderer

`const R = await createRenderer(canvas, { quality, capture, settings })`

Everything in the contract works as specified. This file lists the details and the additions.

## Quick start

```js
R.beginSet({ id: 'hotel', look: 'interior', interior: true, bounds: [-3, 0, -4, 3, 3.2, 4] });
const floor = R.mesh(R.geo.plane(6, 8, { ground: true }), 'floorboards');
R.world.add(floor, R.box(1, 0.8, 0.5, 'woodDark', { pos: [0, 0.4, 0] }));
R.light({ pos: [0, 2.4, 0], color: 0xffc890, intensity: 10, range: 9, shadow: true });
R.light({ type: 'spot', pos: [0, 4, -9], through: [0, 1.7, -4], size: [1.2, 1.6], gobo: 'blinds', intensity: 300, range: 16, shadow: true });
R.decal('stain', [1, 2, -4], [0, 0, 1], 1.5);
await R.endSet();
R.render({ dt, time, focus: 4, aperture: 0, post: {} });
```

## Materials: `R.material(id, o)`

Returns a shared material at once; maps stream in. `await R.ready()` waits for them. `await R.preload(ids)` loads ahead.
Besides `MATERIALS`: `carpaint`, `skin`, `wax`, `matte`, `metal` (plain tintable metal), `window` (opaque dark glass).

| Option | Meaning |
| --- | --- |
| `color` | The colour the surface should have. Its average becomes this colour and the pattern is kept. |
| `tint` | Multiplies the surface colour instead. |
| `rough` | Mean roughness; variation in the map is kept. |
| `metal` | Metalness. |
| `scale` | Size of the pattern: 2 doubles it. Number or `[u, v]`. |
| `offset` | `[u, v]` shift in metres. |
| `wear`, `grime` | Multipliers on edge wear and on dirt and weathering. 1 is normal, 0 is clean. |
| `worn` | Colour uncovered by wear. |
| `wet` | 0..1 fixed wetness. Omit to follow the weather. |
| `emit`, `emitK` | Emission colour and strength. `emitTex` 0..1 lets the pattern modulate it. |
| `pom` | `false`, or relief depth in metres. |
| `clip` | `false` keeps relief from cutting the silhouette. |
| `sss`, `trans`, `sheen`, `coat`, `rim` | Scattering, translucency, cloth sheen, clear coat, rim light. |
| `bump` | Normal strength multiplier. |
| `seam` | Panel joints: `[w, h, width?]` in metres, a number, `true` or `false`. |
| `side` | three constant or `'double'`, `'back'`, `'front'`. |
| `opacity` | Transparency. For `glass`, how much body the pane has. |
| `proj` | `'box'` projects in object space, `'world'` in world space, `'uv'` insists on the mesh UVs. |
| `unique` | Return an unshared copy. |

UVs are in metres. Stock three primitives (`BoxGeometry`, `PlaneGeometry`, ...) given a library material are projected in metres automatically.

`R.glow(color, k, { map, opacity, additive, side, unique, fog })` is an unlit emissive material. Values above 1 bloom.

## Geometry

`R.box(w, h, d, mat, o)` → centred mesh. `o`: `bevel` (m or false), `pos`, `parent`, `base` (origin at the bottom), `color` (vertex multiplier), `ao`, `offset`, `skip` and `joined` (faces: `'top' 'bottom' 'left' 'right' 'front' 'back'`), `inside`, `cuts`, `shadow`.
On deep-relief materials a small bevel is drawn by the shader so that relief can break the silhouette. Geometry is shared between identical boxes; do not edit it in place.

`R.mesh(geometry, mat, o)` wraps any geometry with sensible shadow flags.

`R.geo` returns BufferGeometry:
- `box(w, h, d, o)`, `plane(w, h, { ground, edges, cuts })` (faces +Z, or +Y with `ground`)
- `cylinder(r, h, o)` or `cylinder(rTop, rBottom, h, o)`; `o.seg, open, base, inside`
- `lathe([[r, y], ...], { seg, arc })`, `sphere(r, o)`, `tube([[x,y,z], ...], r, { straight, closed })`
- `extrude(shape | [[x,y],...], depth, { holes, up, base })` along Z, or along +Y with `up`
- `merge([geo | [geo, transform, color] | { geo, pos, rot, yaw, scale, matrix, color } | mesh])`
- `place(geo, { pos, rot, yaw, scale })`, `prepare(geo, { uv: 'box' | 'keep' })`
- `builder()` → `{ add(mat, geo, transform, color), box(mat, w, h, d, x, y, z, o), build(parent) }`

`R.batch(root)` merges meshes with `userData.batch = true` (inherited by children) per material.

Attributes, all optional on your own geometry:
- `color` vec3 multiplier, default white.
- `edge` vec4: metres to convex edges toward -u, +u, -v, +v (1000 = none). Round bodies: `(-radius, 0, d0, d1)`.
- `surf` vec4: `(max relief m, clip 0/1, occlusion 0..1, 1)`. All zero means no edge data.

## Adopting: `R.adopt(obj, o)`, `await R.model(path, o)`

- glTF materials named `lib_<id>` or `lib_<id>__x` become library materials; extras are the options above. UVs not in metres are re-projected (`uv: 'keep' | 'box'` forces it). Materials named `glow*` become emissive.
- Other standard materials keep their maps. `userData.finish = { kind, wear, grime, sss, trans, sheen, rim, wet, fill }`. Kinds: `stone plaster paper wood polish paint floor glaze cloth tar roof ground metal gilt enamel leather chalk glass bark leaf alien car soft none`, plus `skin hair character`.
- `userData.pom = { depth, channel = 'b', map, invert }`: height in the blue channel of the normal map, or in `map`.
- `o`: the finish fields, `actor`, `contact` (true, false, radius or options), `shadow`, `dynamic`, `material` (id or `{ name: id }`).
- Skinned meshes and `actor: true` get rim light, a soft fill and a contact shadow, and are left out of bakes.
- Any lit three material added to the scene receives the renderer's lights even without `adopt`. `material.userData.gfx = false` opts out.
- `R.model` clones skinned hierarchies properly and sets `obj.animations`.

## Extending: `R.extend(material, key, fn, o)`

**Use the returned material.** A library material (or id) yields a new variant; your own `MeshStandardMaterial` is patched in place.

`fn(shader)` sees every standard `#include` of three's shader. Write `transformed` after `<begin_vertex>` and `objectNormal` after `<beginnormal_vertex>`. Change `diffuseColor`, `roughnessFactor`, `metalnessFactor`, `normal`, `totalEmissiveRadiance` after their chunks, and `reflectedLight` after `<lights_fragment_end>`.

Available in both stages: `uTime uWet uRain uNight uSunDir uSunCol uAmbCol uFogCol`. In the fragment stage: `gP` (world position), `gWN` (world normal), and before lighting `gAO`, `gRimK`, `gWetK`, `gFill`.

Shadows follow vertex changes automatically; `fn` then runs again with `shader.shadowPass = true`. Your own `customDepthMaterial` / `customDistanceMaterial` are left alone.
`o`: `{ shadow: false, shadowClip: true (carry discards into shadows), uniforms, cache, clone, kind, rim }`.
Extended meshes are skipped by the bake unless `userData.bake` is set.

## Sets and looks

`R.beginSet({ id, look, interior, bounds, env, lookOver })`. `env` is an environment name or `{ map, ground, wear, wet, ambient, exposure, bounce, haze, bake, probe, reflect, center, fogBase, shadowRange, autoFill, batch }`.
`R.endSet()` bakes occlusion, bounce light and (indoors) a reflection probe. `R.rebake()` repeats it. Mark moving things `userData.dynamic = true`.

`R.setLook(id, overrides, seconds)` returns a promise. Overrides are fields of `looks.js`, e.g. `fog fogCol fogH sun sunDir sunCol sunI amb gnd env envI exp exposure sat con bloom wet rain haze vol lamps rim fill sky`. `exposure` multiplies the look's own; `sunI` or `sunDir` also lets the key light into interiors. `sky: 'none'` hides the sky.

Grading a set: `ambient` (multiplier), `lamps`, `bounce`, `meter` (brightness exposure adapts toward; 0 fixes it), `tint shadow mid high` (linear [r, g, b]), `lampCast`/`lampCol` and `coolCast`/`coolCol` (draw warm and cool lamps toward a colour), `tame`, `olive`, `knee`, `skyMap skyI skyTint`. Environments and skies: `street square nightsky room dim club office bath lab under subway aquarium day golden dawn stars`.
`R.setWet(wet, rain)` overrides wetness; `null` releases it. `R.key` is the directional light.

## Lights

`R.light({ type, pos, target, dir, color, intensity, range, angle, penumbra, shadow, flicker, parent, priority })`.
Intensity is in three.js units: about 10 for a room lamp, 60 for a street lamp. `angle` is the half angle in radians.
`flicker`: 0..1 or `'fire' 'candle' 'neon' 'pulse'`.
Extras: `gobo` (`blinds window bars arch leaves fan spiral`), `slats`, `size: [w, h]`, `through` (point or distance where `size` applies), `haze`, `vol`, `bounce`, `near`, `on`, `cast: false` (keep the exact colour whatever the look).
The handle's `obj` is an Object3D; moving it or setting `obj.intensity`, `obj.color`, `obj.visible` works.
Shadowed lights are few (see `tuning.js`); the rest still shine without shadows.

`R.flash(pos, color, intensity, dur, range)`.
`R.shaft({ pos, dir | target, length, radius, radius0, size: [w, h], spread, color, intensity, shape, count, soft, parent })`. Shapes: `cone beam box` and the gobo names.
`R.lightAt(pos)` → `{ color, dir, ambient }` for effects.
`R.contact(obj, { radius, size, k, ground })`.

## Decals, mirrors, ripples

`R.decal(kind, pos, normal, size, { variant, seed, rot, opacity, color, emit, emitK, flip, parent })`. Added to `world` unless `parent: null`. `R.decals([...])` draws many at once.
`R.reflector(mesh, { mirror, strength, color, rough, normal, keep })`. One planar reflection is live at a time; wet streets get one automatically.
`R.ripple({ pos, radius, strength, kind: 'ripple' | 'wave' | 'spiral' | 'lens', dur, speed })` distorts the picture locally.

## Frame

`R.render({ dt, time, focus, aperture, cut, post })`. `focus` is metres, a point or an object. `aperture` 0 is off, about 0.3–1 is typical.
`post.warpAt` is `[u, v]` with v up, or a world point. `post.shake` adds a screen shake. `R.settings.shake / flash / motion` scale these; full-screen flashes are limited to three a second.

## For other shaders

`R.shared` holds the shared uniforms (`uTime uWet uRain uNight uWind uSunDir uSunCol uAmbCol uFogCol uFog uExposure uNoise`).
`R.glsl.lights` declares `gCell(viewPos)`, `gCellIds`, `gLight(i, P, L, d)`; assign `R.shared` into your uniforms to use it.
`R.tune` holds live tuning values and `R.tune.on` switches effects off for comparison.
