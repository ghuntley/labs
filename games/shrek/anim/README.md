# Biped animation

`createAnimator(R)` → `{ preload(), bind(fig, actor) → { update(dt, actor, ctx), reset(), dispose() } }`.

Every clip in `CLIPS` (`engine/vocab.js`) has a definition in `clips.js`: motion capture from `assets/anim/clips.bin`, authored motion solved with IK on the body at hand, or both. Rebuild the pack with `tests/shrek/anim/`.

`performed.js` replaces authored clips with performed takes from `assets/anim/acts.bin`, and `fit.js` carries them onto bodies of other builds so hands still meet the face, the trunk and each other. `brawl.js` bends blows onto opponents. `converse.js` drives conversation from each line's speech track. `idle.js` keeps standing and seated bodies alive: weight shifts, breathing by mood, fidgets and feet that step round when turning. `gait.js` gives each lead a gait of their own and adds weight to starts, stops and turns. Recipes are in `tests/shrek/anim/acts*.py`, built by `python3 tests/shrek/anim/perform.py` (needs numpy and scipy; `more.sh` fetches extra Rocketbox takes). New takes can be generated with `tests/shrek/anim/gen/`. Review with `node tests/shrek/anim/film.mjs out.jpg shrek/laugh,fiona/shrug --old HEAD`.

## For scene authors

- Walking, running, jumping, landing, strafing and sneaking are automatic. `actor.pose('strut' | 'stomp' | 'tiptoe' | 'march' | 'trudge' | 'limp' | 'reel' | 'scamper' | 'skip' | 'balance' | 'carry_walk')` changes the gait. Anger, sorrow and joy show in an ordinary walk. A script that moves a `fixed` actor slowly sideways or backward gets sidesteps and backpedalling; `actor.data.strafe = true` does the same from `actor.dir`.
- Speakers gesture according to the line's `mood` and `power`; listeners glance and nod. `actor.data.still = true` turns that off; `actor.data.calm = true` only stops idle fidgets.
- Each character has its own way of standing about, and keeps the bearing of its last line for a while. Gestures land on the stressed syllables of `line.speech` and suit the words spoken; on a line with an `anim` they follow once that act ends. Heads and shoulders move with `line.lips`, speakers glance away as some phrases begin, listeners nod and react, and expressions linger briefly after a line. All of this also works seated, riding, walking and lying on the back. `actor.data.rest` pins the resting hands: `free akimbo hipL hipR clasp wring fold behind belt lapels belly fists chin hug heart slump braced cane ready`.
- Gestures layer over walking and sitting. A full right hand moves one-handed gestures to the left.
- `actor.data.seat` is the seat or mattress height in metres above `actor.pos`. `sit`, `sit_table` default to chair height. `sit_ground`, `sit_edge`, `bathe`, `lie`, `lie_front`, `sleep`, `stargaze` default to the floor. Lying bodies have their hips over `actor.pos` and their head behind it (`lie_front`: ahead).
- A held clip (`sit_down`, `lie_down`, `knockdown`, `propose`, or `play(c, { hold: true })`) stays until the next clip, a change of stance, or walking away.
- `actor.attach(carrier)` rides a creature's seat. `actor.attach(shrek, { socket: 'shoulder' })` slings someone over a shoulder, face forward; give the carrier `pose('carry_shoulder')`.
- Two actors who both `play('kiss')` while facing each other within about 2 m meet mouth to mouth, the taller stooping and the other rising. A lone `kiss` puckers at the air. `laugh_loop` rocks and jeers; `hover` drifts as if borne up by magic.
- Blows bend to land on whoever is being struck: in brawls automatically, in scenes on someone just ahead who is fighting, being watched or about to react. `actor.data.opponent = other` names the target. `hit` and `knockdown` answer the direction and kind of that blow, and `get_up` rises from however the body lies.
- `actor.reach = { handR: [x, y, z] }` pulls a hand to a world point.
- `await a.closeIn(b); a.touch('handR', b, 'shoulder')` walks within reach and keeps a hand on someone. Hands: `handR handL both near`. Parts: `head brow cheek chin neck shoulder arm elbow hand chest belly waist back hip`; on creatures `head muzzle cheek chin neck back side chest belly tail`; on props `top`. Options `{ w, grip, at: [right, up, fwd], side: 'L'|'R', lean: false }`. The body leans and stoops to reach. `a.touch('both', null)` lets go. `a.reachGap(b)` gives the distance.
- `a.clasp(b, { both, hand, w, low })` joins hands; set `.w` on either end (`a.reach.handR` or `handL`) to ease in. `a.clasp(null)` lets go.
- `prop.carry(a, 'both' | 'over' | 'handR' | 'handL' | 'head' | 'back' | 'mouth', { at, yaw, tilt })` puts a world prop in someone's hands; `prop.carry(null)`, `to({ pos })` or `g.arc` releases it.
- `donkey.attach(shrek, { hold: 'under' | 'arms' })` tucks a creature under one arm or cradles it. `point` aims at whatever the actor is looking at.
- Extra clips: `flourish` (Fiona tidying her hair in mid-air), `carry_shoulder`, `hoisted`, `stargaze`, `sad`, `angry`, `nervous`, `wait`, `read`, `work`, `squat`, `eavesdrop`, `chop_wood`, `cast`, `cough`, `brush_off`, `dash`, `uppercut`, `axe_kick`.

## For figure authors

- `fig.bones` follows `PARENT` in `engine/rig.js` with identity bind rotations. Nodes above `hips` must be unrotated. `fig.rest[name]` is each bone's bind position. Bones may arrive after `create`.
- Optional: `fig.girth` 0..1; `fig.body = { belly: [halfWidth, halfDepth], head: radius, mouth: [x, y, z] }` in metres, `mouth` relative to the head bone; `fig.style` = `'m' | 'f' | 'ogre' | 'short' | 'stiff'`.
- The animator writes bone rotations and `hips.position`, then calls `setFace({ [face]: w, blink })`, `setMouth(open, viseme, lips)` and `setGaze(point | null)`. `lips` is `actor.line.lips` from `engine/speech.js`, or null. It leaves `jaw` and the eyes to the figure. `fig.motion = { speed, phase, air, clip, talk, lean, bank }` is there for secondary motion.
- `fig.spots = { cheekL: { bone: 'head', at: [x, y, z], n: [x, y, z] }, back: {...} }` optionally marks where hands land for `actor.touch`, in that bone's space with an outward normal. Sided parts end in `L` or `R`.
- Hand props may set `userData.grip`: `upright weapon pole bow gun hang two shield read small`.
