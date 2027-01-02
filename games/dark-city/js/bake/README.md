# Baked light

Light for the sets is path traced offline and read back at load. The stage creates one baker with
`createBaker(R)` and hands it to the renderer as `R.baker`. Sets need no changes to receive it.

## What is baked

- **Probes.** A grid of directional (L1) irradiance probes over the part of the set that is played in. Probes are
  moved out of walls, only space connected to where people stand is kept, and smoothing never crosses a wall.
  Figures and moving things read these.
- **Surfaces.** A finer cache on static surfaces: directional irradiance, occlusion and bent normals. It is
  addressed by world position and normal, so there are no lightmap UVs and merged, instanced or re-tessellated
  geometry still finds it. A surface with no entry reads the probes.
- **Lamp visibility.** Soft shadows for up to eight lamps at any point (four on surfaces). Lamps that never meet
  share a channel. The renderer multiplies each lamp by its visibility, so highlights stay live.
- **Switched lamps.** Lamps that change during play are traced in groups of their own. Each group follows the
  brightness and colour of its live lamps.
- **Changing rooms.** A room that rebuilds itself has two bakes, blended by the value of a thing in the game.

## Using it

```js
R.baker.sample(pos, normal?)   // { E: [r,g,b], dir: [x,y,z], strength, ao, key: { dir, color, lamp } | null } or null
R.baker.visible(lamp, pos)     // 0..1 visibility of a lamp (an entry of R.lights.list or its handle)
R.baker.active                 // whether a bake is in use
R.baker.status                 // { file, why, geo, lamps, tagged, blend, patches, weights }
R.baker.blend(f)               // force the blend between two states, null to follow the game
R.baker.show(false)            // compare with and without
R.baker.tune                   // live copy of tuning.js
```

`pos` is `[x, y, z]` or a Vector3. `E` is irradiance in the renderer's units. `dir` and `key.dir` point toward the light.

### Per set, in `env`

| Key | Effect |
| --- | --- |
| `bake: false` | no bounce light at all (renderer) |
| `bakeGain` | multiplies baked bounce |
| `bakeShadow` | multiplies the strength of baked lamp shadows |
| `bakeAmbient` | multiplies the share of flat ambient kept |
| `bakePool` | multiplies the shaping of lamp light |

A lamp with `bounce: false` or `obj.userData.bake = false` is ignored. A mesh with `userData.bake = false` is left
out of the trace. `bounce` as a number scales that lamp's share of bounced light.

### URL

`?bake=0` turns it off, `?bake=vol` uses probes only, `?bakeDebug=n` shows 1 bounce, 2 occlusion, 3 lamp
visibility, 4 direction, 5 surface coverage, 6 ambient, 7 shaping.

## When sets change

Bakes are keyed by set and variant (`g.scene.opts`) and list the scenes they were made for. At load the baker
compares a coarse fingerprint of the geometry and looks for the lamps it knows near where they were. If too
little matches, the renderer's live solve runs instead. A lamp that moves away in play loses its baked shadow.

## Renderer seam

`R.baker.seam = { version: 2, key, units, uniforms, pars }` follows "Baked light" in `js/gfx/README.md`.
`pars` also declares `float bkAir(vec3 P, float ch)`, the visibility of a tagged lamp at a point in the air,
for haze and particles. `L.bake` is an opaque positive number. Gain comes from `uVolP.w`, so `look.bounce`,
`tune.bounceGain` and `env.bounce` keep working. `R.tune.bakePool`, if set, scales the shaping of lamp light.

## Tiers

`min` skips baking. `low` uses probes and four shadow channels. `medium` and up add surfaces.

## Rebuilding

```
bash tests/dark-city/bake/rebake.sh                      # everything
bash tests/dark-city/bake/rebake.sh --only 'hotel|home'  # some sets, keeping the rest
bash tests/dark-city/bake/rebake.sh --from pack          # reshape and repack what was traced
node tests/dark-city/bake/compare.mjs /tmp/cmp --sets hotel
node --test tests/dark-city/bake/bake.test.mjs
```

The first run fetches Embree, Open Image Denoise and a Python environment into `/tmp/dcbake` (`BAKE_HOME`).
Steps: watch each scene play (`capture.mjs observe`), plan bakes (`plan.py`), capture geometry and materials
(`stage.js`, `sample.js`), trace (`bake.py`, `trace.cpp`) and pack (`pack.py`). Per-set overrides live in
`tests/dark-city/bake/sets.json`, keyed by set, `set:variant` or `chapter/scene`:

```json
{ "goodwins/inside": { "blend": { "thing": "grow" } },
  "alley": { "bake": true },
  "hotel": { "look": { "level": 0.9 }, "trim": { "shadow": 0.8 }, "lamps": [{ "at": [1, 2, 3], "leak": 1 }] } }
```
