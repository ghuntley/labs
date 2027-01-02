# cast

Characters, hand props and crowds. `await createCast(R)` returns `{preload, create, prop, crowd, ready, trim, list, dispose}`.

- `create(id, {seed, hero, lod})` → Figure with every member of the contract. `id` is `'neo'` or `'neo:coat'`. Costumes in `roster.js` work even before `CAST` lists them.
- `trim()` releases characters and textures nobody is using. The shell calls it between chapters.
- `setFace({expr: w, blink})` accepts all `FACES` plus `jaw`, `browUp`. Without a `blink` key the figure blinks by itself.
- `setMouth(open, viseme)` accepts `sil A E I O U M F L S C` and common Oculus names. With no viseme it cycles shapes.
- Eye darts are added on top of whatever rotation the animator writes to `eyeL`/`eyeR`, and wide glances are eased in (`gaze*` in `tuning.js`). `jaw` is driven by the figure.
- `setEffect(name, v)` supports every `BODY_FX`, plus `coatOpen` (0..1), `coatPart` (-1..1) and `glowColor`.
- Open coats part around the legs by themselves (`parting.js`). In kicks and deep lunges the front panel on that side falls beside or behind the raised leg; in the reclined `matrix_dodge` pose both fronts drop off the hips and the coat hangs behind the legs. It follows the pose, works on every tier and keeps up in slow motion. Standing, walking, sitting and lying are unaffected, as are skirts, robes and coats worn with nothing underneath (`apoc:coat`).
  `actor.effect('coatPart', v)` overrides it: 0 is automatic, 0..1 forces both fronts open in any pose, -1..0 suppresses it. Thresholds are the `coat*` entries in `tuning.js`.
- `setWind(v)` takes a number, `[x,y,z]` or Vector3 in m/s; `null` returns to `ctx.wind`.
- `setLod(n)` fixes LOD 0..2; `null` restores automatic selection.
- `prop(id)` → Object3D for every `HAND_PROPS` id. Attached through `fig.attach`, it seats itself in the hand. `battery` is pinched between thumb and index, and the figure poses those fingers while it is held.
- `crowd(n, {kind, anim, seed, colors, lanes, area, shadow, variants, exact})` → `{object, count, set(i, pos, yaw, phase), update(dt), anim(i, clip), show(i, on), get(i), frozen, dispose}`.
  `kind`: `city business market club`. `anim`: `idle walk run dance dance2 talk`. `phase` is radians. With `lanes: [{a, b, w, still}]` or `area: [x0,z0,x1,z1]` the crowd places and moves itself.
  A business crowd of eight or more built from a single `variants` entry is spread over close relatives, and pale tops over dark legs are redressed on some women. `exact: true` keeps exactly what was asked.

## Body shape
`fig.shape` describes the outer surface of the dressed body, for placing hands and keeping bodies apart. It is measured from the skin and the clothing over it the first time it is read (about 10 ms, shared between figures in the same outfit). Loose coat tails, skirts and hair are left out.
- Queries take and return world-space points, as Vector3 or `[x, y, z]`. The pose is read from the bones once per frame; call `shape.sync()` after moving bones within a frame.
- `shape.pose(index, pos, quat)` uses a pose of your own instead: `index` maps bone names to slots, `pos` holds 3 and `quat` 4 (x, y, z, w) numbers per slot. Queries then answer in that space until `sync()`.
- `distance(p, only?)` signed distance in metres, negative inside.
- `closest(p, only?, out?)` → `{d, point, normal, part, bone}`.
- `raycast(from, dir, max = 2, only?, out?)` → the same plus `t`, or null.
- `push(p, r = 0, only?)` moves `p` out to `r` from the surface and returns how far.
- `only` limits a query to one part, a list of parts, `'torso'`, or a predicate on part names. Parts are named after their bones: `hips spine chest upperChest neck head` and `upperArm foreArm hand thigh shin foot` + `L`/`R`.
- `at(name, out?)` → a named place: `chest belly back lowerBack throat nape crown backOfHead mouth chin nose brow`, and with `L`/`R`: `cheek ear shoulder blade waist hip seat neck palm handBack elbow knee lap sole`.
- In bone space, with no pose: `shape.local(part, p, out?)`, `shape.points[name]` = `{bone, p, n}`, and `shape.capsules` = `[{part, bone, a, b, r}]` for simple collision. `shape.parts[i].mean` is the mean radius and `.cloth` the thickness clothing adds.

## Face channels
`setFace({name: weight})`. `FACE_CHANNELS` (also `cast.faceChannels`) lists them. Weights run 0..1.
- Expressions beyond `FACES`: `shout strain doubt contempt worry relief tired laugh wince resolve`. Expressions share one budget.
- Actions add on top of expressions: `browUp browDown browInner browOuter squint widen lid` (lowers the upper lid) `cheek sneer smileC` (corner of the mouth) `frown stretch lipUp lipDown press pucker chin puff mouthLeft mouthRight jawFwd flare`.
- One side only: add `L` or `R` (the character's own left or right) to an action in `FACE_CHANNELS.sided` or to any expression, as in `browUpL`, `smileCR`, `lidL`, `smileL`.
- `asym` -1..1 favours the left (+) or right (-) side in every expression. Left out, each character has a slight lean of their own.
- `emphasis` 0..1 lifts the brows on a stressed word, or drives them down in an angry face.
- Speech moves brows, cheeks and lids by itself. `TUNING.speechLife = 0` turns that off.

## Faces and lenses
- The heads of the principals and, increasingly, the supporting cast are fitted to portraits of invented people and carry their own maps in `assets/cast/face/`: `<head>.webp` albedo, `_n` normal and cavity, `_m` occlusion, roughness and the hair in the photo. They load small and sharpen together for a few close-ups at a time, up to 2048 px on desktop. Other heads share the maps in `skin/`.
- `eyes.js` shades the eyes: a cornea that refracts onto a dished iris and gathers light on its far side (`eyeCaustic`), and a wet surface that mirrors the surroundings (`eyeMirror`) and a catchlight (`eyeGlint`).
- Skin has two specular lobes (`skinSpec`, `skinLampSpec`) and catches light in its fine hair at grazing angles (`skinFuzz`). Expressions raise folds on each side of the face separately (`wrinkles`), and each eye is shaded by its own lids.
- `skinlight.js` meters the light on each face once per frame and applies one exposure gain and colour balance to the whole face. Where the light is flat, part of it is gathered into a soft key whose shadows over brow, nose and lips are baked. `exposure.js` follows `R.exposure` and takes back part of the tint `R.grade` puts on skin. Tunables are the `skin*` entries in `tuning.js`.
- `lens.js` holds what sunglasses mirror in proportion to the light on the face, so lenses stay dark in bright or featureless surroundings (`lens*`). The `glassesLens` mesh keeps its name and size.
- Light spreads under the skin past the edge of shadows (`skinScatter`, `skinBleed`). Light from behind shines red through ears, the wings of the nose and fingers (`skinThrough`). Under the game renderer that back light is measured with the rest of the light on the face.
- The renderer's rim light on skin is taken over in `skinlight.js` (`skinRim`): held near the outline, in proportion to the light on the face, with its sheen tinted by the skin. It also feeds the light through the ears.
- Lighting added by another package just before `vec3 totalDiffuse = …` in a character's fragment shader still applies on top. `cAO`, `C_SKIN`, `C_EYE` and `C_HAIR` are defined there. Eyes take light added that way softly, with some fill, and keep their catchlight in proportion to it (`eyeLate`); when the splice declares the finale's `finP0..finP2` key they answer that key directly. Inside the mouth the light is soft and even, and teeth are lit as one curved row (`mouthLight`).
- `FX_SLOTS` and the `L.range` layout of `fig.headPart` and `fig.lods[]` are stable; fx and rescue read them.
- For a separate hair layer (`groom/`): `cast.ctx`, `C.assemble`, `C.dress`, `C.release`, `fig.mesh`, `fig.mat`, `fig.lightU`, `fig.headU`, `fig.onFace`, `fig.face.P`/`base`, the `K.face` topology and `A.hairs`/`A.scalp` stay stable. On photographed faces `fig.headU.uFace.value.y` (0..1) takes the brows in the photo away.

## Surface finish
`surface.js` finishes clothing, hand props and glasses frames. `finishLevel(detail, handheld)` picks the cost: none on `min`, light on `low` and on phones at `medium`, full elsewhere. Character materials set `userData.finish = false` so that the renderer's set finish leaves them alone.
- Fabric grain (`assets/cast/fabric/`) is projected in metres over the bind pose, with sleeves turned upright as separate panels, because many garment UVs are stretched. Coarse fabrics listed in `RELIEF` store height, which shades their hollows. Strength: `clothDetail`.
- One shared tile, `assets/cast/fx/marks.webp`, holds smudges, scratches, creases and grime. Each material family (`KINDS` in `materials.js`) answers differently: cloth fades and fuzzes, leather rubs through to paler hide, vinyl and metal pick up smudges and scratches. Strength: `clothMarks`, `clothWear`.
- Every garment carries per-vertex marks for hems and edges and for places that rub (elbows, knees, seat, shoulders, toes), computed by `tests/the-matrix/cast/build/scuff.py`.
- A material takes `k` (family), `imp` (imperfections) and `wear` (weathering). Footwear wears more, and `aged` on a roster entry or costume, or `AGED` in `roster.js`, ages a whole outfit.
- `geom.js` rounds hard edges of props (`propBevel`) and marks them for wear (`propWear`). `WEAR` in `props.js` sets how much each prop shows; food and pills show none.
- Crowd figures get roughness and sheen per body part and per person, chosen from `iLook.z`, so code that drives the instance buffers directly keeps it.
- `neo_shirt` is cut closer over the shoulders than the body beneath, and the skin there draws in to match. When a scene lays that clothing over another figure by adding a skinned mesh with its material to the figure's `root`, that figure's shoulders draw in too for as long as the mesh stays.

Preview: `tests/the-matrix/cast/viewer.html` and `shoot.mjs`.
