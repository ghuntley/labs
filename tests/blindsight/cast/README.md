# cast

Human characters of the Blindsight overhaul. Runtime in `games/blindsight/js/gfx/cast/`, assets in `games/blindsight/assets/people/`.
Bodies not listed in `js/gfx/cast/manifest.js` keep the first cast.

## For `act` and other owners

Every body is a `Body` from `core/figure.js`. `act.attach(body, o)` is called once per figure. If it adds no `face` stage, cast blinks, glances and mouths lines by itself.

`body.id` is overwritten by the View with the actor id. Use `body.meta.model` (`'susanS'`) and `body.meta.person` (`'susan'`).

### Rig
- True T-pose: arms and fingers along ±x, palms down, thumbs toward +z and angled about 40° forward and 15° down. `thumb` is the metacarpal. Fingers curl about -z on the left and +z on the right.
- `twist*`, `uatwist*`, `thtwist*` are driven by cast after the `post` stage (`meta.twist = 'cast'`). Leave them at identity.
- `eyeL`/`eyeR` follow `body.gaze` (clamped to ±0.45 rad yaw, ±0.35 pitch). A rotation left in `pose.q` is added.
- `jaw` is rotated by cast to match the opening (`meta.face.jawRad` at `jawOpen` = 1). Skin and teeth move by morphs, so do not drive it.

### Face
`body.face[channel] = 0..1`. `meta.shapes` lists every channel: all 45 `SHAPES`, `tongueUp`, `tongueOut` and the 15 `VISEMES`.
- Visemes are whole mouth poses including jaw opening. Drive visemes or ARKit mouth shapes; both add up. Viseme weights summing over 1 are normalised, and `PP` closes whatever else is open.
- `mouthClose` works as in ARKit and is clamped to `jawOpen`.
- Lids follow gaze pitch (`meta.face.lids = 'cast'`, full at 0.35 rad). Set `body.autoLids = false` to drive `eyeLookUp/Down` yourself.
- Blinking fades the other lid shapes on that side. Opposing mouth shapes share a budget. Wrinkles follow brows, smiles and frowns.
- `meta.expressiveness` (0.1 for Cunningham) is advice for the animator. Cast does not scale what `act` writes.
- Chelsea's butterfly mark flutters faster and brighter as the face grows livelier; `body.pulse` adds to that.
- `body.faceState` is read-only: `{ jaw, blinkL, blinkR, brow, smile, frown, w }`.

### meta
`{ model, person, age, minor, sex, eye, shapes, expressiveness, sockets, colliders, marks, twist, face, suit?, noHair?, props? }`
- `sockets[name] = { bone, pos, rot? }` in bind space. `body.socket(name)` returns an Object3D on that bone: `handL handR` (grip centre) `pinchL pinchR` `shoulderL shoulderR` `chest back hips head face mouth`, plus `lamp` and `ember` where they exist.
- `colliders`: capsules `{ bone, a, b, r }` in bind space, measured on the clothing.
- `marks`: `mouth chin nose crown centre` in bind space.
- `props`: `{ cigarette: 'ember' }` names things built into the body.
- `body.setLod(n | null)`, `body.parts`, `body.meshes`, `body.skeleton`.

`hub.services.cast`: `{ list(), has(name), load(name), create(def, o), figures, tuning }`.

## Files
- `kit.bin`: topology, three LODs and 47 face shapes shared by every head. Shared maps: `headmap` (occlusion, scattering, thinness), `wrinkle`, `pores`, `eye`, `mouth`, `lash`, `hair`, `fabric`.
- `<person>_head.bin`, `_f.webp` (albedo), `_fn.webp` (normal xy, roughness): one head for all costumes of a person, with its own blink and hair.
- `<model>.bin`, `_b.webp`, `_bn.webp`: one costume.
Arrays are delta coded (`codec.py`, `codec.js`).

## Rebuilding
```
sh tests/blindsight/core/setup.sh && sh tests/blindsight/cast/fetch.sh && . /tmp/bsenv/env.sh
cd tests/blindsight/cast
python fit.py            # fits GNM heads to the portraits in $BS_FACES (about 10 GB of memory)
python build.py [kit] [names]
node shoot.mjs /tmp/a.jpg '[{"who":"susan","a":0.4,"face":{"aa":1}}]'
```
Heads are Google GNM fitted to generated portraits of invented adults, which are projected on as albedo. `head.geometry` refuses a portrait for anyone under 18. Bodies are MakeHuman. Crew clothing and all hair are generated here; civilian suits, trousers and shoes are refitted CC0 MakeHuman garments (`civil.py`).
`fit.py` is safest run one face per process.
