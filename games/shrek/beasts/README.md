# beasts: Donkey, Dragon and horses

`createCast(R, cast)` builds the creatures in `CAST` owned by `beasts`. Each is a `Figure` from `heroes/shared/` with its own `animate(dt, actor, ctx)`.

## For scene authors

Every clip in `CLIPS` (and the animator's extra clips) maps to a creature performance in `moves.js`, so `nod`, `laugh`, `cower`, `dance`, `sit`, `sleep`, `knockdown` and the rest all work.

- Gaits follow `actor.speed`: walk, trot, gallop. `pose('prance' | 'sneak' | 'gallop' | 'strut' | 'stomp' | 'trudge')` changes the style. Hooves plant on uneven ground.
- `actor.look(target)` turns the neck and head. `actor.line` drives lip sync and head motion. `data.still` and `data.calm` work as for bipeds.
- `data.seat` raises sitting and lying poses.
- Sockets: `mouth`, `head`, `seat`, `seat2`, `back`. Held props go to the mouth. `rider.attach(beast)` sits on the animated seat.
- A creature attached to another rides (`ride`), is carried (`carried`) or dangles (`dangle`, for `mouth` and hand sockets).
- `mode: 'fly'` hovers or flies.

### Donkey
`donkey` and `donkey:party` (flower garland and bow tie). Short fur is drawn as shells up close on medium tiers and above. `roar` brays.

### Dragon
About 9 m to the head, eyes near `[8, 7]`, body 6 m long, tail reaching 18 m behind, wingspan 23 m. Seats sit on her back near 5 m.
- `actor.look(someone)` within 14 m brings her head down to face them while the body stays put. `bite`, `snatch`, `nuzzle`, `lick` and `fire_breath` aim at that target.
- `data.head = [x, y, z]` (or an actor) puts her head at a world point. `data.gap` sets how far from a looked-at target she stops (default 5 m). `data.lean` 0..1 scales how far she leans in. `data.headRate` scales head speed.
- `data.wings` 0..1 forces the wings folded or open.
- Stances: `lounge`, `perch`, `sleep`, `lie`, `sneak` (prowl), `fly`, `glide`, `hover`, `breathe_fire`, `carry`. Actions: `roar`, `inhale`, `fire_breath`, `tail_swipe`, `bite`, `snatch`, `gulp`, `flutter`, `purr`, `smoke_ring`, `whimper`, `takeoff`, `touchdown`, `wing_gust`.
- `mouth` is the socket for breath and for carrying someone in her jaws: `donkey.attach(dragon, { socket: 'mouth' })`.

- `dragon:chained` wears a riveted iron collar with a swinging length of chain. The `collar` socket marks the shackle under her throat, for tethers. `dragon:party` wears a garland, pearls and a flower crown.

### Horses
`horse` (white) is Farquaad's steed in plate barding; `horse:brown` wears leather tack. The saddle is at 1.55 m: `rider.attach(horse, { pose: 'ride' })`. They walk, trot above about 2.5 m/s and gallop above about 4.5 m/s.

## Code
- `rig.js` solves pose channels onto the quadruped skeleton with leg IK.
- `moves.js` holds the performances and the clip table. `animator.js` blends them, runs gaits, look-at and the face. `tune.js` has the feel values.
- `dragon.js` adds the spline neck, trailing tail, wings and Dragon's moves. `styles.js` holds per-creature settings.
- Models are built by `tests/shrek/beasts/*.py` (see `heroes/README.md`). Donkey and Dragon each share one model across costumes; costume pieces are optional parts tagged with the costume id. Tests: `node --test tests/shrek/beasts/beasts.test.mjs`.
