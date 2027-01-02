# Moving a game from three.js r170 to r188

Most games in this repo import three.js r170 from `games/skyspine/vendor/three.module.min.js`. The kit ships r188. One page can hold only one copy of three.js when kit content shares the game's scene, so the game moves to r188.

## The short way

```sh
node tests/book-kit/tools/install.mjs <slug> --modules cast,fx --compat
```

Point the game's three.js import (or its import map entry) at `js/kit/three.compat.js`. That module re-exports r188, restores the r170 shader chunks and wraps `WebGLRenderer`. Nothing else in the game has to change to get a first picture.

To do the same by hand:

```js
import * as THREE from './kit/three.gl.js';
import { installCompat, wrapRenderer } from './kit/render/compat.js';
installCompat();                                    // before any module reads THREE.ShaderChunk
const renderer = wrapRenderer(new THREE.WebGLRenderer({ canvas }));
```

`wrapRenderer(renderer, { packedShadows: true, softRadius: 2 })`. Pass `packedShadows: false` once no shader of yours reads `light.shadow.map.texture`.

The compat layer keeps r170's lighting model for the game's own materials. Kit materials use the kit's lighting either way. A game that adopts `createEngine` and replaces its materials does not need `--compat`.

## What changed between r170 and r188

### Shadows
| r170 | r188 |
| --- | --- |
| `renderer.shadowMap.type = PCFSoftShadowMap` | Removed. Warns and falls back to `PCFShadowMap`. Set `light.shadow.radius` (about 2) for a similar softness. |
| `light.shadow.map.texture` holds RGBA-packed depth | Holds nothing useful. Depth is in `light.shadow.map.depthTexture`. |
| `unpackRGBAToDepth(texture2D(tShadow, uv))` | `texture2D(tShadow, uv).r`, or declare `sampler2DShadow` and use `texture(tShadow, vec3(uv, z))` when the texture has a `compareFunction`. |
| `directionalShadowMap` is a `sampler2D` | `sampler2DShadow` under `SHADOWMAP_TYPE_PCF`. Point lights use `samplerCubeShadow`. |
| `distanceRGBA_vert`, `distanceRGBA_frag` | `distance_vert`, `distance_frag`. |

A shader that still unpacks `shadow.map.texture` compiles without error and reads a constant, so everything comes out shadowed or lit. This is the most common silent breakage.

### Environment lighting (PMREM)
| r170 | r188 |
| --- | --- |
| `pmrem.fromScene()` returns a 2D atlas (`CubeUVReflectionMapping`) | Returns a mipmapped cube map (`CubeReflectionMapping`). |
| `ENVMAP_TYPE_CUBE_UV`, `textureCubeUV(envMap, dir, roughness)` | `ENVMAP_TYPE_PMREM`, `textureLod(envMap, dir, roughnessToMip(roughness))`. `envMap` is a `samplerCube`. |
| `cube_uv_reflection_fragment`, `flipEnvMap` | Gone. |
| Only standard materials take IBL | Lambert and Phong take IBL diffuse too. |

`scene.environment`, `environmentIntensity` and `environmentRotation` work as before. Code that samples a PMREM result as a 2D texture, or reads its width and height, needs porting.

### Lighting chunks
| r170 | r188 |
| --- | --- |
| `iblIrradiance` | Folded into `irradiance`. |
| `RE_IndirectSpecular(radiance, iblIrradiance, clearcoatRadiance, …)` | `RE_IndirectSpecular(radiance, clearcoatRadiance, …)`. |
| `radiance += getIBLRadiance(…)` | `vec3 iblRadiance = getIBLRadiance(…); … radiance += iblRadiance;` |
| `material.diffuseColor` | Still present; the BRDF reads `material.diffuseContribution`. Change `diffuseColor` before `lights_physical_fragment`. |
| `material.specularColor` is the final F0 | `material.specularColorBlended` is the final F0; `specularColor` is the dielectric part. |
| `DFGApprox()` | `dfgLUT` texture and `material.multiScatteringCompensation`. |
| `varying vec3 vColor` | Always `varying vec4 vColor`. Use `vColor.rgb`. |
| `iridescenceF0` | `iridescenceF0Dielectric`, `iridescenceF0Metallic`. |

String replacements that no longer match fail silently. Search for `.replace(` on shader text and check each anchor against `THREE.ShaderChunk`.

### Removed or deprecated exports
`CubeUVReflectionMapping`, `LuminanceFormat`, `LuminanceAlphaFormat` (use `RedFormat`, `RGFormat`), `WebGLMultipleRenderTargets` (use `new WebGLRenderTarget(w, h, { count })` and `.textures`). `Clock` is deprecated in favour of `Timer`. `Material.onBuild` is gone.

### Colour
Unchanged in practice. `ColorManagement`, `SRGBColorSpace`, `outputColorSpace` and `ACESFilmicToneMapping` behave as in r170, and light units are the same. Pictures shift slightly because of the new multiple-scattering and diffuse terms. The kit's `reference` look reproduces `ACESFilmicToneMapping`.

## Results on eight games

One scene per game at `medium`, 640x360, driven through `?trailer=1`. The number is the mean absolute difference from r170 per channel, 0–255.

| Game | Plain r188 | With compat | What broke on plain r188 |
| --- | --- | --- | --- |
| children-of-men | 67.5 | 0.4 | Shader errors: `iblIrradiance` undeclared, `vColor` is a vec4. Most surfaces missing. |
| snow-crash | 9.3 | 0.3 | Characters and the ground grid disappear; post reads packed shadow depth. |
| red-rising | 7.0 | 2.5 | Brighter, flatter picture; post reads packed shadow depth. |
| recursion | 2.9 | 1.5 | Small lighting shift. |
| the-martian | 2.1 | 1.8 | Small lighting shift. |
| eisenhorn | 1.9 | 1.0 | Small lighting shift. |
| ready-player-one | 1.3 | 1.0 | Small lighting shift. |
| wrinkle-in-time | 1.2 | 0.4 | Small lighting shift. |

Every game except children-of-men also warned about `PCFSoftShadowMap`. Only one scene per game was checked, so test your own scenes:

```sh
node tests/book-kit/tools/render/migrate-check.mjs my-game --out /tmp/migrate
```
Add an entry for your game to `GAMES` in that file, or call its `run()` with your own setup.

## Adopting the kit engine

### Construction
`createEngine` is async because it may start WebGPU.

```js
// preferred: await at the top of the boot module
import { createEngine } from './kit/core/engine.js';
const engine = await createEngine({ canvas, tier: 'auto', modules: ['cast', 'fx'] });

// when a constructor cannot wait, WebGL2 only
import { createEngineSync } from './kit/render/index.js';
const engine = createEngineSync({ canvas, tier: 'auto' });
```

A host that must hand out an object synchronously can keep a holder and fill it in:

```js
class Gfx {
  constructor(canvas) { this.ready = createEngine({ canvas }).then(e => (this.engine = e)); }
  render(dt) { this.engine?.render(dt); }
}
await gfx.ready;
```

### Mapping
| Game today | Kit |
| --- | --- |
| `DirectionalLight` sun | `engine.setEnvironment({ sun: { dir, color, intensity } })` |
| `HemisphereLight`, `AmbientLight` | `ambient: { sky, ground }`, or leave it to the sky and `gi: 'auto'` |
| `PointLight`, `SpotLight` | `engine.addLight({...})`. Existing ones in the scene are adopted automatically. |
| `scene.fog` | `fog: { color, density }` |
| `scene.environment` | `hdri` or `sky`, plus `addProbe` |
| `toneMappingExposure` | `exposure` in stops on the environment, or `look.exposure` |
| own composer | `engine.post`, `engine.addPass`, `engine.setFocus` |
| merged vertex-coloured geometry | `vertexColors`, `vertexPbr`, `vertexEmissive`, `vertexAO` on `standard` |

### Existing `onBeforeCompile` patches
Under `createEngine`, every standard material in the scene is lit by the kit. Patches that edit `color_fragment`, `roughnessmap_fragment`, `normal_fragment_maps` or vertex code keep working. Patches that touch the lighting chunks (`RE_Direct`, `lights_fragment_*`) run through a bridge: three's lighting structure stays and kit lights are fed to `RE_Direct`. Port those to `lit()` hooks when you can; the bridge costs more and skips some kit features.

### Keeping your renderer
`attachEngine({ renderer, scene, camera })` embeds kit content in your own frame. See "Embedded mode" in README.md.
