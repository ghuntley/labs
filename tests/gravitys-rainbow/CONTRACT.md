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
Ids: `octopus` (≈3 m span; clips idle swim reach grab; `set('reach', vec3)`), `crab`, `banana`, `pie`, `splat`, `balloon` (basket floor at origin, 1.6 m square inside, open top), `plane` (light 1940s spotter plane, ≈11 m span, origin at centre; `set('splat', 0..1)`), `cart` (rail cart, ≈1.6×2.4 m), `buffer` `beam` `crates` (ride obstacles; beam hangs at 1.3–2 m), `debris`, `bulb` (Byron, origin at centre, ≈0.5 m tall stylised-real; `set('glow',0..1)`, `set('talk',0..1)`), `socket`, `inspector`, `car` (black 1930s saloon), `rocket` (distant, abstract silhouette only), `fragment`, `ukulele`, `harmonica`, `phone`, `parcel`, `node` (co-op relay node; `set('on',0..1)`), `pin`, `projector`.

## Effects (`js/fx/index.js`)
`install(engine)` → `{ names, spawn(name,{pos,dir,scale,color,target,duration,seed}) → {obj,set(k,v),stop(),done}, thread(a,b,{color,width}) → {set(a,b),cut(),stop()}, weather(kind,k), enter(set), clear(), update(dt), dispose() }`.
`enter(set)` starts the set's ambient effects from `set.meta.fx`.
Names: `trail strike dust debris smoke steam fire sparks embers splash spray custard explosion glow marker` (interactable glint) `clue` (suspect highlight) `cone` (watcher's view; `set('alert',0..1)`) `danger` (ground telegraph; `set('k',0..1)`) `searchlight` `arc` (electric) `pulse` `ghost` `rainbow` `film` `burner` `leaves` `notes` (song feedback) `pickup` `peer`.
Weather: `rain snow ash fog dust none`.

## Audio (`js/audio/index.js`)
`createAudio()` → `{ unlock(), ctx, out: {voice, music, sfx}, volume(bus,v), music(name,{fade}), intensity(k), ambience(set), sfx(name,{vol,pan,rate}), song(name) → {bpm, beats, start(), stop(), time()}, duck(on), suspend(), resume(), render(cues, seconds) → AudioBuffer }`.
