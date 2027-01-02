# People

`createPeople(R)` supplies the human cast, their animation and background crowds.

- `load(ids, clips)` preloads looks such as `'stu:rough'`. `create(actor)` returns at once and fills in when its files arrive. `ready()` settles when everything asked for so far has arrived. `trim()` frees whatever no figure is using.
- A figure has `root`, `height`, `socket(name)`, `attach(name, obj)`, `wear(look)`, `update(dt, actor, ctx)`, `reset()` and `dispose()`. Sockets are `R L head chest back`. `chest` sits at the base of a carried baby, snug against the body and facing forward.
- Generic `man`, `woman`, `kid` and `teen` vary with `actor.seed`.

## Animation

Every clip in `CLIPS` is defined in `acting.js`. Captured motion (`anims.bin`) is shaped by authored motion written against the vocabulary in `poser.js`, so hands land on the same spots on any build.

- Locomotion blends by speed and follows `actor.gait`. `push`, `drag`, `carry_walk` and `sneak` work as a pose or a gait.
- Upper-body gestures layer over any pose. Speaking adds gestures that suit the line's mood.
- Seated, lying and fallen poses keep the eyes near `Actor.eye`. `get_up` after `fall_front` or `lie_front` rises from face down.
- Seated hands rest on the lap, on the table found in the scenery in front of the sitter, or on the steering wheel of the car being driven (`seated.js`, `around.js`). A sitter leans and slides forward a little to reach; when the table is out of reach the hands go to the lap. Seated speakers lift one hand now and then.
- Held items follow `userData.grip` (`upright flat point swing hang tray palm wear`). `holds.js` keeps a copy of the props table so hands are ready at once. Broad items and bouquets take both hands.
- `hug`, `kiss`, `handshake` and `high_five` close the gap to whoever stands in front.
- `clips.js` restates the lengths and contact times of the strike clips.
- Faces follow `actor.face`. `gaze.js` moves the eyes in saccades whose duration grows with their size, scans another face from eye to eye to mouth, and blinks with a quick close and a slower opening. The eyes converge on what they look at. Speech comes from `actor.line.lips`: all fifteen visemes, full closures on m, b and p, and a restrained jaw. Without a track, faces fall back to `actor.mouth` with `actor.line.viseme` or the line's text. Each head's mouth shapes are measured so that every face opens about `mouthOpenM`.
- `speech.js` maps visemes to movements and gives each `line.mood` its own colouring, scaled by `line.power` and nudged by words in `line.dir`. Stressed beats move brows, lids and head. Speakers glance away while gathering a thought, the eyes lead the head, and people nearby react to `ctx.line`. `feel.on.perform` turns this off.

## Fitted heads

Phil, Stu, Alan, Doug and the principal supporting cast (Jade, Chow, Tracy, Melissa, Sid and the Champ) wear heads fitted to generated portraits of invented adults (`leads.py`, `portrait.py`). Each has its own colour, normal, roughness and occlusion maps, 36 facial shapes, eyes with an iris refracted through the cornea, a catchlight, lid shade and a wet line along the lower lid, lashes, separate teeth and tongue, and hair grown as strands and carried on layered cards. `skin.js` shades them: scattering that follows curvature, soft warm-edged shadows, a little light through ears, two specular lobes, pores, and wrinkles that deepen with the expression.

Long hair (`locks.py`) is combed from a part and falls over the chest and back, passing from the head to the chest below the shoulders. On `high` and `ultra` the nearest leads, Jade and Chow wear real strands for hair, beard and brows. `fibres.py` stores guide strands in `hd/<head>_g.bin`; `fibres.js` grows the rest around them at load and draws each as a ribbon facing the camera. Beard and brow strands follow the face. A thin layer of cards stays beneath, and cards take over beyond `strandM` and in mirrors.

## Marks

Every entry in `MARKS` shows. `sweat dirt sunburn bruise tooth flash` are drawn in the shader; the rest are fitted geometry. Straps and the baby carrier are laid on the clothes of the body wearing them, and the carrier is sized to the baby model in use. `shades_on` and `shades_off` put sunglasses on or take them off until the `shades` mark next changes or the actor is moved.

## Crowds

`crowd(n, { kind, area: [x0, z0, x1, z1], y, seed, seat, walk })` returns `{ root, set, update, dispose }`. `kind` is `tourist`, `street`, `casino`, `wedding`, `school`, `staff` (waiters and valets), `waiter` or `valet`. A known `dress` overrides `kind`. Loose extras stroll and chat inside the area, avoiding collision where the area lies inside the place. `set(i, [x, y, z], heading, clip)` pins one extra and plays any clip. Seats are 0.6 m in a casino and 0.45 m elsewhere unless `seat` says otherwise; `walk` is the share of loose extras that stroll. A crowd draws in at most two batches.

## Cost

`detail.js` shares a budget among the figures on screen. The nearest and most important keep full detail, shadows and blended hair; extras drop to the cheaper level sooner. Shadows are cast by the cheaper level, and only near the camera.

Fitted heads have three levels of detail. `low` and `medium` use the middle one and 1K maps; `high` and `ultra` load the 2K maps from `assets/people/hd/` and show the finest mesh on the `fineMax` nearest figures in frame within `fineM`. Real strands are limited by `strandMax` and thin out with distance. Mirrors draw the middle level without blended hair, and only a close shadow map gets more than the far level.

## Tuning

`tuning.js` (`people.feel`) holds blend times, gaze limits, detail distances and switches for breathing, weight shifts, fidgets and the like.

## Rebuilding

Scripts live in `tests/the-hangover/people/`. They need Python 3 with numpy, scipy, OpenCV and Pillow, a C compiler, Blender and `npm i --prefix /tmp/pw meshoptimizer playwright-core`.

```
python3 fetch.py                                  # sources into $CAST_SRC (/tmp/cast)
blender -b --python mocap.py -- /tmp/cast
python3 anims.py
python3 fetch.py gnm && PYTHONPATH=/tmp/cast/gnm python3 fitface.py [names]   # only to refit portraits; needs GNM's predict extra
python3 build.py [names or prefixes*] [-j 4]
node --test tests/the-hangover/people/people.test.mjs
node tests/the-hangover/people/shoot.mjs tests/the-hangover/people/sheets.mjs --only leads
node tests/the-hangover/people/scenes.mjs --only lockup,wedding
```
