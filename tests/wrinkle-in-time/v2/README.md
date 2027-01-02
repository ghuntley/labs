# Visual overhaul tools for A Wrinkle in Time

## Capture

```
node tests/wrinkle-in-time/v2/capture.mjs                      # next loop: all shots, metrics, sheets, comparison
node tests/wrinkle-in-time/v2/capture.mjs --fast --only '#face,kitchen'
node tests/wrinkle-in-time/v2/capture.mjs --scene 'dome:pulse,woods:walk,lab@Bunsen'
node tests/wrinkle-in-time/v2/capture.mjs --only street --motion 2     # or --video 2
node tests/wrinkle-in-time/v2/capture.mjs --only it --try 'view.sc.set("shell","color",0xffb060)'
node tests/wrinkle-in-time/v2/capture.mjs --sweep
```

Each run writes to `/tmp/wrinkle-in-time/loops/NNN` (or `$WIT_LOOPS`): the frames, `report.md`, `sheet.jpg`, and `compare-N.jpg` beside the baseline and the previous run. A shot looks the same whatever was captured before it, and frames of unchanged code come from a cache. `--help` lists the rest.

`shots.json` and `adapter.mjs` also work with the kit's studio tools (`studio capture tests/wrinkle-in-time/v2/shots.json out`). When those tools are installed, this runner uses their metrics and cameras, and `studio compare` reads its output.

## Inventories

`node tests/wrinkle-in-time/v2/inventory.mjs [voices screentime cast sets names]` regenerates `inventory/`.

| File | Holds |
| --- | --- |
| `voices.jsonl`, `voices.config.json` | Every voiced line for `python -m face.build`. Each line is a whole MP3 inside a chapter pack, found by `byteOffset` and `byteLength`; `offset` and `duration` are seconds. |
| `cast.json` | Everyone in the story, ranked by screen time, with the book's description, the shipped model and a draft kit recipe. |
| `screentime.json` | Seconds on screen per set, look, scene, role and pose. |
| `sets/<set>.json` | Layout of each place. |
| `names.json` | Materials, clips, poses, props and effects, with suggested kit counterparts. |

### Set format

Metres, +y up, yaw as three.js `rotation.y`, colours linear. Top-level `bounds`, `marks`, `colliders`, `lights`, `portals`, `cameras`, `fx`, `sun`, `sky` and `variants` follow the kit's light scene description. Each entry of `layout` is a `build.dress` description for one room.

- `screen`: rank, seconds, scenes and `dwell` (`[x, z, seconds]` where the player stood).
- `walkable`: `outline`, areas, and two grids. `region` ignores obstacles; `free` respects fixed ones.
- `colliders`: boxes (`c`, half extents `h`, `yaw`) and cylinders (`c`, `r`, `h`). Heights are estimates; the game collides in plan only.
- `marks`, `spawns`, `routes`, `spots`, `games`: where people stand, appear, walk and play.
- `openings`: doors, windows and arches. `props`, `scatter` (`at: [x, y, z, yaw, scale]`), `prims`: what the shipped game places.
- `variants`: lighting per look, and whatever differs from the default look.

Grids are `{ x0, z0, step, nx, nz }` with x fastest and sample `(i, j)` at `(x0 + i*step, z0 + j*step)`. `u16` and `u8` hold base64 little-endian values (`value * scale + offset`). `rle` holds run lengths starting with zeros.

## Saves

`baseline-save.json` holds saves written by the build before the overhaul. `record-save.mjs` made it; `../v2.test.mjs` and `ONLY=oldsave node tests/wrinkle-in-time/browser.mjs` load it.

## Hero models

`hero/brain.py` sculpts IT and `hero/blender_brain.py` bakes it to a game mesh. `it_m.png` holds occlusion, roughness and the mask for the inner glow.
