# r188 features: measured and decided

Measured with `node tools/webgpu/probe.mjs` (and `--gl` for `forceWebGL`) at 480x270 on SwiftShader. Milliseconds are software-rendered, so read them as ratios. The base scene costs 30 ms.

| r188 feature | ms | forceWebGL ms | Decision |
| --- | --- | --- | --- |
| `RenderPipeline`, MRT | 46 | 19 | Kept MRT and `velocity`. The frame is driven by hand so capture can step synchronously. |
| 64 forward lights | 198 | 33 | |
| `ClusteredLighting` | 112 | 121 | Technique kept, rewritten: compute-built clusters over a storage buffer, so tube and area lights, `baked`, `only` and per-light weights work. |
| `DynamicLighting` | 236 | 46 | Dropped: slower than plain forward. |
| `SunLight` cascades | 33 | 17 | Technique kept in one shared shadow atlas with local lights. Interiors get one fixed, double-resolution view. |
| `LightProbeGrid` | 55 | 19 | Replaced by the kit irradiance volume, which `light` bakes into. |
| VXGI | 705 | fails | Dropped: 20x the frame and no WebGL path. |
| SSGI | 165 | 51 | Stock node dropped. Our own visibility-bitmask gather with temporal accumulation runs from `high` (`screenlight.js`). |
| Denoise | 279 | | Dropped with SSGI. |
| GTAO | 106 | 33 | Kept as our own half-resolution pass, applied to indirect light only. |
| Screen-space shadows | 54 | 17 | Kept, in the same pass as GTAO. |
| SSR | 161 | 50 | Kept from `medium`, half resolution, composited over probe reflections. |
| TRAA | 63 | 42 | Kept as our own resolve with per-object velocity and a `reactive` mask. |
| TAAU | 51 | 29 | Kept, opt-in (`features.taau`). Also used whenever render scale is below 1. |
| Depth of field | 121 | 33 | Kept, same thin-lens model as `gl`. |
| Bloom | 37 | 17 | Kept, same chain as `gl`. |
| Motion blur | 62 | | Kept, per object, off unless `look.motionBlur`. |
| `GodraysNode` | 84 | 21 | Replaced by ray-marched volumetrics that also carry local lights, fog volumes and shafts. |
| `OITPassNode` | 35 | 17 | Not used: it cannot serve `scene: true` materials that read the opaque copy. |
| `MeshletDrawingPipeline` | 580 vs 513 | | Dropped: built no clusters in the probe and tripled CPU time. |
| Compute particles | 111 | 21 | Works. No public helper yet; `fx` owns particles. |
| GPU skinning | 39 | 31 | Kept. `crowd.js` skins `anim` crowds from storage buffers. |

No stock addons are vendored. Every effect is written against the kit's own data so that one descriptor gives the same picture on `gl` and `gpu`: on `harness/webgpu-check.js` the mean difference is about 1–2 %.

A depth prepass was tried and removed; it gained nothing measurable.

## Where `gpu` goes beyond `gl`
- More lights per frame and per cluster (128 and 48 on `high`, against 64 and 12).
- Screen-space skin diffusion, measured transmission, refracting eyes, Marschner hair and strand rendering (`character.js`, `strands.js`).
- A dense close-up shadow for the nearest character.
- Near-field bounce light in screen space from `high`.
- SSR from `medium`, per-object motion vectors, temporal upscaling.
- Fixed interior shadows at twice the cascade resolution.
- Interior GI (`gi.js`) ignores sparse clutter that sealed windows, refills probes outside the shell and smooths between probes that see each other. Default indoor fog takes the room's light colour.
