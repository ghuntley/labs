# Snow Crash visual overhaul tools

Rendering is reached through four seams in `games/snow-crash/js/seam/` (renderer, actors, materials, effects). Each file documents its contract.

## Improvement loops

```
L="node tests/snow-crash/v2/loop.mjs"
$L                          # capture all shots and compare, without logging
$L --quick                  # eight representative shots
$L face duel                # chosen shots or tags
$L --motion                 # motion strips
$L --worst 6                # the weakest shots
$L face --problem "..." --fix "..." --gain medium     # capture, compare and log a loop
$L rate small | revert | deployed <sha> | status | review out.jpg
$L scene 40.1 --line Hiro   # any scene, beside its baseline
$L survey                   # every scene, small, worst first
sh tests/snow-crash/v2/gates.sh [--quick|--full|--plan]
```

`loop.mjs` wraps the shared studio tools (`studio loop`, `survey`, `deploy`) and installs them on first use. Each run compares the shots with the previous loop, the baseline and reference frames, ranks the weakest, and appends logged loops to `loops.md` in the project store. `lanes.mjs` speeds capture up: it keeps Chrome's compiled shaders between runs and splits the shots over browsers that each keep the same group. All 24 shots on `high` take under a minute on four cores.

`shots.json` holds the fixed shots and the loop settings. Set `loop.gfx` to `webgpu` once the game renders with it. `adapter.mjs` drives the `?trailer=1` hook; its `load` lists the per-shot options. `deploy.json` lists the gates run before a deploy.

## Inventories

`node tests/snow-crash/v2/inventory.mjs` regenerates `inventory/`. It describes the renderer as it was before the overhaul, so leave it alone once rendering has been replaced.

| File | Contents |
| --- | --- |
| `screentime.json` | Seconds per scene, mode, place and speaker |
| `voice.jsonl`, `voice-config.json` | Recorded lines. `offset` is seconds into the pack; `voice.mjs --face file` writes the face tools' form, with byte ranges and one part per change of mood |
| `cast.json`, `cast-recipes.json` | Characters by screen time, and draft kit recipes |
| `sets/` | One `light-scene` document per set variant with layout, walkable area, openings, lights and scenes; one file per route type |
| `names.json` | Materials, decals, signs, moods, clips, poses, props, scenery and effects, with usage and nearest kit names |

## Other

- `baseline-save.json` is progress and settings written by the game before the overhaul. `save.mjs` loads it in a browser.
- `world.mjs` runs the game's views in Node against a renderer that draws nothing.
