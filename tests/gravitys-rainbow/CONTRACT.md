# Gravity's Rainbow: module contract

A first-person adventure in three.js r188 on `WebGPURenderer` with TSL node materials. The same code runs on WebGPU and on the WebGL 2 fallback, so write no raw GLSL or WGSL-only paths without a fallback.

Game code: `games/gravitys-rainbow/js/`. Assets: `games/gravitys-rainbow/assets/`. Sources and tools: `tests/gravitys-rainbow/`.

## Conventions
- Metres, +y up. Characters and props face +z; yaw 0 faces +z, yaw π/2 faces +x (`obj.rotation.y = yaw`).
- Plain ES modules, relative imports, no build step, no network. Import three from `js/gfx/three.js` and TSL from `js/vendor/three.tsl.js`. Load files through `js/gfx/assets.js`.
- Assets are `.bin` (GLB or raw), `.webp`, `.mp3`. No `.json` assets; manifests are `.js` modules or live inside a GLB.
- Deterministic: advance only with `dt`, use seeded randomness. Everything disposes.
- Respect `engine.q` (tier) and `engine.comfort` (`shake`, `flash`, `motion`, 0..1). At most three flashes a second.
- Unknown ids must never throw: return a harmless stand-in.

## Ownership
| Owner | Runtime | Assets | Sources | Budget |
| --- | --- | --- | --- | --- |
| gfx | `js/gfx/`, `js/vendor/` | `assets/gfx/` | `art/pipe/`, `art/gfx/`, `tools/vendor.mjs` | 4 MB |
| cast | `js/cast/` | `assets/cast/` | `art/cast/` | 16 MB |
| props | `js/props/` | `assets/props/` | `art/props/` | 9 MB |
| fx | `js/fx/` | `assets/fx/` | `art/fx/` | 4 MB |
| set owner | `js/sets/data/<id>.js`, `js/sets/hooks/<id>*.js` | `assets/sets/<id>/` | `art/sets/<id>/` | 5 MB per set (7 MB for london, berlin, riviera) |
| audio | `js/audio/` | `assets/audio/` | `tests/gravitys-rainbow/audio/` | 8 MB |
| lead | everything else | | | |

Each owner keeps `CREDITS.md` in its asset folder and tests in `tests/gravitys-rainbow/art/<owner>/*.test.mjs` or `art/sets/<id>/*.test.mjs` (picked up by the lead's runner). Harness scenes go in `tests/gravitys-rainbow/harness/<owner>*.js`.

## Engine (`js/gfx/engine.js`)
`createEngine({canvas, tier, gfx: 'auto'|'webgpu'|'webgl', fixed, onLost})` → `engine`:
`renderer, backend ('webgpu'|'webgl'), scene, camera, q, fixed, time, comfort, services, set, fx, look`,
`resize(w,h,dpr), setTier(name), add(system)/remove(system)` (system = `{update(dt,t)}`), `loadSet(id,onProgress), useSet(set), setLook(look), frame(dt), capture(type,quality) → dataURL, stats(), dispose()`.

`engine.fx` holds TSL uniforms the game drives, each 0..1 unless noted: `suspect` (paranoia sight), `paranoia`, `fade` (to black), `flash`, `hurt`, `focus` (metres), `aperture` (depth of field strength), `exposure`.

Tiers in `js/gfx/quality.js`: `min low medium high ultra`. `min` must stay very cheap. Phones use `low`/`medium`: ≤150 draw calls, ≤400k triangles, ≤150 MB textures. `high`: ≤400 calls, ≤2M triangles.

## Sets (`js/gfx/set.js`)
`set = { id, root, meta, layout, shots, look, probes, env, sun, lights, tags, show(tag,on), attach(object3d,{offset}) → update(), update(dt,t), event(name,...args), dispose() }`.
`attach` lights a moving object from the baked probe volume; call the returned function when it moves. `set.probes.sample(v)` → `{sh: Float32Array(12), sun}`.
`js/sets/hooks/<id>.js` default-exports `async (engine, set) => ({update, event, dispose})`.

Layouts and required marks: `js/core/layouts.js`. A set may move marks and reshape `walk`/`block`/`patrols` through `layout` overrides, but every mark name must survive, every walkable mark must be reachable from every spawn, and items must be within 2 m of walkable floor. The script is in `tests/gravitys-rainbow/story/c*.txt`.

Story events sent to `set.event` and spawned through fx: `trail` (roof), `strike` (london), `octopus`/`octopusgone` (riviera), `plane`/`planegone` (sky), `costume` (berlin), `rainbow` (heath), `filmsnaps`/`blackout` (theatre), `gust` (visitation), `alarm` (tunnels).

## Cast (`js/cast/index.js`)
`install(engine)` → `{ ids, load(ids), create(id, {lod, seed}) → actor, crowd(desc) → {root, update, dispose}, update(dt), dispose() }`.
`actor = { id, root, height, place(x,y,z,yaw), play(clip,{loop,fade,speed}), move(metresPerSecond), lookAt(vec3|null), say({id, text, mood, duration, t0}) , stop(), mood(name,k), hold(object3d, 'left'|'right'), headPos(out), update(dt), dispose() }`.
`say` starts lip sync and acting for a line; `actor.seek?.(t)` may be called each frame with seconds into the line. `create` adds `root` to the scene and lights it with `engine.set.attach`. The game calls `actor.update(dt)`.
Ids: `slothrop pirate osbie bloat tantivy roger jessica pointsman eventyr dodson waxwing squali glimpf schnorp tchitch saure gustav zhlubb warden major`, plus `watcher` (man in dark coat and hat), `guard` (1945 sentry), `agent` (co-op player, tinted by `opts.color`), `rocketman` (Slothrop in cape and horned helmet).
Clips: `idle talk walk run sit sittalk listen point shrug laugh cower look` (look = scanning suspiciously) `sing argue smoke read`.

## Props (`js/props/index.js`)
`install(engine)` → `{ ids, load(ids), create(id, opts) → prop, update, dispose }`.
`prop = { id, root, parts: {name: Object3D}, play(clip,o), set(key,value), update(dt), dispose() }`. Origin at ground centre unless noted.
Ids: `octopus` (≈3 m span; clips idle swim reach grab; `set('reach', vec3)`), `crab`, `banana`, `pie`, `splat`, `balloon` (basket floor at origin, 1.6 m square inside, open top), `plane` (light 1940s spotter plane, ≈11 m span, origin at centre; `set('splat', 0..1)`), `cart` (rail cart, ≈1.6×2.4 m), `buffer` `beam` `crates` (ride obstacles; beam hangs at 1.3–2 m), `debris`, `bulb` (Byron, origin at centre, ≈0.5 m tall stylised-real; `set('glow',0..1)`, `set('talk',0..1)`), `socket`, `inspector`, `car` (black 1930s saloon), `rocket` (distant, abstract silhouette only), `fragment`, `ukulele`, `harmonica`, `phone`, `parcel`, `node` (co-op relay node; `set('on',0..1)`), `pin`, `projector`, `paper`.

## Effects (`js/fx/index.js`)
`install(engine)` → `{ names, spawn(name,{pos,dir,scale,color,target,duration,seed,range,angle,radius}) → {obj,set(k,v),stop(),done}, thread(a,b,{color,width}) → {set(a,b),cut(),stop()}, weather(kind,k), enter(set), clear(), update(dt), dispose() }`.
`enter(set)` starts the set's ambient effects from `set.meta.fx`.
Names: `trail strike dust debris smoke steam fire sparks embers splash spray custard explosion glow marker` (interactable glint) `clue` (suspect highlight) `cone` (watcher's view; `set('alert',0..1)`) `danger` (ground telegraph; `set('k',0..1)`) `searchlight` `arc` (electric) `pulse` `ghost` `rainbow` `film` `burner` `leaves` `notes` (song feedback) `pickup` `peer`.
Weather: `rain snow ash fog dust none`.

## Audio (`js/audio/index.js`)
`createAudio()` → `{ unlock(), ctx, out: {voice, music, sfx}, volume(bus,v), music(name,{fade}), intensity(k), ambience(set), sfx(name,{vol,pan,rate}), song(name) → {bpm, beats, start(), stop(), time()}, duck(on), suspend(), resume(), render(cues, seconds) → AudioBuffer }`.

## How the game drives these modules
The game's view lives in `js/view/`. Positions passed to fx are `THREE.Vector3`. Every call below must be safe even if unsupported.

### Engine
- `engine.frame(dt)` updates the set, then each system in `add` order, then draws. The game's own system is added first.
- `engine.loadSet(id)` disposes the previous set. The game disposes its actors, props and fx before loading another.
- `engine.stats()` → `{backend, tier, calls, tris, textures, geometries}` for one frame.
- For the `ride` set the game keeps the camera near the origin and expects the engine to tile the geometry: when `set.layout.ride` exists, `set.scroll(metres)` shifts the repeated tiles toward +z by that distance (wrapping every `ride.tile`), lights and probes included. The game's ride camera sits at about `(x, 1.5, 0)` looking toward -z.
- `engine.fx.fade` 1 is black. `engine.fx.aperture` 0 disables depth of field; ~0.5 in conversation.
- `engine.warm?.()` may be awaited after loading a set to compile shaders.
- Dynamic light for fx: `engine.light?.({pos, color, power, range})` → `{set(power, pos), stop()}` if supported.

### Sets
- `set.event(name, args, quiet)`: `args` is an array of strings, `quiet` is true when replaying after a reload (jump to the end state). Extra events: `take` ([mark]) when an item is taken, `lit` ([index, on]) in `grid`, `beat` ([lane]) during songs, `scene` ([sceneTitle]).
- A tag named after an item mark is hidden by the game when that item is taken.
- `set.meta.props`: `[{id, pos, yaw, scale}]` placed by the game through the props module. Do not place `octopus`, `plane`, `balloon`, `cart`, `bulb` this way; the game owns those.
- `set.meta.spawns.crowd`: `[{kind, count, area:[x0,z0,x1,z1] | paths:[[[x,z],...]], seed}]`, passed to `cast.crowd`. `spawns.seats`: `[[x,y,z,yaw], ...]`.
- `set.meta.extra`: `indoors: [[x0,y0,z0,x1,y1,z1]]`, `tank: {pos, scale}`, `cams: {sceneTitle: {pos, at, fov}}` optional establishing shots, `sit: [mark names]` where a chair stands and the cast member should sit, `floor: 'wood'|'stone'|'dirt'|'grass'|'metal'|'sand'` or `floors: [[x0,z0,x1,z1,kind]]` for footsteps.
- Fixed cameras: `grid` looks from about (0, 5, 16) toward (0, 4.5, -2); override with `extra.cams.grid`. `visitation` grid task looks down on mark `grid` from the +z side; the game draws a 2.5 × 1.8 m overlay there.

### Cast
- `await cast.load(ids)` before `create`. `create` is synchronous.
- The game calls `actor.place` every frame for moving actors and `actor.move(speed)`; `move(0)` returns to the current clip. `play` with the same clip again is a no-op.
- `say({id, text, mood, duration})`; `id` is the voice id (`v` in the story). `seek(t)` is called every frame while the line plays.
- `lookAt(vec3)` turns head and eyes; the game also turns the body toward the player in conversation.
- Crowd `desc.seats` may carry `spawns.seats`.

### Props
- `await props.load(ids)`; `create` is synchronous and adds `root` to the scene. `opts.scale` multiplies size. The game moves `root` and calls `prop.update(dt)`.
- `octopus`: clips `idle swim reach grab`; `set('warn', 0..1)` rears up before a lunge; `set('reach', vec3|null)` world target.
- `plane`: nose toward +z; `set('bank', -1..1)`.
- `balloon`: basket floor at origin, interior at least 1.6 m square, rim at 1.05 m; `set('burn', 0..1)`; `parts.burner` where the flame goes.
- `cart`: forward is +z, deck at about 0.5 m; the rider's eye is 1.5 m above the rails.
- `buffer`, `crates`: fill one 3 m lane, about 2.2 m wide. `beam`: spans all three lanes (10 m along x), underside at 1.3 m. `debris`: a falling chunk about 1 m across.
- `bulb`, `pie`, `crab`, `banana`, `fragment`, `pin`, `splat`: origin at centre. `socket`: origin where the bulb sits. `inspector`: origin at centre, about 0.8 m.
- `parcel` about 0.4 m. `node` about 1 m tall on the ground. `paper` (a loose sheet, ~0.3 m, origin at centre) is also wanted.

### Effects
- One-shot effects end by themselves (`done` true). Persistent ones (`trail smoke steam fire embers glow marker clue cone danger searchlight arc ghost rainbow film burner peer leaves`) run until `stop()`.
- `set('pos', vec3)` moves any persistent effect; `set('dir', vec3)` turns it.
- `cone`: `pos` at the watcher's feet, `dir` horizontal, `range` metres, `angle` half-angle radians, `set('alert', 0..1)`.
- `danger`: `pos` on the ground, `radius` metres, `set('k', 0..1)` fills toward impact.
- `searchlight`: `pos` is the lit spot on the ground, `radius`, `set('k', 0..1)`.
- `marker`, `clue`: `set('focus', 0..1)`. `clue` must stay vivid under the suspect look.
- `arc`: from `pos` to `target`. `ghost`: `set('k', 0..1)` strength. `peer`: tinted ring under another player, `color`.
- `trail`: `pos` is the far point in the sky the trail climbs toward. `strike`: `pos` on the far ground. `rainbow`: `pos` is the centre of the arc far away. `film`: `pos` projector, `target` screen; `set('burn', 0..1)`.
- `thread(a, b, {color, width, slack})`: `set(a, b)` moves the ends, `cut()` snaps and removes it.
- `clear()` removes everything, including weather.
