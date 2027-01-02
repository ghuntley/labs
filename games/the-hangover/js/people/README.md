# People

`createPeople(R)` supplies the human cast, their animation and background crowds.

- `load(ids, clips)` preloads looks such as `'stu:rough'`. `create(actor)` returns at once and fills in when its files arrive. `ready()` settles when everything asked for so far has arrived. `trim()` frees whatever no figure is using.
- A figure has `root`, `height`, `socket(name)`, `attach(name, obj)`, `wear(look)`, `update(dt, actor, ctx)`, `reset()` and `dispose()`. Sockets are `R L head chest back`. `chest` sits at the base of a carried baby and faces forward.
- Generic `man`, `woman`, `kid` and `teen` vary with `actor.seed`.

## Animation

Every clip in `CLIPS` is defined in `acting.js`. Captured motion (`anims.bin`) is shaped by authored motion written against the vocabulary in `poser.js`, so hands land on the same spots on any build.

- Locomotion blends by speed and follows `actor.gait`. `push`, `drag`, `carry_walk` and `sneak` work as a pose or a gait.
- Upper-body gestures layer over any pose. Speaking adds gestures that suit the line's mood.
- Seated, lying and fallen poses keep the eyes near `Actor.eye`. `get_up` after `fall_front` or `lie_front` rises from face down.
- `hug`, `kiss`, `handshake` and `high_five` close the gap to whoever stands in front.
- `clips.js` restates the lengths and contact times of the strike clips.
- Faces follow `actor.face`, blink, glance about and lip-sync from `actor.mouth` with `actor.line.viseme` or the line's text.

## Marks

Every entry in `MARKS` shows. `sweat dirt sunburn bruise tooth flash` are drawn in the shader; the rest are fitted geometry. `shades_on` and `shades_off` put sunglasses on or take them off until the `shades` mark next changes or the actor is moved.

## Crowds

`crowd(n, { kind, area: [x0, z0, x1, z1], y, seed, seat, walk })` returns `{ root, set, update, dispose }`. `kind` is `tourist`, `street`, `casino`, `wedding` or `school`. Loose extras stroll and chat inside the area, avoiding collision where the area lies inside the place. `set(i, [x, y, z], heading, clip)` pins one extra and plays any clip. Seats are 0.6 m in a casino and 0.45 m elsewhere unless `seat` says otherwise; `walk` is the share of loose extras that stroll. A crowd draws in at most two batches.

## Tuning

`tuning.js` (`people.feel`) holds blend times, gaze limits, detail distances and switches for breathing, weight shifts, fidgets and the like.

## Rebuilding

Scripts live in `tests/the-hangover/people/`. They need Python 3 with numpy, scipy and Pillow, a C compiler, Blender and `npm i --prefix /tmp/pw meshoptimizer playwright-core`.

```
python3 fetch.py                                  # sources into $CAST_SRC (/tmp/cast)
blender -b --python mocap.py -- /tmp/cast
python3 anims.py
python3 build.py [names or prefixes*] [-j 4]
node --test tests/the-hangover/people/people.test.mjs
node tests/the-hangover/people/shoot.mjs tests/the-hangover/people/sheets.mjs --only leads
node tests/the-hangover/people/scenes.mjs --only lockup,wedding
```
