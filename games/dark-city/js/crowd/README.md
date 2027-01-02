# crowd

People in numbers: bodies, clothes and motion baked from the cast, drawn instanced and moved on the GPU.
`main.js` creates it and wires it in; `min` and `?crowd=0` keep the older crowds.

## The Strangers' assembly: `cast.ranks(list, o)`

`list` is `[[x, y, z, yaw], ...]` (yaw 0 faces +Z). Returns at once

```js
{ u: { value }, glow: { value: Color }, show(on), root, count, stats, light, dispose() }
```

or null, in which case the caller draws its own figures. `u.value` 0..1 bows the whole assembly, the nearest to the middle a moment first. `glow.value` is the light the hall throws on them; scale it to dim them.

| Option | Meaning |
| --- | --- |
| `glow`, `k` | Colour and strength of that light (0x58e6e0, 0.5). |
| `scene` | act2's scene helper, or anything with `root`, `end(fn)`, `wait(p)`, `on(fn)`. Without one, pass `parent` and call `dispose()`. |
| `light` | `{ up, top, gloss }` multipliers on the light from the floor, the light from overhead and the sheen of leather. Live in `ranks.light` (x, y, z). |
| `focus` | `[x, y, z]` the heads turn toward. Found from where the ranks face when omitted. |
| `keep`, `kinds`, `jitter`, `seed`, `tris` | Share of places filled, number of different bodies, amount of disorder (0 for none), seed, triangle budget. |
| `survey` | `false` ignores the room's lamps when choosing which side each head is lit from. |

The room's own lamps light the bodies. Each figure also takes a shaped share of `glow` from below and above, shaded by its neighbours. Bodies are loaded ahead for the sets named in `TUNE.ranks.sets`; elsewhere pass `scene.wait` or `await cast.crowds.preload('ranks')`.

Places 0.6–0.7 m apart read as the packed crowd of the film. On `high` a thousand figures cost about 100–400k triangles and under a dozen draws.

## How it is drawn

Four levels of detail per body, from about 5000 triangles to under 200. The nearest get the finest within a budget per tier (`tuning.js`), judged by apparent size through the lens. With temporal antialiasing, changes of level dissolve; on a cut they are immediate. The two coarsest levels share one build across all bodies and take one draw each.

## Files

`index.js` the seam, `ranks.js` the assembly, `batch.js` culling, detail and instancing, `material.js` skinning and shading, `pack.js` loading, `tuning.js`.

## Rebuilding and checking

```
sh tests/dark-city/crowd/art/setup.sh
cd tests/dark-city/crowd/art && python build.py [ranks] [prev]
node --test tests/dark-city/crowd/*.test.mjs
node tests/dark-city/crowd/shoot.mjs /tmp/out [--list tests/dark-city/crowd/ranks.json] [--q high] [--args crowd=0]
```

Rerun `build.py` when the cast's faces, clothes or motion change. It runs the cast itself in Node (`extract.mjs`), so new heads and garments are picked up.
