# cast: the eight leads

`createCast(R)` implements the Figure interface from `app/standin.js` for every `CHARACTERS` entry owned by `cast`.
All 32 looks are built. An unknown look falls back to the character's default look, and other characters to the stand-in.

```js
const cast = await createCast(R);
await cast.preload(['shrek', 'donkey:stallion']);
const fig = cast.create('shrek:ogre', { seed: 3, hero: true });   // synchronous; meshes arrive later on a miss
```

`cast.has(ref)`, `cast.looks()`, `cast.ready()`, `cast.trim()`, `cast.lib.stats()` (draws and triangles per LOD).

## Figure

Standard: `id look rig root bones rest height scale socket(n) attach(n,obj) face(w) mouth(open,viseme,weights,stress) effect(n,v) update(dt,ctx) reset() detail(n) dispose()`.

- `bones` holds only the shared rig bones. Helper bones for cloth, hair and correctives are in `fig.helpers` and are driven by `fig.update`.
- `face({ smile: 1, angry: 0.3, blink })` takes any mix of `FACES`. Weights ease in over about 0.2 s. Extra names: `wink sleepy yawn puff blow roar embarrassed dizzy happy worried determined yell suspicious tired`. Raw shape names also work (`jawOpen`, `smileL`, `browUpR`, `shift` -1..1, `puff`, `lid`, `pupil`, `blush`, `tears`), as do `lookX`/`lookY` in radians.
- Blinks and eye darts run by themselves. Once a caller sends `blink > 0.5`, automatic blinking stops for that figure.
- `mouth(open, viseme, weights, stress)` speaks with 13 visemes: `A E I O U M F L S C T R W` (the keys of `audio/lips.js`; `cast.visemes` lists them and their fallbacks). `weights` maps keys to 0..1, summing to at most 1, and is applied as given. `stress` (0..1) lifts the brows. Called with only `open` and `viseme`, figures read `actor.line.visemes` and `actor.line.stress` themselves (`fig.autoLips = false` stops that), or coarticulate single visemes, or babble. Speech also moves cheeks, chin, nostrils and brows; `fig.speechLife` scales that. Held mouth poses yield to speech.
- Raw channels for `face` also include `chin flare tongueUp tongueOut jawFwd`. Creases on the forehead, between the brows, beside the mouth and on the chin deepen with expression.
- `gaze(point | null)` aims the eyes. Without it, eyes follow `actor.gaze` while the `eye_l` bone is unrotated; set `fig.noAutoGaze = true` to stop that. Rotating `eye_l`/`eye_r` works as usual and lids follow.
- Rotating the `jaw` bone about +X also opens the mouth (`fig.def.jawRad` is fully open).
- `effect(n, v)` covers all `BODY_FX` except `nose`. `flash morph dissolve bubbles` apply at once; the rest ease in. `morph` is the same shimmer on every body, so the swap in `g.transform` is hidden.
- `detail(n)`: 1 finest, 0.5 middle, 0 coarsest, `null` automatic (from projected height).
- `show('hat', on)` toggles Puss's hat or Charming's helmet. `fig.fur = false` hides fur shells. `fig.motionAmount` 0..1 scales secondary motion.
- `snapFace()` applies face weights immediately. `fig.loaded`, `fig.lod`.

## Contact proxy

`fig.proxy` is an array of tapered capsules fitted to the dressed body, ready as soon as `create` returns: `{ name, part, bone, a, b, r, r2 }`. `a` and `b` are in the local space of `fig.bones[bone]`; `r` and `r2` are the radii there. `part` is one of `head neck torso arm hand leg foot skirt tail`.

- `fig.proxyWorld(out?)` returns them in world space for the current pose.
- `fig.contact(point, radius = 0, filter?)` returns `{ dist, point, normal, capsule }` for the nearest surface, with `dist` negative inside.

## For animators

`fig.body` describes the body in rest-pose metres:

| Field | Meaning |
| --- | --- |
| `hipY eyeY` | joint heights |
| `shoulder armLen legLen armR legR` | left shoulder position, arm and leg length and mean radius |
| `girth` | rows `[y, halfWidth, frontZ, backZ]` of the torso, for keeping hands out of bellies |
| `armDown` | degrees the upper arm can drop from T before it meets the torso |
| `faceSize` | framing size of the head |
| `backY length` | quadrupeds: saddle height and body length. Their `girth` is a single radius |

- Shoulders, elbows, hips and knees have half-rotation helper bones that keep volume in extreme bends. Nothing to drive.
- Shoulders were bound for arms hanging near `armDown`, so they look best there; a strict T-pose shows slight relaxation.
- Ogre hands have three fingers plus a thumb: `index*` moves the first, `fingers*` the other two.
- Ears and tails follow their rig bones (`ear_l`, `ear2_l`, `tail1..3`) and add spring motion and mood on top.
- Long skirts are draped from both legs together: a stride tents the cloth between them, and sitting lays it over the lap and down from the knees. Under closed gowns the knees are drawn in so they stay inside the cloth, and a kicking leg comes out from under the hem. Short hems follow the thighs. Capes, braids, manes and plumes swing with motion and `ctx.wind`.
- The Fairy Godmother's wings flutter in `fig.update`, faster when the actor flies, hovers or moves.
- Puss's hat comes off and is held to his chest when `fig.hatOff` is 1 (the animator sets it for `hat_off`). Unset, it follows the `beg` pose.

## Sockets

All sockets in `core/rig.js` are fitted per body. Hand sockets keep the standard orientation. `saddle` and `saddle2` sit on the back.

## Rendering

One `MeshStandardMaterial` per texture atlas, extended through `onBeforeCompile`. A per-vertex class selects skin, cloth, velvet, silk, leather, metal, hair, fur and so on. Skin scatters each colour channel its own distance, uses two specular lobes broken up by pores, lets light through ears and fingers, and deepens baked creases with expression. Eyes have a refracted iris, a corneal dome and occlusion that follows the lids. Groomed hair is layered strand cards over a solid core, with anisotropic highlights shifted per strand, a blended fringe pass on medium and up, and loose ends that trail the head. Cloth has sheen; solid hair is anisotropic; fur adds instanced shells on low and up. Rim, fill and bounce come from `R.shade`/`R.extend` when the renderer offers them; otherwise `cast.light` (`uRim uFill uSss`) applies. Timing and spring constants are in `runtime/tuning.js`.

## Reusing the runtime

`runtime/` is self-contained apart from three.js. Copy it and call `createLibrary(R, { base: 'assets/folk/', sockets: SOCKETS, hook })`. A look definition is `{ id, look, rig, height, bones: [[name, parent, x, y, z]], helpers, sockets, parts: ['pack/part'], eyes, face, fur, colliders, body }` as in `looks.js`. Skirt chains with two or more links and a `follow` list are draped automatically; `tuck: 1` keeps the legs beneath a closed gown inside it.

| File | Contents |
| --- | --- |
| `library.js` | loading, caching, trimming |
| `figure.js` | assembly, LODs, effects, gaze |
| `face.js` | expression recipes, visemes, blinks, sparse morph blending |
| `motion.js` | correctives, spring chains, long skirts, jiggle, wings |
| `shade.js`, `eyes.js`, `extras.js` | materials |
| `proxy.js` | contact capsules: `fitProxy(def, groups)`, `makeProxy(fig, capsules)` |
| `pack.js` | reader for the meshopt packs |

## Building

Sources are in `tests/shrek-2/cast/`. Characters are sculpted procedurally as signed-distance clay, wrapped in animation topology, painted, rigged and packed. Each lead has a file in `chars/`. `heads.py` holds each lead's own sculpt, made with `sculpt.py`; `grooms.py` holds their hairstyles, groomed with `groom.py` from the strand atlas baked by `strands.py`. `people.py` builds bodies, `hairdos.py` flow fields for hair, `costume.py` outfits and armour, `gowns.py` gowns, hoods and cloaks.

```
pip install numpy scipy pillow xatlas fast_simplification   # plus g++ for kernel.cpp
npm i --prefix /tmp/pw meshoptimizer playwright-core sharp
python3 tests/shrek-2/cast/build.py [shrek puss:cape]
python3 tests/shrek-2/cast/headshot.py /tmp/h.jpg face:0,face:35 fiona:preview   # heads alone
node --test tests/shrek-2/cast/cast.test.mjs
node tests/shrek-2/cast/shoot.mjs shrek /tmp/s.jpg --set turn|face|expr|vis|pose|fx|lineup
```
