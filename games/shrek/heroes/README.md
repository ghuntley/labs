# heroes: Shrek, Fiona, Farquaad and the shared character runtime

`createCast(R, cast)` builds the heroes and publishes `shared/` as `cast.shared`. `beasts/` and `folk/` import the same runtime.

## For scene authors

- Faces, lip sync, gaze and body effects arrive through the usual `actor.emote`, `say`, `look` and `fx` calls.
- `shrek:helmet`: `actor.data.visor` raises the visor, 0 shut (default) to 1 raised.
- Body effects: `mud soot wet sparkle magic flash blush tears dizzy fade shadow inflate droop ears nose`.

## Runtime (`shared/`)

| File | Role |
| --- | --- |
| `figure.js` | `Figure`, model cache, LODs, sockets, `castModule(R, prefix, resolve)` |
| `glb.js` | reads the meshopt-compressed cast `.glb` files |
| `material.js` | one PBR material whose response is chosen per vertex by surface class |
| `skin.js` | skin of the sculpted heads: own maps, micro pores, pre-integrated scattering, dual-lobe specular, fuzz, expression wrinkles |
| `eye.js` | refracted iris, lid shadow, wet cornea, catchlight |
| `face.js`, `expressions.js` | mixes `FACES`, coarticulated speech (or `VISEMES`), blinks and gaze into shape keys |
| `motion.js` | spring chains, jiggle, joint helpers, skirts that follow the legs |
| `effects.js` | body effects |
| `tune.js` | feel values and switches |

A module maps a character to a definition: `{ model, show, hide, pal, look, classes, eye, faces, visemes, faceGain, mouthGain, rest, girth, style, body, materials, setup }`. `castModule` turns that table into `preload create ready trim`.

## Shape keys

Paired keys end in `L` or `R`: `blink wide squint browUp browDown browIn cheek sneer smile frown upperUp`.
Single keys: `lookUp lookDown lookL lookR jawOpen jawFwd stretch pucker funnel press lowerDown roll mouthL mouthR chinUp puff tongueUp tongueOut browKnit`.
Optional: `inflate`, `nose`, and `gape`, the extra squared opening of a roar on top of `jawOpen`.

`expressions.js` holds one recipe per expression and viseme. A recipe may also drive `ears` (+perk, −droop), `earSplit`, `blush`, `tears`, `pupil`, `gazeX` and `gazeY`. Lighter faces carry a reduced set and missing keys fold onto it (`FALLBACK`). Override recipes per character with `faces` and `visemes`. A resting smile (`rest`) fades out under frowns.

`fig.setMouth(open, viseme, lips)` takes the coarticulated track of `engine/speech.js`. `LIP_RECIPES` holds a recipe for each of its fourteen shapes; closures shut the mouth whatever the expression, rounding cancels a smile, and stressed syllables move brows, cheeks and lids in keeping with the mood. Override with `lips: { aa: {...} }` and scale the acting with `act`. Without a track the eight `VISEMES` are used. Eyes move in saccades, converge on near targets and glance away between phrases.

## Materials

Geometry carries `cCol` (sRGB colour, ambient occlusion in alpha) and `cSurf` (class, thinness, mask, tint slot).
Classes are listed in `CLASSES` in `material.js`: `skin cloth linen velvet leather croc metal gold hair fur scale wood mouth teeth gloss membrane mail brocade silk straw cookie rope glow horn plain knit plaid lace mud feather satin stone`. A model may override any of their values in `classes`.

- Skin gets wrapped per-channel scattering and transmission through thin parts; cloth gets sheen; hair and fur get anisotropic highlights; scales get iridescence. Modes 10 and 11 are Dragon's hide and 12 her translucent wing membrane. `fill` lifts teeth out of the shadow of the lips.
- Tiling relief comes from `assets/heroes/detail.webp`. Heroes add a baked colour, normal and roughness atlas. Strand cards sample `assets/heroes/cards.webp`.
- Tint slots recolour shared models: slot 1 is authored on `#d8a488`, the others on `#b4b4b4`. `pal: { 3: '#7a4034' }` sets them.
- `meta.fur` (`{ parts, len, density }`) grows shell fur over `fur` triangles, with length per vertex in the thinness channel.
- Part kinds: `body eye skin cards soft sheer`, or a custom kind with its own material.
- `meta.graft` names a head model shared by every costume of a character; its parts and bones join the body at load. `meta.graftSkip` leaves parts out.
- `meta.skin` holds the head's maps (`c` albedo, `n` relief and roughness, `m` occlusion, scattering and gloss, `w` wrinkles) and its look. `c1` and `n1` serve lower tiers. The body's skin then uses the same lighting. `pores.webp` and `eye.webp` are shared micro detail.
- Materials are adopted by `R.surface(mat, { character: true })`.

## Building

```
sh tests/shrek/heroes/kit/setup.sh        # once; installs into /tmp/cast
sh tests/shrek/heroes/kit/fetch.sh        # CC0 sources for the heroes
bash tests/shrek/heroes/kit/run.sh tests/shrek/heroes/shrek.py [costume]
```

`tests/shrek/heroes/kit/` holds the modelling kit: distance-field sculpting, procedural geometry, heads, the expression library, clothing, hair, baking and export.

Sculpted heads live in `tests/shrek/heroes/faces/`. `kit/mask.py` wraps clean quad topology round a sculpt, `perform.py` builds expression shapes, `complexion.py` bakes the maps with detail from `donor.py`, and `portrait.py` adds teeth, eyes, brows and joins the head to a body.

## Reviewing and testing

```
node tests/shrek/tools/serve.mjs 8400 tests/shrek/heroes     # http://localhost:8400/dev/viewer.html
node tests/shrek/heroes/snap.mjs turn shrek --out /tmp/a.png
node tests/shrek/heroes/snap.mjs face fiona | lips fiona | say fiona | poses shrek --clips roar,cheer
node --test tests/shrek/heroes/heroes.test.mjs
```
