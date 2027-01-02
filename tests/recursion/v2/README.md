# Recursion visual overhaul tools

## Capture and compare

```
node tests/recursion/v2/loop.mjs                  # all 24 shots, compared with the baseline, the previous loop and references
node tests/recursion/v2/loop.mjs lab face --quick # some shots, tags or areas, at half resolution
node tests/recursion/v2/loop.mjs --worst 6        # the six weakest shots
node tests/recursion/v2/loop.mjs --motion walk    # frame strips from motion.json
node tests/recursion/v2/loop.mjs --sweep          # every scene, worst frames first
node tests/recursion/v2/loop.mjs log --problems "..." --changed "..." --gain medium
node tests/recursion/v2/loop.mjs revert           # the latest loop was undone
node tests/recursion/v2/loop.mjs deployed <sha>
node tests/recursion/v2/loop.mjs status
node tests/recursion/v2/loop.mjs review review-1.jpg
```

Output lands in `/tmp/recursion-loop/latest/`. Browsers stay warm between runs. `capture.mjs` is the plain capturer underneath.
The log, a sheet per loop and the frames of the last three loops live in the overhaul's store folder (`RC_STORE` overrides it),
in the same layout `studio loop` uses, so either tool can continue it.

When the kit's `studio` tools are available they supply the metrics, the ranking and the reference frames named in `shots.json`.
`adapter.mjs` and `shots.json` also run directly under `studio capture`, `studio survey` and `studio loop`, with the same framing.

## Checks

`tests/recursion/v2/gates.sh [quick|deploy|full]` restamps and runs the tests. `GFX="webgl webgpu"` repeats them per backend.
`save.mjs check` loads saves written by the game before the overhaul.
`deploy.json` lists the same gates for `studio deploy recursion`, which adds the Nix build, the push and a live smoke test.

## Inventories

Each script rewrites its part of `inventory/`.

| Script | Output |
| --- | --- |
| `screentime.mjs` | `screentime.json`: time per place, person, pose and kind of play |
| `voices.mjs` | `voices.jsonl`, `face-config.json` for lip sync |
| `cast.mjs` | `cast.json`, `cast-recipe.json` (notes in `cast-notes.mjs`) |
| `sets.mjs` | `sets/*.json`, `courses.json`: collision, marks, lights, openings, props |
| `names.mjs` | `names.json`: materials, clips, poses, props and effects with kit counterparts |

`sets.mjs` and `names.mjs` read the original set builders through `headless.mjs`. Keep their output once those builders are replaced.

## Hero props

`blender -b --python tests/recursion/v2/hero/make.py -- /tmp/hero` builds the memory chairs, the isolation pod and the Big Bend.
