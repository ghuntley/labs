# gfx: renderer

`createRenderer(canvas, { tier, capture, assets, settings })` returns `R`. Everything in the original placeholder contract still works.

## Quick start in a set view

```js
export async function build({ R, THREE, root }) {
  root.add(await R.loadModel('assets/quest/hall.glb'));
  const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20), R.material('flagstone', { wear: 0.6, grime: 0.4 }));
  floor.receiveShadow = true; root.add(floor);
  R.addLight({ pos: [3, 2.5, 0], color: '#ff9a48', intensity: 14, range: 10, flicker: 'fire' });
  R.addVolume({ type: 'shaft', pos: [6, 7, -4], to: [2, 0, 0], radius: 1.2 });
  return {};
}
```

## Materials: `R.material(id, opts)`

Every id in `MATERIALS` has a scanned or authored PBR surface. Results are cached and shared; pass `unique: true` for a private copy. Textures stream in, and `R.endSet` waits for them. `await R.loadMaterials([...ids])` preloads.

| Option | Meaning |
| --- | --- |
| `tint` | **Recolours** the surface so its average colour becomes `tint`, keeping the texture's detail. `'#3a6a9a'` on `velvet` gives blue velvet. Patterned surfaces (`tapestry`, `stained_glass`, `books`) multiply instead. `mul` is a plain multiplier. |
| `rough`, `metal` | Absolute roughness and metalness, 0..1. |
| `scale` | Texture size multiplier. 2 makes stones twice as large. |
| `wear`, `grime`, `wet`, `moss` | 0..1. Edge wear, dirt and streaks, wetness with puddles, moss in joints and on top faces. Unset values follow the look. |
| `pom` | Relief depth in metres, or `true`/`false`. `carve: false` keeps outlines straight. |
| `sss`, `sheen`, `coat`, `rim`, `normal` | Subsurface scattering, cloth sheen, clear coat, rim light, normal strength. |
| `emit`, `emitK` | Glow colour and strength. On `emissive`, `stained_glass` and `window`, `emitK` scales the built-in glow. |
| `double`, `opacity`, `wind` | Two-sided, transparency, sway amount. |
| `uv` | `'auto'` (default), `'mesh'` or `'box'`. |

UVs are in metres with +V up. three.js primitives with 0..1 UVs are box projected automatically when their density is far from 1 per metre. Meshes present when the set finishes loading get silhouette carving and edge wear; call `R.prepare(obj)` for meshes added later.

Added ids: `wood_fine` (polished furniture), `wood_light`, `wood_panel`, `bark_birch`, `autumn_leaves`, `stone_trim` (pale ashlar), `terracotta`, `gingham`, `books` (spines), `window` (leaded panes that glow at night), `ash`, `snow`. Surface names such as `stone`, `wood`, `metal` and `carpet` map to sensible defaults.

## Custom materials: `R.shade(mat, opts)`

Brings any `MeshStandardMaterial` or `MeshPhysicalMaterial` into the shared lighting. An existing `onBeforeCompile` keeps working, and `mat.clone()` keeps the shading. Standard materials that were never shaded are adopted automatically (opt out with `mat.userData.noShade = true`).

- `kind`: `skin cloth fur hair foliage food wax eye metal stone wood ground character`. Each sets rim, subsurface, sheen and character fill.
- Overrides: `sss`, `sssColor`, `thin` (back-lit translucency), `rim`, `sheen`, `fill` (soft camera-side key for faces), `coat`, `wear`, `grime`, `moss`, `wet`.
- `wind`: sway in metres-ish units; `windHeight` ramps it from the object's base.
- `pom`: depth in metres, with height in the blue channel of `normalMap`.
- Character fill and the stronger rim switch on automatically for materials used on figures. Force it with `character: true|false`.
- Calling `R.shade` again on the same material updates its values, for example `R.shade(mat, { kind: 'skin', wet: 1 })`.
- `mat.u.uHit.value.set(r, g, b, a)`: positive `a` flashes the surface, negative `a` adds an aura on the silhouette.

## Models: `R.loadModel(path, { shadow, tint, materials, shade })`

Materials named `lib_<id>[__tag]` use the library, with glTF extras as options. Vertex colours on `lib_` meshes multiply the surface colour (`vcol: 0` in extras ignores them). Others go through `R.shade`. Nodes `col_*` are hidden and extras `noshadow` skip shadows. `materials: { id: opts }` overrides per model. Use `tests/shrek-the-third/gfx/s3blend.py` to export from Blender.

## Looks: `R.setLook(id, over, seconds)` and `def.env`

All 31 looks in `LOOKS` are defined in `looks.js`. `def.env` and the `over` argument of `g.look(id, over, dur)` accept:

| Key | Value |
| --- | --- |
| `interior` | Indoor looks are interiors already. An outdoor look (say `night`) used in a set marked `interior` keeps its sky. `false` turns an indoor look's backdrop off. |
| `sun` | `false` or `{ dir:[x,y,z]` (toward the sun) or `el, az` in degrees, `color, intensity, shadow` (0..1 or false), `shadowRange, disc }` |
| `sky` | `'#rrggbb'` flat colour, `false`, a probe name, or `{ zenith, horizon, ground, glow, glowK, intensity, clouds, cloudLit, cloudDark, stars, moon, disc, discSize, probe, visible }` |
| `fog` | density number, `false`, or `{ color, density, falloff, height, max, sun, start }` |
| `ambient` | number or `{ intensity, color, ground }` |
| `wind` | strength number (1 is a breeze, 3 a storm), `[x, z]` vector, or `{ strength, dir }` |
| `rim` | number or `{ intensity, color }` |
| `grade` | `{ exposure, bloom, saturation, contrast, vignette, grain, shadows:[r,g,b], highlights:[r,g,b], lift, gain }` (also accepted at top level) |
| weather and mood | `wet wind clouds stars lightning waves volumetrics rays bounce fill lamps lampGlow windows dream sepia soft ao gi contact cloudShadow` |
| ageing | `age moss dust soot` (0..1) applied to every library surface |
| `autumn` / `leaf` | 0..1 autumn shift, or an `[r,g,b]` multiplier for foliage |
| `lights`, `volumes` | arrays passed to `addLight` and `addVolume` |
| `probe` | HDRI used for lighting: `day golden dawn overcast night storm hall chapel hearth tavern crypt theatre studio` |
| `shadowRange`, `near`, `far`, `groundY` | numbers |

Indoor looks let part of the key light through ceilings (`sun.shadow` 0.6) so closed rooms keep their form. Set `sun: { shadow: 1 }` when real window openings should shape the light.

## Lights

`R.addLight({ type:'point'|'spot', pos, target, color, intensity, range, angle, decay, flicker, priority, follow, offset, beam, glow })`

Units and falloff match three.js `PointLight`/`SpotLight` (decay 2). Defaults: intensity 15, range 12 for points; 20, 15 and angle 0.6 for spots. `flicker`: `true`, a number, `'fire'`, `'candle'`, `'pulse'` or `'magic'`. `follow` is an Object3D or actor. `beam: true` (or a strength) adds a visible cone to a spot. The nearest lights get real slots (2 to 14 by tier).

The handle has `position`, `color`, `intensity`, `distance`, `target.position`, `visible`, `set(opts)` and `remove()`.

`R.flashLight(pos, color, intensity, range, life)` or `R.flashLight({ pos, color, intensity, range, life })`.

## Volumes

`R.addVolume({ type, pos, to | dir, length, radius, radius0, angle, size, color, intensity })` → `{ object, intensity, set(o), remove() }`.
Types: `shaft` (sunbeam), `beam`/`cone`/`spot`, `fog` (a bank filling `size`), `glow`.

## Water and mirrors

`R.addWater({ kind:'sea'|'pond'|'swamp'|'river'|'fountain', y, pos, size:[w,d] | radius, round, yaw, waves, color, shallow, flow:[x,z], foam, ripple, scum, opacity, reflect, ground, geometry })`
→ `{ object, heightAt(x, z), set(o), remove() }`. A `sea` without `size` reaches the horizon. With `def.terrain` (or `ground(x, z)`) shores get depth colour and foam. `R.waterAt(x, z)` returns the surface height or null.

`R.addReflector({ pos, size:[w,h], yaw | normal, round, tint, strength })` makes a mirror. `R.addReflector({ object, strength: 0.4, floor: true })` lays reflections over an existing floor. Below `medium` mirrors fall back to a polished material.

## Frame and quality

Tiers `min low medium high ultra` and `auto`. `R.q` keeps every original field. Resolution adapts to hold frame rate. `R.onTier(fn)` reports changes. `R.stats()` gives draw calls and triangles including shadow passes.

`R.render` draws every `POST` channel. The shell draws the letterbox for `bars`; the renderer adds a slight cinematic vignette with it.

Shared state for custom shaders: `R.uniforms` (`uTime uWind uSunD uSunC uAmb uFogC ...`), `R.fogUniforms()`, `R.glsl.FOG`, `R.sunDir`, `R.look`, `R.wind`. `R.track(promise)` makes loading wait; `await R.ready()`.

## Rebuilding

`python3 tests/shrek-the-third/gfx/textures.py` rebuilds textures and probes (needs numpy, scipy, pillow).
`node --test tests/shrek-the-third/gfx/*.test.mjs` runs the unit tests. `node tests/shrek-the-third/gfx/shoot.mjs tests/shrek-the-third/gfx/scenes.mjs all` renders the test scenes.
