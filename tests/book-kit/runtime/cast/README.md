# cast

People for kit games: an offline builder that turns a recipe into figures, and the runtime that loads, animates and shades them.
Paths below are relative to `tests/book-kit/`.

## Build a cast

```sh
sh tools/setup.sh                                   # once per machine
/tmp/kit/venv/bin/python tools/cast/sources.py      # fetches the source models, once
/tmp/kit/venv/bin/python py/cast/build.py my-cast.json --out ../../games/<slug>/assets/kit/cast --sheet /tmp/sheet.jpg
```

```json
{
  "defaults": { "tier": "talk" },
  "budget_mb": 12,
  "cast": {
    "mara": {
      "seed": 7, "sex": "f", "age": 34, "height": 1.68, "build": "lean", "tier": "hero",
      "ancestry": { "european": 0.6, "mena": 0.4 },
      "face": { "cheekbones": 0.5, "noseLength": 0.2 },
      "skin": { "tone": 0.3, "freckles": 0.2, "scars": [{ "at": "cheekL", "len": 0.03, "angle": 60 }] },
      "eyes": { "color": "hazel" }, "hair": { "color": "#3a2418" },
      "costumes": { "older": { "age": 60 } }
    },
    "kofi": { "face": { "identity": "kofi" }, "tier": "hero" },
    "tom": { "sex": "m", "age": 6 },
    "crowd": { "count": 8, "tier": "extra", "age": [20, 60] }
  }
}
```

Every field is optional and the seed fills the rest. The same seed always gives the same person.

| Field | Values |
| --- | --- |
| `sex` | `'m'`, `'f'` or 0..1 |
| `age` | 4 to 95. Under 18 the rules for minors apply (below) |
| `height` | metres; defaults to the median for age and sex |
| `build` | `slight lean average athletic muscular heavy stout gaunt wiry plump`, or sliders -1..1 (`weight muscle shoulders hips waist belly bust neck arms legs`) and scales (`armLength legLength torsoLength neckLength handSize footSize headSize`) |
| `ancestry` | weights over `african european east_asian southeast_asian south_asian mena latino indigenous arctic pacific` |
| `face` | `identity` (a portrait identity: `kofi mei edith marcus`) and sliders such as `width length jaw chin cheekbones cheeks jowls noseLength noseWidth noseOut noseBridge noseHump noseTip mouthWidth lips eyeSize eyeSpacing eyeTilt eyeOpen browHeight browRidge forehead ears asymmetry variation`. Adults accept up to about ±2 |
| `skin` | `tone` 0..1, `undertone`, `color`, `freckles moles redness weathering oil stubble wrinkles tan`, `scars: [{ at, len, angle, width, shape: 'crescent' }]`, `bruises: [{ at: 'underEyeL', k }]` (switchable at runtime), `makeup: { lips, eyes, blush }` |
| `eyes` | `color`: `brown dark hazel amber green blue grey gold violet red copper` or `'#rrggbb'`; `glow`, `glowColor`, `lashes` |
| `brows`, `hair`, `teeth` | `brows: { color, thickness, arch, density }`; `hair: { color, grey, style }`; `teeth: { braces: true }`. `hair.style` picks cast's temporary stand-in (`crop coils swept bun none`). Real hair comes from `attire: { hair: { style } }`, and cast then leaves its own out |
| `attire` | passed to the attire module. Without it cast supplies a plain shirt, trousers and shoes, coloured by `cover: { top, bottom, sleeves: 'long', shoes }` |
| `extent` | `'upper'` builds head, arms and trunk only, for grafting onto a creature |
| `state` | runtime states the figure starts with |
| `costumes`, `base`, `count`, `tags` | variants of one person, inheritance, generated groups, labels |

### Tiers and budget

| Tier | Triangles | Download | Face |
| --- | --- | --- | --- |
| `hero` | 35k | 0.7–0.9 MB | every shape, lashes, 2K skin |
| `support` | 18k | 0.3 MB | every shape, lashes, 1K skin |
| `talk` | 16k | 0.16 MB | lip sync and main expressions, shared skin detail |
| `extra` | 8k | 0.08 MB | main expressions |
| `crowd` | 3k | 0.03 MB | none |

Figures share one rig file and common textures (about 1.2 MB per cast). Costumes of one person at the same tier and age share skin textures. `--budget 12` or `"budget_mb": 12` lowers tiers until the cast fits; `"pin": true` protects a figure. `--only a,b` rebuilds some figures, `--fast` skips textures, `--standalone` writes self-contained files. Keep the `shared/` folder beside the figures.

## Use at runtime

```js
import { install } from './kit/cast/index.js';
const cast = await install(engine);                 // reads assets/kit/cast/cast.bin
await cast.load(['mara', 'mara:older']);
const fig = cast.create('mara');
fig.root.position.set(0, 0, 2);
engine.scene.add(fig.root);
fig.face.mouthSmileL = fig.face.mouthSmileR = 0.6;
fig.gaze = { yaw: 0.2, pitch: 0, dist: 2 };
fig.set('wet', 0.5);
```

cast updates figures in the scene by itself. `fig` is a `Figure` from `core/figure.js`, so anim, face and attire work on it directly.

- `cast.list(filter)`, `cast.info(id)`, `cast.has(id)`, `cast.trim(keep)`, `cast.stats()`.
- `create(id, { lod, costume, state, scale, shadows, manual, attire })`. `await fig.ready` waits for clothing.
- `fig.landmark('noseTip')`, `fig.socket('handR')`, `fig.bone('head')`, `fig.measures`.
- `fig.setLod(n)`, `fig.hide(regions)`, `fig.showPart(name, on)`, `fig.addPart({...})`, `fig.teleport()`, `fig.dispose()`.
- `fig.attachTo(object)` mounts an upper body so its cut sits on that object. `fig.graft` describes the cut.
- `fig.setScalp({ color, amount })` tints the scalp under runtime hair; `null` clears it.
- `fig.coverColor({ top, bottom })` recolours a minor's fixed clothing to match garments worn over it.

### States: `fig.set(name, value)`

| State | Effect |
| --- | --- |
| `wet sweat dirt frost pallor flush` | 0..1 surface changes |
| `glow`, `glowColor` | steady coloured glow around the figure (`aura`, `auraColor` also work) |
| `flash`, `flashColor` | brief flash, limited by `engine.comfort.flash`. `fig.hit()` plays one |
| `hologram`, `hologramColor` | scanline projection. `hologramStyle: 'shimmer'` switches to the soft look |
| `shimmer`, `shimmerColor` | soft, half-there pearly look |
| `dissolve`, `dissolveColor` | 0 whole, 1 gone |
| `fade` | 0 solid, 1 gone. Combines with every other state |
| `tint`, `tintColor` | recolours the whole figure |
| `eyeColor`, `eyeTint` | overrides the iris colour; `null` restores it |
| `eyeGlow`, `eyeGlowColor` | emissive irises |
| `pupil` | -1..1, and -2 closes it completely |
| `bruise` | strength of bruises from the recipe |
| `mono` | grainy black and white |
| `glitch` | horizontal slices jump sideways; limited by `engine.comfort.flash` |

Colours are linear `[r,g,b]`, `'#rrggbb'` or a `THREE.Color`. `fig.set('glow', '#ff3010')` sets colour and full strength at once. States reach attire's materials too.

## Minors

Anyone under 18 is built from measured child proportions and always wears an opaque shirt and trousers (part `cover`) that cannot be removed. `cover: { top, bottom, legs: 'short' }` picks colours and knee-length shorts. When the recipe has `attire` clothing and the attire module is present at build time, the cover sits just inside it and takes its colours. Photographic identities, makeup and body-shaping sliders are ignored.

## Library and tools

- `sh tools/cast/fetch.sh` unpacks the library to `/tmp/kit/lib/cast`. `sh tools/cast/fetch.sh kofi --to <dir>` copies figures into a game. Ready figures: `kofi mei edith` (heroes, `/lib/cast/heroes/cast.bin`) and `base_m base_f base_k base_c base_t` (`/lib/cast/cast/cast.bin`).
- New portrait identities (invented adults only): add an entry to `py/cast/recipes/identities.json`, run `sh tools/cast/setup_fit.sh` once, then `python tools/cast/identities.py --only <id>`.
- `harness/index.html?scene=./cast.js&ids=base_m&light=neutral|dramatic|outdoor&view=face|body&expr=smile`
- `node tools/cast/sheet.mjs <cast dir> out.jpg` renders a contact sheet.
- Tuning values live in `runtime/cast/tuning.js`; pass overrides as `install(engine, { tuning })`. `faceShadow: 0` turns off the shadows a face casts on itself. `inspect: 'albedo'|'normal'|'clay'|'shadow'|...` shows one shading component.
- Crowds (`cast.crowd()`) are documented in `crowd.md` once that module lands.
