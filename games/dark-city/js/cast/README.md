# cast

Characters, costumes, faces and animation. Implements the `cast` interface in the shared contract.

```js
const cast = await createCast(R, { props });   // props optional: an existing prop library for held things
const fig = await cast.create('john', { hero: true });
```

## Cast

- `preload(ids)`, `create(id, { hero, seed, state, shadows, hairColor, ghost, imply })`, `crowd(n, o)`, `trim(keep)`, `dispose()`.
- `has(id)`, `ids()`: who has been built. Every id in `CAST` is, along with the passers-by `folk1`–`folk8`. Unknown ids fall back to a relative or a passer-by of the right height.
- `hero` keeps full detail at any distance. On the `low` tier only three others do at a time, the nearest and whoever speaks (`lodBudget` in `tuning.js`). `imply: false` stops poses from supplying their own props.
- Distances that govern detail and the moving face are judged through the lens: `fig.dist` shrinks as `R.camera.fov` narrows below 50°, on every tier. `fig.range` is the true distance.
- `useProps(props)`: take held things from this library. Without it a private one is made on first use.
- `light({ rim, fill, glow })`: rim and fill on figures under the plain renderer, and the colour of the tuning glow.
- Unused characters are released automatically when the next scene preloads.

## Figure

- `root`, `height`, `id`, `state`, `update(dt, s)`, `act(name, { rate, hold })`, `duration(name)`, `bone(name, out)`, `attach(slot, obj)`, `hold(id, slot)`, `teleport()`, `dispose()`.
- `hat` is true for a figure in a hat.
- `stop()` releases a held act. `busy` is true while an act plays. `bones` and `B` expose the skeleton.
- `bone` also knows `mouth`, `eyes` and every skeleton bone (`upperChest`, `footL`, ...). `head` is between the eyes.
- Slots: `handR` (default), `handL`, `head`, `mouth`, `chest`, `back`, `hips`, or a bone name.
- Held things follow the frames of the prop library and settle to suit the pose: papers turn to the reader, a receiver meets the ear, a broom passes through both hands, a shotgun rests across a sitter's lap.
- With empty hands, `holdPhone`, `read`, `write`, `smoke`, `drink` and `sweep` supply a phone, papers, a pencil, a cigarette, a cup and a broom, and `write` a notebook for the other hand.
- `s` also takes `rate` (pose playback speed). `wind` may be a number or a world vector.
- `fade` runs from 0 (solid) to 1 (gone). Partway, a figure becomes a faint, pale presence that thins toward the feet. The hero fades plainly, as when the camera crowds in, unless created with `ghost: true`.

## Conventions

- `sit*`, `sleepSlump`, `playPiano`, `row`: root on the floor under the seat, seat at 0.45 m.
- `lie*`: on the back along Z, centred on the root, head toward -Z.
- `hang`: the ledge is 1.8 m above and 0.25 m ahead of the root.
- `tread`, `swim`: the water surface is 1.1 m above the root.
- `carried`: shares the root of the figure in `carryBody`, and stays carried while that root moves or the body sleeps. On the move, `carryBody` walks with the `carry` gait.
- `playAccordion` stands. With an accordion in hand, `overlay: 'playAccordion'` over any seated pose, or `sitDrive`, plays it on the lap (`sitAccordion`).
- `embrace`: two figures embracing within 0.9 m of each other step in to meet.
- `hostage`: whoever stands idle or talking within 0.9 m behind, facing the same way with a knife in hand, steps up, holds the shoulder and lays the blade before the throat. Any other pose lets go.
- `sing` moves the mouth through held notes.
- A sitter whose root lies under a seat of a vehicle (`userData.kind` and `seats`) beside it in the scene rides in it: feet on the floor, coat tucked in, head under the roof, hands on the wheel or the oars. `s.ride = false` turns this off.
- `knockdown`, `fallBack`, `collapse` hold their last frame unless `hold: false`. A fall flows on into a `lie*` pose, and any other change of pose gets the figure up again.
- An act done seated, kneeling, lying, afloat or on the move keeps to the upper body.
- Extra poses: `idle3 sadIdle proud angryIdle still stoop elder sit2 kneel2 sleepStand2 sleepCounter talkAlien`. Extra gaits: `jog stroll`.

## Face shapes

`kit.shapes` names every shape and `kit.S[name]` indexes it in the weights handed to `fig.showFace(w)`. `L` and `R` are the figure's own sides.

- Visemes: `PP FF TH DD kk CH SS nn RR aa E I O U` (`VISEMES` in `expr.js`). Each includes its own jaw opening and tongue pose. `PP` seals the lips over any other opening.
- Older shapes: `blink aa oh oo ee ff jaw smileL smileR frown press stretch sneer sneerL browDown browIn browUpL browUpR wide squint lookDown lookUp`.
- One side at a time: `blinkL blinkR frownL frownR pressL pressR stretchL stretchR sneerR browDownL browDownR browInL browInR wideL wideR squintL squintR`.
- More: `browOuterL/R cheekL/R puffL/R lipUpL/R lipDownL/R dimpleL/R flare pucker funnel rollUp rollLow chin mouthL mouthR mouthClose jawL jawR jawFwd tongueUp tongueOut neckTense`. `mouthClose` seals the lips over an open `jaw`.
- Correctives for combinations and the creases of the skin follow automatically.

## Scanned heads

Faces marked `g` in `kit.json` share one topology taken from the Google GNM head (`head_g.bin`), seated on the `m` and `f` frames. Each has its own shape, lid closure, albedo (`f/<id>.webp`), normal and roughness (`_n`) and cavity, micro detail and oil (`_m`). `skin.js` shades them: pre-integrated scattering, two specular lobes, light through the ears, creases raised by expression, eyes with a refracted iris shaded by the lids and holding the image of each lamp, and teeth, gums and tongue. On `high` and `ultra`, and for the hero on `medium`, lashes are blended in a pass of their own (`fig.lashes`). Other faces keep the older heads.

Each viseme of these heads parts the lips by a set distance at full weight (`GAP` in `gexpr.py`): `aa` 20 mm, `O` 15, `E` 14, `I` 10, `U` 8, consonants 5.5 to 9.5. `node tests/dark-city/cast/lips.mjs [id,id]` measures them and what speech makes of them.

Spectacles made for one face (`on: 'own'` in the kit) carry `lens`, from which `lens.js` draws their glass from `medium` up (`fig.lens`).

## Groomed hair

Hair built by `groom.py` carries guide locks beside its mesh. On `high` and `ultra` the two or three nearest figures (`strandM`, `strandMax` in `tuning.js`) wear real strands grown about those guides (`strands.js`). Everyone else, and every lower tier, wears a shell with thousands of strands baked into its texture, a soft hairline and cards over it. `fig.stranded` tells which is shown; `dev.html?cards` shows the cards.

## Body proxy

`fig.proxy` is the outer surface of the dressed body, measured from its meshes on first use. Loose coat tails, skirts, hair and hats are left out. Points are `THREE.Vector3` in world space, or in body space (that of `chain()` and `reachTo()`) after `proxy.space = 'body'`. `only` limits a query to a part, a list of parts, or a group: `torso armL armR arms legL legR legs body`.

- `capsules`: `[{ name, bone, a, b, r, rx, rz }]` in bone space, for `pelvis belly chest neck head` and `upperArm foreArm hand thigh shin foot` + `L`/`R`.
- `distance(p, only)`: signed metres, negative inside. `closest(p, only)` → `{ d, point, normal, part, bone }`.
- `raycast(from, dir, max, only)` → `{ t, point, normal, part, bone }` or null. `push(p, r, only)` moves `p` clear. `lowest(only, up)` → `{ point, part }`.
- `at(name, out)`, `local(name, out)` and `boneOf(name)` for `seat back chest belly crown chin mouth` and `palm elbow knee sole shoulder` + `L`/`R`.
- `hold(fn)` reads the pose once for all queries inside `fn`.

## Crowds

`crowd(n, { area, paths, seed, kind, still, pose, wet, wind, exact })`. `area` is `[x0, z0, x1, z1]`. With `paths`, people keep to them. `kind` is `street night day rich club work police strangers bath children`, a cast id or a list of ids. `still` is the share standing about. `update(dt, { frozen, wet, wind })`; `figures` lists the members, which may also be placed and updated one by one.

`await cast.load(id, { crowd: true })` gives the shared parts of one kind of person: `geo`, `headGeo`, `hair` (geometries), `mats` (`cloth head hair`), `face`, `def`, `fr`, `height`. `cast.spawn(id, parts, o)` makes a figure from them. Parts loaded this way are kept until `cast.unload(parts)` gives them back, once for each `load`. `cast.kit` is the decoded kit and `cast.anims` the animation.

## Files

`kit.js` loading and the shared garment atlas, `build.js` assembly, `shade.js` materials, `skin.js` the scanned heads, `strands.js` groomed hair, `lens.js` spectacle glass, `figure.js` the skeleton, meshes and swinging cloth, `expr.js` the face rig, `proxy.js`, `crowd.js`, `tuning.js`. Motion and expression live in `../perform/`.

## Rebuilding and checking

Scripts are in `tests/dark-city/cast/art/`. They need Python with numpy, scipy, Pillow, numba and fast-simplification, and Blender. Sources go to `$DC_SRC` (`/tmp/src`), caches to `$DC_WORK` (`/tmp/work`).

```
python fetch.py
blender -b --python extract_rb.py -- /tmp/src
python build.py                 # or: python build.py wear only=m_overcoat
```

The scanned heads also need opencv, pyarrow, ai-edge-litert, the GNM package (`pip install -e /tmp/src/gnm`) and meshoptimizer (`npm i --prefix /tmp/pw meshoptimizer`).

```
blender -b /tmp/src/vit/char.blend -P extract_vit.py
python build.py ghead faces only=john,schreber   # fetches and fits the portraits named in people.py
```

`people.py` describes them, `portraits.py` fetches portraits, `gnmfit.py` fits a head to them, `gface.py` and `gskin.py` make shape and skin, `gkit.py`, `gexpr.py` and `gparts.py` the shared head, its shapes and maps.

`roster.py` says who is who and what they wear. `wardrobe.py` lists garments made with `tailor.py`, `garb.py`, `cut.py`, `skin.py` and `hats.py`. `face.py` and `head.py` make faces, `groom.py`, `coif.py` and `hair.py` hair.

- `node --test tests/dark-city/cast/cast.test.mjs`
- `tests/dark-city/cast/dev.html?ids=john,emma&pose=sit` shows any character, pose, act or mood. `?sheet=cast&view=bust` lays out a contact sheet, `?sheet=shapes&only=PP,aa,jaw%2BsmileL` face shapes, and `?rig=three` lights the face as a staged shot would.
- `node tests/dark-city/cast/shots.mjs /tmp/out 'ids=john&view=face'` renders stills, and `turn.mjs` several from one loading.
- `Q=low node tests/dark-city/cast/cost.mjs` measures draw calls, triangles, CPU time and memory in crowded scenes of the game.
