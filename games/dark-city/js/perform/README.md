# perform

Body motion, contact, facial expression and speech. `js/cast/` builds the bodies; this folder moves them.

## Speech

Every voiced line has a track in `assets/perform/speech/<chapter>.bin`: phonemes force-aligned to the recording, stressed beats, phrases, effort and pitch, and a reading of the director's note. The stage passes `s.line` and the figure speaks from the track. Lines without a track fall back to the live `s.lips`, or to a rough track made from the text.

`perform.track(key)` returns `{ dur, segs, beats, phrases, ar, va, k, mood, tint, deliv, cues }` once the chapter is loaded. `speech.js` exports `sample`, `effort`, `pitch` and `beatAt` for reading one.

The mouth is driven in the fourteen Oculus visemes `PP FF TH DD kk CH SS nn RR aa E I O U`. Heads that lack them get a mix of `aa oh oo ee ff press`.

## Acting

Each line gets a plan for the face that speaks it, worked out once from the track and the same on every playing. Feeling swells with the voice and follows an arc that suits the mood; a second feeling named in the director's note colours it or comes forward partway through, and what is left lingers after the line. Brows and head strike on stressed words, eyes look away as a thought is gathered and come back to land it, and blinks gather at the ends of phrases. Eyes lead and the head follows.

Whoever hears a line (`s.heard`) answers it in the face and with small nods. `s.attend` (0..1) says how much they are part of the exchange; `drive` sets it from who is addressed and how near they stand. Eyes rest on the other figure's real eyes and hold there through the pause between lines.

`express.js` holds the families of moods and each character's manner. Strangers keep nearly still.

### Body

Speakers keep their own stance. `drive` drops the talk loop the stage would have chosen, and `body.js` lays the performance over whatever the body is doing: a lean and turn for each phrase, weight shifting between the legs, and one of 28 small hand gestures on some of the stressed words, chosen by feeling, the director's note and the word itself (`self`, `you`, negation, questions). Gestures stay below the chest and inside the shoulders, and grow smaller the closer the camera is (`s.frame`, from `s.cine` and `s.subject`). A hand that holds something is left alone.

`CARRY` in `body.js` gives each character a posture and a manner: Schreber stoops, wrings his hands and limps; Bumstead sags and moves slowly; Strangers keep still and glide. While talking, hands may rest clasped, folded, behind the back and so on. `s.rest` names one outright.

`nod`, `shake`, `sigh`, `laugh`, `turnLook` and `lookAround` are laid over the pose beneath, so a driver keeps hold of the wheel. Other conversational acts play smaller in close frames. A bare-handed `smash` becomes a fist brought down. `act(name, { at, target, thing })` turns the body and sends the hand toward the target.

## Motion

Clips live in `assets/perform/anims.bin`. Besides the poses and acts of `js/core/vocab.js` there are:

- `playGuitar` and `playDrums` (with sticks). Musicians' hands are pinned to the instruments of the club's band stand (`KIT` in `music.js`); `touch` overrides that. Extras posed at a set's `drums` or `guitar` mark with the older stand-in poses take these up by themselves.
- Several takes of `sit`, `sitTable`, `sleepSlump`, `kneel`, `lie`, `work`, `hit`, `hitHeavy`, `stumble`, `knockdown` and `tuneThrow`, and four ways of sleeping on one's feet. Each figure keeps one take of a pose; acts vary. `s.take` or `act(name, { take })` picks one.
- `stand1`–`stand4`, `standHeavy`: calm stances for conversation. `pound`: a fist on a table.

## Contact

Bodies fit themselves to the built set. When a figure settles into a pose, `fit.js` gathers the real triangles around it (`surface.js`) and works out, once:

- **Seats.** The hips rise or sink to the cushion, move forward off a deep sofa or out of a backrest, and the feet stay on the floor and clear of the edge.
- **Tables.** In `sitTable`, and in `sit` when a table is within half a metre, the hands rest on a clear patch of the top and the body leans in as far as it needs. Gestures lift off the table and return to it. `sitSlump` lays arms and head on the top at its real height. `playPiano` finds the keys.
- **Benches, rails, walls, baths.** `work` carries its captured hand motion down onto the bench; `leanRail` sets the forearms on the rail; `leanWall` and `sleepWall` put the back to the wall or window; `sitBath` rests the hands on the rim. Lying and kneeling bodies follow the ground, and kneelers draw back from furniture.
- **Acts.** An aimed act goes to the nearest part or handle of its thing and settles on the real surface. Unaimed `knock`, `openDoor`, `push`, `pull`, `tear` and `pry` find the wall or top in front, a bare `smash` finds the table, `give`, `shove` and `inject` find the person they are meant for, and a `reach` for something on the floor becomes a `pickUp`. The body takes a short step in when that brings the target within reach. An unaimed act follows a guessed surface only within about a metre, so stand the actor 0.5–0.8 m from what they touch.
- **Partners** (`pair.js`). In `embrace`, `hug`, `kiss` and `grapple` hands rest on the other body's surface (`fig.proxy`), and a carrier's hands come up under whoever is `carried`.
- **Feet** (`feet.js`). A planted foot holds its place while walking. Turning or shifting on the spot, the feet step round one at a time. Each foot finds its own height on steps and slopes, and on stairs (ramps to the game) the treads themselves.

Cars, boats, buses and wheelchairs keep their hand-tuned seating (`ride.js`). A set hook that draws a sitter away from where the actor stands, such as up onto a tall stool, is allowed for. `userData.noContact` hides a mesh from fitting and `material.userData.solid` includes a shader material. Hands that an act places itself (`a.hands` in act5) are left alone, and `f.apply`, `f.reachTo`, `f.chain`, `f.palm` and `f.fingers` stay as they are for code that hooks them. `touch(who, 'off')` turns all of this off for one body; any field given in `touch` overrules that part. `fig.fitReport()` says what was found. `min` skips it.

## Contact by hand: `touch`

`touch(who, spec)` from `js/core/dsl.js`, or `touch` in a cast entry, says how a body meets the world. `touch(who)` lets go. Bodies ease in and out over `blend` seconds.

```js
touch('john', 'table')                                   // both hands on the table in front
touch('emma', { seat: 0.52 })                            // sit on a seat 0.52 m above the root
touch('john', { R: [1.2, 1.0, -3.4] })                   // right hand to a world point
touch('john', { R: 'emma:shoulder' })                    // a hand on someone
touch('karl', { seat: 'auto', hands: { on: 'table' }, L: false })
```

Shorthands: `seat table desk counter rail keys wheel glass`, and `off` to stop automatic fitting. A list of specs is merged.

| Field | Meaning |
| --- | --- |
| `seat` | Height of the seat above the root in metres, `'auto'` to measure it, or `{ h, y, fwd, side }` (`y` in world space). Feet stay on the floor. |
| `L`, `R`, `hands` | Where the left, right or both hands go. `false` frees one hand. |
| `feet` | `{ L: [x,y,z], R: [x,y,z] }`, or `false` to leave the legs as posed. |
| `shift` | `[x, y, z]` metres to move the whole body in its own frame. |
| `lean`, `side` | Radians of forward and sideways lean. Without `lean` the body leans as far as a reach needs. |
| `blend` | Seconds to ease in and out (0.4). |
| `auto` | `false` turns off automatic fitting for this body. |

A hand target is a world point `[x, y, z]`, an actor, thing or mark id, `'actor:part'`, a surface name, or an object:

| Field | Meaning |
| --- | --- |
| `at` | World point, id, Object3D, or `fn(fig, s)`. `local: true` reads `at` in the body's own frame (x to its left, y up, z ahead). `anchor` names an anchor of a prop. |
| `on` | `table rail wall glass wheel lap ground auto`: found in the built set. `h` and `d` state height and distance instead. |
| `who`, `part`, `side` | Another actor. Parts: `shoulder arm elbow hand wrist chest back cheek head brow neck waist knee hip`, or any bone. `shoulderL` picks a side. |
| `wheel` | `{ at, r, tilt, turn }` for a steering wheel. |
| `grip` | `flat rest grip fist point pinch keys open hold`. |
| `palm`, `fwd`, `elbow` | Directions in the body's frame (`world: true` for world). `mirror` flips x for the right hand. |
| `off`, `spread` | Offset in metres; half the gap between two hands sharing a target. |
| `play`, `amp` | Motion while touching: `keys type strum fret slide pluck tap drum wipe work`. |
| `snap` | Settle onto the nearest real surface. |
| `w`, `keep` | Strength 0..1; `keep` holds on through acts. |

## Files

- `index.js` `createPerform`, the per-scene driver the stage calls.
- `motion.js`, `face.js`, `contact.js` are mixed into `Figure` (`js/cast/figure.js`).
- `direct.js` who attends to whom in a scene.
- `speech.js` tracks and coarticulated viseme curves. `rig.js` maps controls onto the shapes a head has.
- `express.js` how moods are performed, `score.js` the plan of one line.
- `body.js` posture and gestures, `limbs.js` arm and leg solving, `aim.js` aimed acts, `music.js` instruments.
- `fit.js` automatic fitting, `pair.js` partners, `feet.js` foot locking and ground.
- `surface.js` rays against the built set.
- `anim.js` clips, `held.js` grips, `ride.js` vehicles, `moods.js` expressions, `tuning.js`.

## Rebuilding and checking

```
sh tests/dark-city/perform/speech/setup.sh
cd tests/dark-city/perform/speech && python align.py && python build.py
cd tests/dark-city/perform/art && python fetch.py && blender -b --python extract.py -- /tmp/src && python anims.py
node --test tests/dark-city/perform/*.test.mjs
node tests/dark-city/perform/shoot.mjs /tmp/out specs.json [--clip]
node tests/dark-city/perform/survey.mjs /tmp/contact.json [chapter...]     # OFF=1 without fitting
node tests/dark-city/perform/inspect.mjs /tmp/out tests/dark-city/perform/review/contact.json [--off]
```

`survey.mjs` plays the story and measures gaps and penetration for every posed body; `inspect.mjs` photographs them.

`tests/dark-city/perform/dev.html?line=limbo/warning.1` plays a line in a plain studio.
