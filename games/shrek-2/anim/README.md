# anim: movement and performance

A procedural animator for every biped and quadruped. Poses are written in terms of each body's own measurements and solved with inverse kinematics, so one move fits a 0.2 m mouse, a round ogre and a 22 m giant.

```js
const anim = await createAnim(R);
await anim.preload(moves);          // nothing to load
anim.has('punch');
const an = anim.bind(fig, actor);   // figures without a full skeleton only speak and emote
an.update(dt, actor, ctx);          // ctx { g, world, ground, camera, dist, held }
an.reset(); an.dispose();
anim.eyes(actor);                   // where the eyes are drawn, [x, y, z] (also an.eyes)
```

## What it does by itself

- **Locomotion** from `actor.speed` and actual travel, in any direction. Bipeds walk, jog and run; quadrupeds walk, trot and gallop. Turning on the spot takes steps, bodies lean into acceleration and turns, feet follow slopes, and jumps and landings come from `actor.grounded`.
- **Acting** while `actor.line` is set: gestures chosen by mood and power, beats on `line.words` or mouth movement, head motion and lip sync.
- **Attention**: heads follow `actor.gaze`, a fighter's target, whoever is speaking, or someone nearby.
- **Faces** through `fig.face` and `fig.mouth`. Figures with `fig.faceRig` keep their own blinking and receive `fig.gaze`.
- **Character**: `style.js` sets weight, bounce, bearing, idle stance and manner of speaking per character.
- **Partners**: `hug kiss dip_kiss dance_slow dance_ball hold_hands tug handshake` find the nearest partner in front and close the gap. A one-sided `dip_kiss`, `hug` or `handshake` is answered by the other person. Two people hovering face to face hold hands.
- **Carrying**: anyone with a rider on the `carry` socket holds them.
- **Props** in `hand_r` and `hand_l` are carried and turned to suit.
- **Level of detail**: small and off-screen figures update less often.

## Hints from gameplay

| Field | Effect |
| --- | --- |
| `actor.data.seat` | Seat or mattress height. Below 0.3 leg lengths the body sits on the floor. |
| `actor.data.climb` | Negative climbs downward. |
| `actor.data.perch` | A hanging Pinocchio holds his right arm out level, for a passenger. |
| `actor.data.chained` | A quadruped's `struggle` happens in shackles. |
| `play(name, { hitAt })` | Share of the move (0..1) at which its first contact lands. |
| `play(name, { hold: true })` | Any move stays in its last pose. |
| `play(name, { upper: true })` | Upper body only. Seated, riding and lying poses do this anyway. |
| `actor.f.atk` | Shapes `windup` and `windup_heavy` to the coming attack. |

`info.js` publishes durations and contacts; they equal the defaults in `core/ids.js`.

## Conventions

- Riders and carried bodies have their origin at the seat contact point.
- Lying bodies rest on their back with the head toward −Z, about 0.4 heights from the origin.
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
| `biped.js`, `gait.js`, `talk.js`, `hold.js`, `pairs.js` | Biped controller and its layers |
| `quad.js`, `quadmoves.js` | Quadruped controller and library |
| `life.js` | Sensing, attention, speech rhythm and expression |

## Testing

```
node --test tests/shrek-2/anim/anim.test.mjs
node tests/shrek-2/anim/soak.mjs all                      # every chapter, headless
node tests/shrek-2/anim/shoot.mjs shrek,puss idle,punch /tmp/a.jpg --u 0.2,0.4 --o '{"held":"sword","yaw":60}'
```
