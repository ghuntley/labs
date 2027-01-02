# folk: supporting cast, crowds and hand props

`createCast(R, cast)` builds every `CAST` entry owned by `folk` on the shared runtime in `heroes/shared/`, and adds `prop(id)` and `crowd(n, o)`.

## Characters

`cast.js` maps characters and costumes to models. Groups (villagers, townsfolk, knights, guards, Merry Men, dwarves, witches, fairies) vary in build, clothing and colour with `seed`.

- **Magic Mirror:** `actor.data.picture = 'bachelorettes' | 'cinderella' | 'snowwhite' | 'fiona'` or an asset path shows a picture in the glass; clear it to bring the face back. `data.keepFace` keeps the face over it and `data.hideFace` hides the face. In `g.paint`, `V.figure(actor).show(textureOrRenderTarget, { fit, bright, flipY, keepFace })`.
- **Bird and critters** animate themselves and understand every clip. `fx('inflate', v)` swells them.
- **Pinocchio:** `fx('nose', v)` grows the nose.

## Crowds

```js
const C = cast.crowd(60, { kind: 'duloc', mood: 'cheer', seed: 3 });
root.add(C.object);
C.set(i, [x, y, z], yaw);   // feet, or the floor under the seat
C.mood('gasp');             // everyone, or C.mood('gasp', i)
C.update(dt);               // every frame
C.dispose();
```

- Kinds: `duloc wedding village knights fairytale party`.
- Moods: `idle cheer laugh gasp sit dance walk`, plus `clap boo aww cower` and the seated `sit_cheer sit_clap sit_laugh sit_gasp sit_aww sit_boo`. `walk` walks on the spot; move figures with `set`.
- Options: `area: [x0, z0, x1, z1]` with `y`, `face: [x, z]` or `yaw` scatters figures; `seat` is the seat height (0.48 m); `seated` marks spots on benches, so figures step forward when they stand (default when the first mood is seated); `each` gathers that many figures round each spot, `gap` metres apart; `scale`; `shadows: false`.
- Spots at height 0 on open terrain settle onto the ground; `ground: false` prevents that.
- `C.look([x, y, z] | null)` turns heads. `C.show(i, false)` hides one figure. `C.object.visible` hides all.
- In the story kit: `look: { crowds: [{ kind, mood, spots, o: { each: 3 } }] }`.

A whole crowd draws once per level of detail. Figures are culled and change detail individually.

## Hand props

`cast.prop(id)` returns a model for every id in `HAND_PROPS`, or `null`. Scenes use `actor.hold(id, socket)`.

- Held props follow the grip convention in `engine/rig.js` and set `userData.grip`. They scale with their holder.
- `chair` and `accordion` sit between both hands. Pages and books face the reader and `card` faces outward. Lanterns, helmets, sacks and balloons hang or float plumb. Poles rest on the ground. Food meets the mouth during `eat`.
- Creatures carry props crosswise in the mouth.
- `torch`, `candle`, `earwax_candle` and `lantern` expose `userData.flame`, an `Object3D` where the flame burns. The effects module lights it.
- Unheld, a prop stands upright on its base, so the same ids work as `model` for world props.

## Building and testing

`bash tests/shrek/folk/build.sh [people armor creatures named critters props crowd]` rebuilds the assets (setup in `heroes/README.md`).
Review with `node tests/shrek/heroes/snap.mjs props all`, `held shrek --props chair,tankard:drink` and `crowd wedding --moods sit,cheer`.
Tests: `node --test tests/shrek/folk/folk.test.mjs`. Feel values are in `tune.js`.
