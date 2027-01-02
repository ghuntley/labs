# book-kit contract

Shared rendering kit for the book games. This file fixes the seams between modules. Each module documents its own API in `runtime/<module>/README.md`. Owners may add to these interfaces. Changing or removing something here needs the lead's agreement.

## Layout

```
tests/book-kit/
  CONTRACT.md  README.md
  runtime/            shipped code. three.js, three.gl.js, three.gpu.js, tsl.js, vendor/
    core/             engine, assets, pack, quality, lighting, rig, figure, util   (owner: render; rig and figure: cast)
    <module>/         index.js, gl/ and gpu/ for backend code, README.md
  py/                 kitpack.py, kitrig.py and <module>/ offline tools
  tools/              setup.sh, install.mjs, shoot.mjs, <module>/
  harness/            index.html and one demo per module: harness/<module>*.js
  assets/<module>/    small sample assets committed for tests (keep under 3 MB per module)
  test/<module>.test.mjs
```

Modules: `render webgpu surface light build nature cast attire face anim beasts fx`. `studio` lives in `tools/studio/`.

Installed in a game by `tools/install.mjs`: code in `games/<slug>/js/kit/`, assets in `games/<slug>/assets/kit/<module>/`.

## Rules for runtime code

- Plain ES modules, relative imports only, no build step, no network outside the site, no `eval`.
- Backend-neutral code imports `../three.js`. Only `gl/` files import `three.gl.js`; only `gpu/` files import `three.gpu.js` and `tsl.js`. A game installed without `--gpu` has no `gpu/` or `webgpu/` files, so load them with a literal `import('./gpu/index.js')` guarded by `engine.backend === 'gpu'`.
- Each module's `index.js` exports `async function install(engine, options)`. It registers material families and services and returns the module's API object, also stored at `engine.services.<module>`.
- Dependencies point one way: `core` <- `render`/`webgpu` <- `surface` <- `light` <- `build`, `nature`, `fx`, `cast` <- `anim`, `face`, `attire` <- `beasts`. Reach sideways through `engine.services.x?.` and tolerate its absence.
- Deterministic under `engine.fixedStep`: use `engine.random` or a seeded `rng`, advance only with `dt`, never read the wall clock.
- Everything created can be disposed. Respect `engine.q` and implement `setTier`. Respect `engine.comfort` (`shake`, `flash`, `motion`, each 0..1). At most three flashes a second.
- Assets are `.bin` (kit pack, or another encoding wrapped in or beside one) and `.webp`. No `.json` assets; put manifests in a pack header or a `.js` module.
- WebGL2 limits: at most 16 fragment samplers. No NaNs: guard `pow`, `normalize`, division.
- Tunable numbers live in `runtime/<module>/tuning.js` with units in their names.

## Conventions

Metres, +y up, right-handed. Characters and creatures face +z with their left at +x. UVs follow glTF (origin top left). Colours in APIs are linear RGB arrays unless named `hex`. Light units are three.js units (see `core/lighting.js`): irradiance E, outgoing radiance = albedo * E / PI.

## Engine and backends

`core/engine.js` is the hub. `createEngine()` gives a full engine that owns the frame. `attachEngine({renderer, scene, camera, tier})` embeds modules in a host's `WebGLRenderer`.

- `engine.backend` is `'gl'` or `'gpu'`. `engine.renderer`, `scene`, `camera`, `q`, `env`, `time`, `comfort`.
- `registerMaterial(backend, family, (params, engine) => Material)` and `engine.material(family, params)`. Families degrade to `'standard'`, so params always include usable `color`, `map`, `normalMap`, `roughness`, `metalness`.
- Per-object dynamic values go through methods the family puts on `material.userData.kit`, for example `kit.set(name, value)`, `kit.setLight(sample)`. Callers never touch `material.uniforms`.
- `engine.add({update, beforeRender, setTier, dispose})` registers a system.
- `engine.lightAt(position, out)` returns the light sample for a moving object.
- `engine.impl` is the backend. Expected, all optional for callers: `resize`, `render`, `setTier`, `flash`, `capture(type) -> dataURL`, `setEnvironment(desc)`, `setLook(desc)`, `addLight(desc) -> handle`, `stats()`, `dispose`.
- In embedded mode the host renders. Modules must look right with only the host's three.js lights and `scene.environment`, and better when given `engine.lightAt`.

Families expected: `standard`, `surface`, `terrain`, `foliage`, `glass`, `water`, `skin`, `eye`, `hair`, `cloth`, `creature`, `particle`, `unlit`, `hologram`, `shield`, `emissive`.

## Geometry pack (static meshes)

One agreed layout so build, nature, beasts, light and surface interchange meshes. `light` owns the encoder and decoder (`py/kitgeo.py`, `runtime/core/geo.js`) and publishes them first. Until then, and as the interchange form, use:

```
meta:   { kind:'mesh', v:1, groups:[{ start, count, material:'<surface id or family>', params:{} }], lods:[[start,count],...], bounds:[x0,y0,z0,x1,y1,z1], sockets:{name:[x,y,z]} }
arrays: pos f32x3, nrm f32x3, uv f32x2, idx u32, optional uv1 f32x2 (lightmap), col u8x4, tan f32x4,
        mask u8x4 (r edge wear, g cavity/dirt, b wetness or moss, a occlusion), joints u8x4, weights u8x4
```

`core/geo.js` will expose `loadGeometry(pack) -> BufferGeometry` and hide compression.

## Surfaces

`engine.services.surface`:
- `await load(ids)`, `material(id, overrides) -> Material`, `info(id) -> { sizeM, avg, rough, metal, depthM, tags }`, `list(tag)`.
- Ids are lowercase like `brick_red`, `concrete_worn`, `hull_panel`. Overrides: `tint`, `scale`, `wear`, `dirt`, `wet`, `snow`, `moss`, `rough`, `emissive`, `triplanar`.
- Offline, `py/surface` resolves an id to texture files and physical size.

## Light and sets

`engine.services.light`:
- `await loadSet(id, { variant }) -> { root, marks, lights, colliders, dispose }`. Loading a set installs `engine.light`.
- `sample(pos, out)` fills a light sample. `attach(object)` keeps a loose object lit.
- Offline: `py/light` bakes a scene description (meshes with materials, lights, sun, sky) into a set. A browser-side capturer exports a host game's static scene into that same description.

## Characters

`core/rig.js` fixes bone names, hierarchy, visemes, expression shapes and moods. `core/figure.js` fixes the update order. `cast` owns both files and may extend them.

- `cast`: `await load(ids)`, `create(id, { lod, seed }) -> Figure`, `crowd(...)`, `trim(keep)`. Applies `figure.face`, `figure.gaze` and `figure.light` to the meshes. Offline, builds a figure from a recipe and calls hooks from `attire` for garments and hair.
- `attire`: garments, hair, grooms and accessories, their materials (`hair`, `cloth`), and secondary motion in the `post` stage.
- `anim`: `animator(figure, opts) -> { play, move, act, lookAt, reach, hold, ... }` in the `anim` and `post` stages. `follow(figure, hostSkeletonMap)` drives the pose from a host skeleton, with a blend weight per body region so kit animation and host poses mix.
- `face`: `performer(figure) -> { say(lineId, { t, mood }), listen(lineId), setMood(mood, k), lookAt(v), stop() }` in the `face` stage. Offline, turns `[{id, audio, text, direction}]` into lip and mood tracks.
- Minors: every figure under 18 has `figure.meta.minor === true` (and `meta.age`). Their torso, pelvis and upper legs are always covered by opaque, modest clothing that no API call, recipe or missing module can remove. No romantic or suggestive content for them in any module.
- `figure.intent` carries `{ mood, energy, speaking, listening, gesture, beat }` from face to anim.

## Other services

- `fx`: `spawn(name, { pos, dir, scale, color, ... }) -> handle`, `attach(name, object3d)`, `weather(kind, k)`, `clear()`.
- `nature`: `sky(desc)`, `terrain(desc)`, `scatter(desc)`, `water(desc)`, `planet(desc)`.
- `build`: `await prop(id) -> Object3D`, `instance(id, matrices)`, `dress(desc)`.
- `beasts`: `await create(id) -> { root, play(name), move(speed), lookAt(v), update(dt), hit(), dispose() }`.

## Budgets

See `core/quality.js`. Per game, added assets should be about 40 MB and never over 60 MB. Guides for one game: cast 12 MB, animation 2 MB, lips 1 MB, surfaces 10 MB, sets and bakes 12 MB, props, nature and creatures 8 MB, fx 2 MB.
