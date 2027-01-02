# anim

How bodies move, act and speak: 79 loops, 76 one-shot actions, 39 moods and lip sync.

```js
a.pose('sit');                          // hold a loop
await a.do('doubletake');               // play an action; o: { speed, hold, upper, loop }
a.feel('outrage', 3);                   // mood, strength 1..3
a.look(other);                          // eyes lead, then spine, neck and head follow
g.spawn('x', 'trooper', at, { gait: 'helmet' });   // borrow another character's manner
```

## Layers

1. Motion capture for idling, walking, running, sitting, speaking and listening. Gait and cadence follow ground speed, so feet stay planted. Strafing and backing up turn the hips. Each line spoken draws another take, timed so that its gestures land on the line's stresses.
2. The character's manner (`styles.js`): stance, walk, seat and idle business.
3. The loop (`loops.js`) and the posture of the mood (`feel.js`). The most-seen loops and actions are carried by captured or generated takes (`takes.js`), with part of the authored pose kept on top. Seated people sit as captured, fitted to the 0.45 m seat, and speak with a speaker's trunk and arms.
4. Gestures for the mood while speaking or listening (`gestures.js`), and the carry for whatever is held (`carry.js`).
5. The action (`acts.js`). On a seat, on the floor or on the move it plays on the upper body only.
6. Gaze, footing on slopes, then springs on ears and tails and drift in loose cloth (`secondary.js`).

Changes of pose are inertial (`blend.js`): the difference and the momentum of each joint die away while the new motion plays.

Actions are functions of `actor.act.t`, so slow motion, scrubbing and held wind-ups work. `meta.js` gives each one's length `d`, the moment it lands `hit`, and the loop it ends in `down`.

## Added ids

Loops: `behind` (hands behind the back), `pockets`, `clasp`, `lounge`, `march` (on the spot or moving), `sulk`, `ludicrous` (pinned by acceleration), `sitGround`, `dogBeg`.

Actions: `beckon`, `present`, `dismiss`, `fistpump`, `shush`, `lick`, `dizzy`, `holdNose`.

## Placing people

Distances are in metres between the actors' marks, face to face. They are also in `PAIRS` in `meta.js`.

| motion | placement |
|---|---|
| `sit` `drive` `type` `eat` `tied` `organ` `lounge` | Mark on the floor under the hips, seat 0.45 m up. Use `o.seat` to raise or lower. |
| `ride` | Mark 0.45 m below the saddle: `a.ride(horse, x, saddleY - 0.45, z)`. The rider bobs with `horse.st.gallop` or speed. |
| `carryPerson` + `carried` | `load.ride(who, 0, 0.9, 0.35, Math.PI / 2)`. The head rests on the carrier's right. Other offsets work; a negative z is a piggyback. |
| `hug` | 0.4 apart. Each steps in or out up to 0.5 to meet. |
| `kiss` | 0.42 apart, adjusted the same way. The shorter partner rises on tiptoe. |
| `handshake` | 0.95 apart. Up to 3 apart, or between very different heights, both close the gap and the taller stoops. |
| `highfive` | 0.8 apart. Seated side by side, the near hands meet in between. |
| `smooch` | 0.4 apart. |
| `pinch` | Reaches the shoulder of whoever stands within 2.2 ahead. |
| `carry`, `carryHeavy` | Load about 1.1 or 0.9 up and 0.4 ahead. A load attached to one side is carried one-handed. |
| `drums` | Standing, drum heads about 0.95 up and 0.6 ahead. |
| `climb` | Ladder or rope about 0.3 ahead. Limbs move as the actor rises or falls. |
| `faint`, `sleep` | On the back, head 0.7 behind the mark. `lie` is face down, head 0.7 ahead. |

`knock` and `fall` end in `faint`, `trip` in `lie`. `a.pose('idle'); a.do('getup')` gets up from either.

## Actions that adapt

- `slap`, `give` and `highfive` reach sideways to a seated neighbour.
- `drink` with a gun blows smoke off the muzzle, with an `aircan` inhales, and empty-handed just after `reach` tastes a fingertip. `hit` while drinking is a spit take.
- `spin` is a tail swipe for Barf. `flex` is a roar for the bear. `reach` beside Pizza has Vinnie take a taste.
- `work` with a `cane` is putting practice. `type` is done standing when it belongs to the current activity.
- The alien dances vaudeville in `dance` and `jig`, plays to the camera, and turns `kick`, `twirl` and `cheerOnce` into steps.
- Unarmed, `slash` and `thrust` become punches and `slash3` a kick. One-handed actions use the free hand.
- `jump` and `dive` leave the arc to `g.leap` when the actor is driven.

## Manners

`starr barf vespa dot helmet sandurz skroob yogurt roland valium dink alien vinnie blob bear beast trooper officer heavy robot prim clergy stunt eager lady anchor patient man woman`

## Faces and lips

Where a line has aligned mouth shapes (`ctx.lips`), heads and gestures land on its stressed syllables, cues such as `laugh` or `sigh` are acted out, and listeners answer a moment later (`ctx.heard`). In conversation the head is kept from tipping too far.

Principal heads perform through `perform.js`: thirteen mouth shapes with carry-over between sounds, firm closure on m, b, p, f and v, a jaw that follows loudness, lopsided and evolving feelings, and brows that move with speech.

Most other faces have 21 shapes. Background players and sculpted creatures have 10 to 13 and borrow the nearest for the rest. Without aligned shapes lips follow `ctx.mouth` and `ctx.tone` (round, wide, hiss) from the recording, or the letters of the line when there is none. Eyes blink and dart. Dot's and Vinnie's lamps pulse with speech.

## API and tuning

```js
import { load, animator, tuning, switches } from '../anim/index.js';
await load();
const an = animator(body, actor, V);
an.update(dt, actor, { mouth, tone, look, lookPitch, dist, far, snap, cam, g });
```

Numbers are in `tune.js`. `switches` turns off `ground look tics gestures springs squash notice strafe delivery level inertia takes`.

## Building and testing

```sh
sh tests/spaceballs/anim/fetch.sh /tmp/c
blender -b --python tests/spaceballs/anim/mocap.py -- /tmp/c
python3 tests/spaceballs/anim/anim.py /tmp/c
python3 tests/spaceballs/anim/more.py /tmp/c   # takes listed in performed.py
node --test tests/spaceballs/anim/*.test.mjs
node tests/spaceballs/anim/soak.mjs all        # every actor through every chapter
node tests/spaceballs/cast/review.mjs strip starr --act knock --out /tmp/k.jpg
```

Generated takes in use are stored in `tests/spaceballs/anim/gen/takes.bin`. To make new ones, add sentences to `gen/takes.py`, run `sh tests/spaceballs/anim/gen/setup.sh` and `/tmp/kimodo/venv/bin/python tests/spaceballs/anim/gen/gen.py`, and look at them with `python3 tests/spaceballs/anim/motion.py /tmp/s.jpg a_fall`.
