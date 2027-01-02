# Animation

`js/cast/anim/` moves the bodies `js/cast/actor.js` draws. Scenes need do nothing new: every move keeps its name, duration and parameters, and people in conversation act on their own.

## For scene authors

Leave people in `idle`, `sit`, `sitSlouch`, `sitForward` and the other conversational moves while they talk. `Cast.acting(f, want)` keeps that move and the acting layer performs each line over it, so there is no need to switch to `talk` or `sitTalk`.

Parameters read from `person.v`:

| Parameter | Effect |
| --- | --- |
| `posture` | Holds one way of sitting, a key of `WAYS` in `ways.js` (`sprawl`, `wide`, `perch`, `lean`, `folded`, `forearms`, `bar`, `ride`, `wheel1` ...). |
| `stance` | Holds one way of standing, a key of `STANCES` in `stance.js` (`slump`, `planted`, `akimbo`, `keen`, `folded`, `grave` ...). |
| `mirror` | Mirrors the held `posture` or `stance`. |
| `still` | Turns the acting layer off for this person; the plain move plays. |
| `seat` | Seat height, as before. Without it the height is measured from the set. |

The mood and direction of a line choose how it is carried (`styles.js`). Words in the direction such as *whispering*, *lecturing*, *rambling*, *jabbing*, *chopping*, *pounding* or *dismissive* change the delivery or call for a particular stroke.

`point`, `fist`, `shrug`, `nod`, `yes`, `no`, `headshake`, `clap`, `laughOnce`, `offerUp`, `flinch`, `gasp`, `facepalm` and `slam` are performed by `beats.js`. `slam` lands 0.25 s in (`BEAT.slamSec`) on the table, armrest, wheel or thigh at hand. `drink`, `eat` and `toast` (`sip.js`) fill the time given to `person.act()` between 1 and 4 s, with the rim at the lips from about 40% of the way through. A point goes toward whoever the person looks at, with the nearer hand. `fist` is a pump of triumph in glad moods or outside talk, and an emphatic blow in an argument.

In conversation the torso turns partway toward whoever is attended to, the head goes no more than about 45° beyond the chest (and about 50° from the way a seat faces), and the eyes cover the rest. Tuning is in `TUNE` (`animator.js`) and `ACT` (`acting.js`).

### Moves written by scenes

A move registered in `MOVES` (`lib.js`) may carry `room` to say how much of the body the acting layer may use: the name of a move in `rooms.js` to copy, `false` for none, or `{ torso, head, arms: [l, r], one, keep, turn, hot }`. Without it a scene's move gets a little head and torso motion and its hands stay put.

Moves defined here with `scene: true` replace a scene's move of the same name. So far: `sitArms sitBall sitPolish sitSprawl sitHunch sitDespair sitTurned sitStoolPhone sitCarPhone`.

## Parts

| File | Role |
| --- | --- |
| `animator.js` | Chooses and blends moves, walks, layers gestures, turns the head. |
| `acting.js` | Reads `f.perf`. Picks a captured phrase per line, times its strokes to stressed words, prepares, listens, reacts, fidgets. Tuning in `ACT`. |
| `styles.js`, `manner.js` | Delivery per mood, and bearing and habits per character. |
| `shape.js` | Regions gestures keep to (`SPACES`) and strokes laid on beats (`STROKES`). |
| `rooms.js` | How much of the body each move leaves free. |
| `seats.js`, `ways.js` | Seated postures, fitted to the seat found around the sitter. Tuning in `SITTING`. |
| `stance.js` | Standing postures and shifts of weight. Tuning in `STANDING`. |
| `beats.js` | Conversational gestures called by scenes. |
| `sip.js` | Drinking, eating and toasting, with the arm solved after the head turns. Tuning in `SIP`. |
| `hands.js` | Finger poses. Empty hands in conversation get their own model (`fingerPose(..., free)`), a cascade from forefinger to little finger (`cascade()`) and a slow stir; hands holding props keep the grip those props were fitted to. |
| `contact.js`, `world.js` | Foot locking, and the survey of seats, tables (with the run of their near edge), armrests and floors. |
| `skin.js`, `rest.js` | The surface of the dressed body (from `fig.shape` when present) and limbs resting on surfaces. |
| `clips.js`, `blend.js` | Clip decoding and the performance bank; inertial blending and transplanting motion between postures. |

## Clips

`assets/anims.bin` holds the named clips. `assets/anim/{m,f,x}.bin` hold performances, loaded with the first character of that sex. `bank(sex, 'talk.calm')` in `clips.js` lists a group. Rebuild with `tests/big-lebowski/art/anim/build.py`. If the performances fail to load, the plain moves play.

## Review and tests

```
node --test tests/big-lebowski/anim/anim.test.mjs
node tests/big-lebowski/anim/reel.mjs /tmp/out.jpg tests/big-lebowski/anim/scenes.mjs --dir /tmp/after
python3 tests/big-lebowski/anim/compare.py /tmp/cmp.jpg /tmp/before /tmp/after rant-game=490
node tests/big-lebowski/anim/hands.mjs /tmp/hands.jpg relaxed,offer,point,fist
```
