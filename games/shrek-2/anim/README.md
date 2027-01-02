# anim: movement and performance

An animator for every biped and quadruped. Captured motion and authored poses share one set of channels written in terms of each body's own measurements and solved with inverse kinematics, so one move fits a 0.2 m mouse, a round ogre and a 22 m giant.

```js
const anim = await createAnim(R);
await anim.preload(moves);          // the captured motion bank (assets/anim/motion.bin)
anim.has('punch');
const an = anim.bind(fig, actor);   // figures without a full skeleton only speak and emote
an.update(dt, actor, ctx);          // ctx { g, world, ground, camera, dist, held }
an.reset(); an.dispose();
anim.eyes(actor);                   // where the eyes are drawn, [x, y, z] (also an.eyes)
anim.clips('g_');                   // names of captured clips
anim.bake(fig, 'walk', { frames: 24 }); // { dur, loop, speed, bones, frames: [{ hips, q }] } for crowds
```

`bake` takes `'walk'`, `'run'`, `'sprint'`, any captured clip (`dance_…`, `crowd_…`, `cheer_…`, `work_…`) or any move (`{ v }` picks another variation), and works on a plain skeleton `{ rig: 'biped', id, bones, rest, height, body }`. If the bank fails to load, everything falls back to procedural motion.

## What it does by itself

- **Locomotion** from `actor.speed` and actual travel, in any direction. Bipeds walk, run and sprint on captured cycles, with a gait of their own for each lead and build, coloured by sadness, anger or joy. Starts, stops and reversals carry weight through the body. Planted feet stay locked to the ground, settle with a step after stopping and step round when turning on the spot. Quadrupeds walk in four beats, trot and gallop, changing gait cleanly with speed; the trunk, head, ears and tail ride on each footfall, hooves lock to the ground and step home after stopping. Bodies lean into turns, feet follow slopes, and jumps and landings come from `actor.grounded`.
- **Performance**: about 80 moves play captured motion (`perform.js`), 180 clips in all. Repeated moves cycle through variations, mirrored at random, with the peak of each clip landing on the move's own beat. Gestures carry through the legs of someone standing at ease. Moves that must keep an exact shape, such as pointing or clapping, take captured weight shift and sway under the authored pose. Each character has a repertoire of dances that keep time with `g.musicId` or a running rhythm game and change figure every eight beats.
- **Falls**: captured knockdowns, collapses and faints land when the fall is heard, lie in the usual direction with limbs kept above the floor, and get up from where they fell.
- **Fighting**: punches, kicks and cuts blend captured strikes, varied from blow to blow, with each clip's contact on the move's. A strike finds its target (the one the fight picked, a foe's quarry, or whoever stands just ahead in a scene), steps in, stoops or stretches, and puts fist, foot, blade, head or hoof on the target's surface. Donkey wheels round to buck. Bodies reel along the direction of each `hit` event, fold over blows to the belly and catch themselves with a step. Sudden turns and hops of a fighter are spread over several frames, and spins are capped.
- **Idling**: captured shifts of weight under each character's stance, and captured fidgets.
- **Acting** while `actor.line` is set. Each line is read for stressed words, pauses, questions, telling words ("stop", "there", "love") and stage directions in `dir`, then given a plan of gestures whose strokes land on the stresses. Gestures mix 224 captured phrases with about 80 authored ones, chosen by mood, power, posture and character. The body takes the bearing of the mood and may step into or away from a strong line. `line.beats`, `line.stress` and `line.words` are used when audio supplies them.
- **Quadruped acting**: over 30 gestures of head, ears, hooves and tail, planned on stressed words like a biped's, with bearing per mood, reactions while listening and idle business such as pawing, swishing and resting a hoof.
- **Listening**: people near a speaker take up a posture, feel something about what is said and react to its stresses with nods, flinches, laughs, shrugs and the like.
- **Lip sync**: blended, coarticulated visemes. `line.visemes` passes straight through; otherwise shapes are built from the words and any single `line.viseme`. Rigs with `fig.mouth(open, viseme, weights, stress)` get all thirteen; older rigs get the same blend folded onto theirs.
- **Attention**: heads follow `actor.gaze`, a fighter's target, whoever is speaking, or someone nearby.
- **Faces** through `fig.face` and `fig.mouth`. Emotion builds or bursts over a line and lingers after it. Brows, cheeks and lids answer stressed words, eyes glance away to gather a thought and lead the head, and blinks fall on changes of thought. Figures with `fig.faceRig` receive `fig.gaze`.
- **Character**: `style.js` sets weight, bounce, bearing, idle stance and manner of speaking per character.
- **Partners**: `hug kiss dip_kiss dance_slow dance_ball hold_hands tug handshake` find the nearest partner in front and close the gap. A one-sided `dip_kiss`, `hug` or `handshake` is answered by the other person. Two people hovering face to face hold hands.
- **Contact**: once a pose is final, hands, lips and bodies are brought onto real surfaces. Surfaces come from `fig.proxy` (any layout of capsules on bones) or are built from `fig.body`, which also fills in parts a proxy leaves out. Hugs close until the trunks meet, kisses and dips search for the lean that joins the lips, and hands wrap round partners, clasp, rest on thighs, tables and one's own hips, belly and face. `give` and `take` meet when played together, and `pat` finds whoever is in front.
- **Carrying and riding**: anyone with a rider on the `carry` socket holds them under the back and knees. `carry` also grips parcels and loose stage props held in front. Riders' legs drape round the mount.
- **Props** in `hand_r` and `hand_l` are measured once loaded. Cups and food meet the lips, trumpets sit at the mouth, books, crossbows, brooms and levelled polearms take both hands, and polearms stand on the floor.
- **Level of detail**: small and off-screen figures update less often.

## Hints from gameplay

| Field | Effect |
| --- | --- |
| `actor.data.seat` | Seat or mattress height. Below 0.3 leg lengths the body sits on the floor. |
| `actor.data.climb` | Negative climbs downward. |
| `actor.data.shave` | `think` becomes a shaving stroke down alternate cheeks and the chin. |
| `actor.data.perch` | A hanging Pinocchio holds his right arm out level, for a passenger. |
| `actor.data.chained` | A quadruped's `struggle` happens in shackles. |
| `play(name, { hitAt })` | Share of the move (0..1) at which its first contact lands. |
| `play(name, { hold: true })` | Any move stays in its last pose. |
| `play(name, { upper: true })` | Upper body only. Seated, riding and lying poses do this anyway. Standing at ease, captured gestures also move the legs. |
| `actor.data.target` | Whom a strike is aimed at (actor or id). |
| `actor.f.atk` | Shapes `windup` and `windup_heavy` to the coming attack. |

`info.js` publishes durations and contacts; they equal the defaults in `core/ids.js`.

## Conventions

- Riders and carried bodies have their origin at the seat contact point.
- Lying bodies rest on their back with the head toward −Z, about 0.4 heights from the origin. `ko_front` and `trip` end face down with the head toward +Z.
- `shackled` holds the wrists at fixed offsets: ±0.33 × 1.09 heights for adults, ±0.32 × 0.86 for bodies under 1.2 m, and ±0.39 × 0.854 for a quadruped's forelegs.
- `hang` suspends Pinocchio by strings.
- Long props run along +Z. All others are modelled +Y up, +Z forward, with readable faces toward −Z; `hold.js` turns them in the hand.

## Files

| File | Contents |
| --- | --- |
| `tuning.js` | Timing, blending, gait, gaze and level-of-detail values, with switches |
| `skel.js`, `body.js` | Skeleton, two-bone IK, body measurements, pose channels |
| `pose.js`, `shapes.js`, `clip.js` | Authoring poses and keyed moves |
| `stances.js`, `gestures.js`, `actions.js`, `combat.js` | The biped library, assembled in `moves.js` |
| `motion.js`, `crowd.js` | Captured motion bank, fitting to each body, baking for crowds |
| `perform.js` | Captured reactions, dances, work, falls and get-ups over the library |
| `brawl.js`, `quadbrawl.js` | Captured strikes, reaching targets, hit reactions, steadied turns |
| `steps.js` | Planted feet, starts, stops and turns |
| `biped.js`, `gait.js`, `hold.js`, `pairs.js` | Biped controller and its layers |
| `proxy.js`, `contact.js`, `touch.js`, `handle.js` | Body volumes, the contact solver, and what touches what in each move and with each prop |
| `speech.js`, `act.js`, `talk.js`, `face.js` | Reading lines, lip sync, performance in conversation, authored gestures, facial life |
| `quad.js`, `quadmoves.js`, `hooves.js`, `quadact.js` | Quadruped controller, library, gaits and acting |
| `life.js` | Sensing, attention, speech rhythm and listening |

## Testing

```
node --test tests/shrek-2/anim/*.test.mjs
node tests/shrek-2/anim/mocap/build.mjs                   # rebuild assets/anim/motion.bin
node tests/shrek-2/anim/compare.mjs loco /tmp/after       # fixed comparison strips
node tests/shrek-2/anim/soak.mjs all                      # every chapter, headless
node tests/shrek-2/anim/shoot.mjs shrek,puss idle,punch /tmp/a.jpg --u 0.2,0.4 --o '{"held":"sword","yaw":60}'
```
