# light

Baked global illumination for kit games: a path-tracing baker in `py/light`, and a runtime that loads baked sets or relights the meshes a game already has.

## Relight an existing game scene

1. Install the baker once: `sh tests/book-kit/tools/light/setup.sh`, then
   `export PATH=/tmp/kit/venv/bin:$PATH PYTHONPATH=$PWD/tests/book-kit/py`.
2. Write an adapter that hands over the game's scene. Copy `tools/light/adapters/recursion.mjs` and trim it.
3. Capture, bake and compare:
   ```
   node tests/book-kit/tools/light/capture.mjs '/games/<slug>/?trailer=1' my-adapter.mjs --bake --shots /tmp/shots
   python -m light bake /tmp/cap/<id>.bin --out games/<slug>/assets/kit/light
   ```
4. Apply it in the game:
   ```js
   import { embed } from './kit/light/index.js';            // or install(engine) with the kit engine
   const light = await embed({ renderer, scene, camera, tier: 'high' });
   const lit = await light.relight('flat', levelRoot, { three: THREE });
   // each frame
   light.update(dt);
   ```

Useful options: `mode: 'volume'` when geometry differs between tiers (no geometry keys are used), `direct: 'keep'` to keep the host's own direct light, `into: { attr }` to write into a vertex attribute a custom shader already reads, `patch(shader, material)` to adjust the injection.

## Load a baked set

```js
import { install } from './kit/light/index.js';
const light = await install(engine);
const set = await light.loadSet('study', { variant: 'day' });

player.position.copy(set.mark('start').position);
await set.setVariant('night', { fade: 3 });   // crossfades mid-scene
set.setGroup('lamps', 0.5);                   // dims one light group, including its baked share
set.active = false;                           // suspend while another world shows
set.active = true;
set.dispose();
```

Cast figures pick up this light and a soft contact shadow by themselves. For other moving things call `light.attach(object)`.

## Author a set

```python
import light
from light import shapes

s = light.Scene('flat', indoor=True)
L = s.layout('layout.json')            # build's dress shape: footprint, height, openings, blocks, marks, ...
s.shell('planks_floor', 'plaster_white')
s.prop('desk_oak', pos=L.at('desk'), yaw=L.yaw('desk'))
s.lamp(L.at('desk', dy=1.4), 6, group='lamps')   # a shaded lamp; also s.point, s.spot, s.area, s.tube
s.variant('day', preset='afternoon', lightScale={'lamps': 0})
s.variant('night', preset='night_interior')
with s.only('night'):
    s.prop('candle', pos=L.at('desk', dy=0.76))
s.preview('/tmp/prev')
s.bake('games/<slug>/assets/kit/light', quality='final')
```

`light.Scene.load('scene.json')` reads the same description from a file, including build's output and inventory files that carry a `layout`. `python -m light layout file.json` shows what was understood. `tools/light/examples/study.py` is a complete example.

## Many variants on a budget

Variants of one set share geometry. Join separate captures with `python -m light combine flat-day.bin flat-night.bin --id flat --out DIR --profile lite`.

| profile | what ships per variant | typical size |
| --- | --- | --- |
| `full` | lossless lightmap, vertex light, volume, probe | 200–700 KB |
| `lite` | the same, compactly encoded | 60–150 KB |
| `volume` | irradiance volume only | 30–60 KB |

`--budget 120` sets the cap in KB per variant. One variant can be cheaper than the rest: `bake: { profile: 'volume' }` inside it.

## Lighting that reads well

- Give each space one motivated key: a window, a fire, the main lamp. Let the rest be weaker.
- Put a `portal` in every real window. For painted windows use an `area` light with `daylight: 1` and add a `beam` for the sun patch.
- Give lamps inside fittings `clear` so the fitting does not block them. `s.lamp(pos, intensity)` builds the light of a shaded lamp: soft light through the cloth and cones out of both openings.
- Remove unmotivated fill lights; bounce replaces most of them. `exposureBias` of -1 to -2 keeps nights dark.
- When relighting, capture the host's old light with `hostLight` and bake with `exposure: 'match'`.

## Typical cost

| set | download | GPU textures | CPU |
| --- | --- | --- | --- |
| furnished hero room, 190k triangles, own textures | 4.8 MB shared + 0.7 MB per variant | 170 MB high, 66 medium, 48 low, 14 min | 0.01 ms per frame |
| relit game room, `full` | 40 KB shared + 180–300 KB per variant | 2 MB | under 0.01 ms |
| relit game room, `lite` | 30 KB shared + 70–90 KB per variant | 1 MB | under 0.01 ms |
| relit game room, `volume` | 40–50 KB per variant | 0.1 MB | under 0.01 ms |

A final bake of one room takes about a minute per variant on four cores; `draft` with `lite` about ten seconds. Crossfades cost 1–3 ms per frame while they run.

## Without a bake

`await light.solve(root, { bounds })` computes a coarse volume at load in about 0.1–0.5 s. For long worlds pass `path` and `width`, or `follow: 80`.

## Tests

`node --test tests/book-kit/test/light*.test.mjs` and `python tests/book-kit/tools/light/selftest.py`. Look at a set with `node tests/book-kit/tools/shoot.mjs light.js out/ --query 'set=/lib/light/study/' --shots 'wide@day,wide@night'`.
