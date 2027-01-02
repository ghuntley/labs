# anim

Animation library and runtime animator. `createAnim(R)` loads `assets/anim/*.mxa` and `lips.mxl`; `bind(fig, actor)` returns `{update(dt, actor, ctx), reset(), dispose()}`.

## What the animator reads from an actor

| Field | Effect |
| --- | --- |
| `base` | Looping pose or locomotion set. `idle` picks a per-character idle. `fight_idle*` uses combat footwork. Any gait clip (`sneak`, `limp`, `crouch_walk`, `balance`) selects that gait. |
| `speed`, `moveDir` | Drives the blend space. Gait phase follows distance travelled, and planted feet are locked. Actors walking a path set off forward even when the path lies behind them, and their legs stop when they arrive at speed. When a script moves an actor itself and understates `speed`, the legs follow the ground covered. |
| `crouch`, `grounded`, `mode` | Crouch set, automatic jump/fall/land, `fly`/`fly_hover` in `fly` mode. Flight pitches with velocity unless `pitch` is set. |
| `act` | One-shot sampled at `act.t`, so scrubbing with a near-zero speed works. `act.upper` layers on the upper body. Optional `act.w` (weight), `act.mirror` and `act.alt` (a preferred clip, which may be an unlisted variant). |
| `lookAt` | Gaze across spine, neck, head and eyes. Optional `actor.lookW`. `point` aims the arm at it. |
| `aim` | `{yaw, pitch, w}` in world yaw with pitch positive up, or `{to:[x,y,z], w}`. `{yaw, pitch, rel:true}` is relative to the actor. Works seated, kneeling and lying. |
| `ik` | `{handL, handR, footL, footR}`: world `[x,y,z]` or `{pos, w}`. Hands bring the palm to the point and glide when a target jumps. |
| `hands`, `held` | Finger poses. Held guns select the matching stance; props select a grip and carry pose. |
| `face`, `faceW`, `talk`, `speaking` | Blended expressions, blinking and lip sync (see Faces below). Speaking actors gesture automatically. |
| `ragdoll` | `{impulse:[x,y,z], t, point?, power?, blend?, w?, free?}`. Impulse is m/s. Clearing it blends back to animation. Deaths on stairs and slopes settle with physics. |
| `flinch` | `{dir, k, seq}` adds a physical flinch. Drops in `hp` flinch automatically. |
| `fx.cracks` | A standing actor holding this effect is drawn into a held, trembling pose: arms flung wide, chest forward, head a little back. See below. |
| `baseSpeed` | Playback rate of the base loop. `climb` and `shimmy` pace themselves to movement. |

`actor.data` switches: `seat` (seat or bed height in metres), `style` (overrides fields in `style.js`), `gestures: false`, `glance: false`, `stance: false` (no automatic fight stance), `ragdoll: false` (no death physics), `phone: true|false`, `shift: false` (no automatic posture transitions), `vary: false` (no crowd variants), `fidget: false`, `listen: false` (no listening performance), `avert: false` (no glances away while speaking), `sway: false` (no shifts of weight), `steps: false` (no captured starts and stops), `roam: true` (lets the head wander freely even in a framed shot).

## Automatic adaptation

- **`hold: true`** on a gesture, strike, `leap`, `dive` or `land_hero` freezes at its key pose. `anim('cross', {hold:true})` holds the punch extended. A held `grab` keeps squeezing.
- **Posture.** Gestures layer over sitting, kneeling and lying. `spasm`, `electrocute`, `struggle` and `wake` have seated, bound, lying and jack-chair versions. An actor moved more than 0.5 m off a seat or bed gets the standing version. `get_up` and `stand_up` rise from whatever posture the actor was just in. `come_on` and `get_up` keep a fight stance. `loop: true` on `spasm` or `electrocute` loops seamlessly.
- **Setting off and pulling up.** Actors walking or running a path take their first steps from captured starts, paced by the ground covered, and brake into captured stops timed to end where the path does. A sudden stop takes the last steps of one. Diagonal movement turns the hips onto the path instead of mixing two directions. Each character, and each extra, has a walk of their own (`walk` and `jog` in `style.js`).
- **Posture changes.** Switching `base` directly between standing and `kneel`, `sit`, `down` or `sit_floor` plays the move between them, unless the camera cut at the same moment.
- **Life.** Each actor plays ambient loops at a slightly different pace. Extras (`civilian`, `cop`, `guard`, `soldier` and the like) get varied sitting, dancing and corpse poses, and diners eat out of step. Idle and seated actors fidget now and then. `face` carries into the posture, and listeners lean in and nod.
- **Conversation.** Each line gets one of several captured takes for its emotion, posture and character, and consecutive lines differ. The take is started and paced so that its gestures land on the stressed words, heard in the recording or guessed from the text, and head, chest and hands beat with those words. The head also follows the pitch of the voice and the chest draws breath between phrases. Speakers sometimes glance away as a phrase begins and return for the end of the line. Listeners nearby take on a listening manner that fits the mood, hold it through pauses, and now and then answer with a nod or a shake of the head. Standing actors shift their weight from leg to leg.
- **Staying seated.** An actor in `fixed` mode who is seated and then given `offer_hands`, `phone_talk`, `smoke`, `struggle`, `hands_head`, `arms_crossed`, `talk` or similar stays in the seat.
- **Phones and drinks.** Holding a `cellphone` while speaking, or after `phone_answer`, raises it to the ear. A `handset` is always at the ear, with its mouthpiece by the mouth. `drink` brings the rim of a `glass_drink`, `mug` or `bottle` to the lips and tips it. `glasses_on` and `glasses_off` pinch the corners of the frame, and a held `glasses` prop sits between the hands on the way.
- **Partners.** `handshake`, `embrace`, `kiss` and `give`/`take` find the nearest partner within 1.9 m and close small gaps. `embrace` wraps the arms around the partner's back. When one partner sits or kneels, `give`/`take` and `handshake` meet at a point both can reach, and whoever stands steps in. `take` or `give` alone reaches for a `lookAt` point within 1.2 m. `kiss` facing someone lying down becomes `kiss_over` and closes the last few centimetres. One-armed gestures use the left hand when only it holds something.
- **Weapons.** Firing and reloading follow the weapon held: `deagle`, twin guns (alternating hands), `shotgun`, `smg`, `minigun`.
- **Contact.** Strikes are steered up to about 0.4 m onto the body they are aimed at. `choke` and `choked` (or `grab`) on two nearby actors close the gap and keep hands on the throat; staged from behind they become `choke_rear` and `choked_rear`, with the forearm across the throat. `struggle` while held struggles in the hold.
- **Hurled bodies.** `launched`, `thrown` or `knockdown` on an actor a script carries through the air (`g.leap`) stays airborne while moving and lands when the carrier stops. A fall cut short into `down` finishes falling.
- **Lift.** When a script lifts an actor during an airborne strike, that lift replaces the height baked into the clip. Strikes combat plays itself keep their baked height, because combat adds only a share of its own (`bakedLiftMul`).
- **Bodies cracking apart.** While `fx.cracks` is above zero, a standing actor takes the held pose `torn`. A convulsion (`spasm`, `electrocute`, `struggle`) gives way to it gradually as the cracks spread. `burst_out`, `power_up`, `startle` and `recoil` are replaced outright, as are hand IK targets flung wide. Other full-body clips, movement and low postures are left alone. An actor without `cracks` plays `burst_out` as usual.
- **Airborne cartwheel.** `cartwheel` played with `root: false` on an actor in `fixed` mode, outside combat's own moves, is airborne. Timing and travel stay the script's. The player faces the nearest foe; others turn away from a nearby wall.
- **Frozen walkers.** An actor in `fixed` mode with base `walk`, `jog`, `run` or `sprint` who stays put is posed mid-stride.
- **Running stumbles.** `stumble` on an actor sent running along a path plays on the upper body.

## Faces

- **Lip sync** (`lips.js`). Every recorded line has its phonemes timed against the audio in `assets/anim/lips.mxl`. The mouth at each moment blends the sounds around it: lips round ahead of "oo" and "w", keep the shape of the neighbouring vowels through "k" and "t" while the jaw rises, and always meet for "m", "b" and "p". Diphthongs glide, stressed vowels open wider, and sighs, laughs and gasps in a recording move the mouth too. Emotion and intensity scale how widely someone speaks. Lines without a recording are sounded out from their spelling. If the voice starts late the lips follow it; `speaking.clock` (seconds into the recording) is used when the audio system provides it.
- **Expression** (`express.js`, `face.js`). Each emotion has its own manner: a held set of brow, lid and cheek actions and several ways of marking a stressed word, varied from one word to the next. Brows follow the pitch, rise for yes-or-no questions and lower for "why" questions. Expressions that hold the jaw open give way while words are formed. Sudden feelings arrive fast and overshoot; sad ones arrive slowly. Feeling builds, bursts or fades through a line and lingers afterwards. Listeners react a moment after the speaker's stresses, and faces at rest near the camera press their lips or shift a brow now and then. Figures without the richer channels (`cast.faceChannels`) get the same through small amounts of the standard expressions.
- **Eyes** (`gaze.js`). Gaze holds a point in the world while the head moves and travels in saccades that last longer the further they go. On a face it moves between the eyes and the mouth. The eyes lead and the head follows 50 ms later, stopping a little short so the eyes carry the rest. Both eyes converge on near targets. An attending head stays steady and nearly level over the motion of the clip underneath.
- **Blinks** close fast and open slowly, come at uneven intervals, more often while speaking or afraid, and accompany wide shifts of gaze and the starts of phrases.
- **Framed shots.** In a cutscene or any hand-placed camera, the turns a body makes by itself stay modest: idle and listening heads keep within about 14° of the facing they were given, glances toward a speaker turn the head at most about 17° and never past a three-quarter view, and glances away are mostly in the eyes and go toward the camera side. An explicit `lookAt` is not limited.
- **Figure hooks** (`facerig.js`). A figure may offer `setLips({A, E, I, O, U, M, F, L, S, C, jaw} | null)` for mixed mouth shapes shown without easing, `setGaze(yaw, pitch, vergence)` or `setGaze(null)` for exact eye angles in radians without added darts, and `gazeRange = {side, up, down}`. Cast figures that lack them are driven through their face state; other figures get the leading viseme through `setMouth`.

## In combat

These apply to clips combat plays (`act.root = false`, `act.seq === actor.f.seq`). They change only what is drawn.

- **Reactions** follow the blow in the `hit` event. Hooks turn the head the way the fist travelled, gut shots fold the body, sweeps take the legs out, hammer blows drop the body, and hooking kicks spin it. Repeated hits and gunshots vary, and corpses come to rest askew. `f.def.deathClip` is respected. A body struck while still on the floor jolts where it lies.
- **Impact.** The struck body starts giving way during hit stop, and falls land with combat's `f.thud`.
- **Telegraphs.** `windup_light` and `windup_heavy` show a windup matched to `f.pending.m`.
- **Stances.** Brawlers and gunners without a stance of their own fight from a rougher guard. `get_up` rises straight into guard.
- **Turns.** Instant yaw changes are carried through a few frames and finish before the strike lands.
- **Moves.** `dive_shoot` follows the dive direction and `kip_up` after a dive recovers from that landing. `launched` stays airborne while juggled. Fighters with the `onehand` ability, or in `guard_one`, strike one-handed.
- **Pairs combat leaves open** are staged by the animator: counters on duelists, Agents and bosses, and throws sideways or backward. See below. Staging combat's own `f.pair` takes precedence, and `TUNE.on.paired = false` in combat turns this off too.

## Metadata (`meta.js`, safe in simulation)

`CLIP_META[name]` = `{dur, loop, hold, upper, root, hits}` plus, where relevant:

| Field | Meaning |
| --- | --- |
| `move`, `travel`, `path` | Horizontal metres (≥ 0), end offset [x,y,z] (x = actor's left, z = forward), 12 samples along the way. Travel is removed from the pose. |
| `turn` | Radians turned over the clip (`turn_l`, `turn_r`). |
| `reach`, `at`, `limb` | Metres ahead of the origin at first contact, the contact point, and the striking bone. |
| `cancel` | Seconds after which recovery may be cancelled. |
| `pair` | `{clip, dist, yaw, stand?}`: the partner's clip and where they stand. `stand` names a second victim clip that ends on its feet. |
| `dir`, `throws` | Direction a throw sends its victim, in radians from the thrower's facing (positive to the left), and the other throws that cover other directions. |
| `pose` | Fraction 0..1 of the clip where its signature pose is held (`matrix_dodge`, `crane_kick`). |
| `speed` | Ground speed of a gait in m/s. |
| `start`, `end`, `kind` | Pose the clip begins or ends in, and its posture class. |
| `events` | `[[t, name]]`. |

Helpers: `rootAt(clip, t)`, `rootDelta(actor, clip, t0, t1, scale)`, `applyRoot(actor, t0, t1, scale, clip)`, `playRoot(actor, clip, {dist|scale})`, `pairSpot(actor, clip)`, `playPair(actor, other, clip, {speed, dur, travel, other, stand})`, `throwFor(rel)`, `eventAt(clip, name)`.

Events (seconds): `glasses_on` on 0.6; `glasses_off` off 0.6; `give` give 0.6; `take` take 0.6; `handshake` clasp 0.5; `interact` touch 0.45; `reach` touch 0.6; `press` press 0.33; `pickup` take 0.6; `open_door` grab 0.45, open 0.6; `phone_answer` answer 0.9; `phone_hangup` hangup 0.55; `earpiece` touch 0.4; `drink` gulp 1; `eat` bite 0.65; `swallow` take 0.4, gulp 0.65; `smoke` exhale 3.2; `throw` release 0.4; `vomit` retch 0.85, 1.3; `emerge` surface 1.4; `pull_plug` and `pull_plug_self` grip 0.5, pull 0.85; `coat_open` open 0.7; `disarm` disarm 0.4; `draw` draw 0.12; `holster` holster 0.3; `quickdraw` draw 0.05; `standoff` draw 1.05, ready 1.25; `reload` mag 0.8, rack 1.05; `dual_reload` mag 1; `rifle_reload` mag 1.05, rack 1.32; `stop_bullets` stop 0.3; `inspect_bullet` take 0.5, drop 1.95; `takeoff` launch 0.4.

## Paired moves

`playPair(a, b, clip)` places `b` and plays both halves. Distances are between origins, in metres. Victim halves have `kind: 'paired'`, share the attacker's clock up to the last hit, and carry their own `path`. Those that end on the floor have `hold: true` and `end: 'down'`.

| Clip | Partner | Distance |
| --- | --- | --- |
| `counter_a`, `counter_b`, `counter_c` | `<clip>_v`, or `<clip>_up_v` to end standing | 1.0, 1.15, 1.0 |
| `throw_hip` | `throw_hip_v` | 0.8 |
| `throw_side`, `throw_shoulder` | `<clip>_v` | 0.8 |
| `disarm` | `disarm_v` | 0.9 |
| `finisher_a`, `finisher_b`, `finisher_c` | `<clip>_v` | 1.0, 1.2, 0.95 |
| `grab`, `choke` | `choked` | 0.75 |
| `choke_rear` | `choked_rear` | 0.35, facing the same way |
| `handshake`, `embrace`, `kiss` | same clip | 1.0, 0.34, 0.42 |

### Counters that end standing

`CLIP_META.counter_a.pair.stand` is `counter_a_up_v`, and likewise for `b` and `c`. Each matches `<clip>_v` until the hit, then recovers into guard 0.95 s later. They have `hold: false` and no `end`. `playPair(a, b, 'counter_a', {stand: true})` uses them.

| Clip | Duration | Travel back | What happens |
| --- | --- | --- | --- |
| `counter_a_up_v` | 1.3 s | 0.7 m | Chin snapped up, two stumbling steps back |
| `counter_b_up_v` | 1.3 s | 0.8 m | Spun a full turn and staggered away |
| `counter_c_up_v` | 1.35 s | 0.4 m | Driven onto one knee, then pushes back up |

### Throws in any direction

All three throws share timing (`dur` 1.2, release at 0.7) and spacing (0.8 m), so any of them can stand in for `throw_hip`. `CLIP_META.throw_hip.throws` lists the other two.

| Clip | `dir` | Victim lands |
| --- | --- | --- |
| `throw_hip` | 0 | Ahead of the thrower |
| `throw_side` | π/2 | 2.8 m to the thrower's left. Mirror both halves for the right |
| `throw_shoulder` | π | 2.4 m behind the thrower, over the shoulder |

`throwFor(rel)` picks the closest one for a direction relative to the thrower's facing and returns `{clip, flip, err}`. To stage it in simulation, play `clip` and its `pair.clip`, set `act.mirror = flip` on both, and negate the x of the victim's `path` when `flip` is set. Turning the thrower by `err` removes what is left.

Until combat stages these itself, the animator does. For a counter on a duelist, Agent, boss or `noLaunch` opponent it shows the standing half and fits the recovery to the stun. For a throw combat leaves free-form it predicts the direction combat will choose, shows the matching throw, and hands the body back to `actor.pos` after release.

## Extra clips

Beyond `core/vocab.js`:

- Fighting: `stance_crane` (Morpheus on one leg), `stance_wide` (Neo's reset with one arm flung high), `choke_rear`/`choked_rear`, `one_palm`, `one_flick`, `one_inch1` (one-handed strikes), `throw_side`, `throw_shoulder`, `takeoff_air` (takeoff already rising), `cartwheel_air` and `torn` (unlisted; `act.alt` reaches them), and the `_v` halves above.
- Guns: `dive_shoot_f` (the forward subway dive; plain `dive_shoot` goes right), `dive_shoot_b`, `deagle_fire`, `aim_hold_fire`, `dual_fire2` (the other hand), `shotgun_fire`, `dual_reload`, `cover_rifle`, `cover_dual`.
- Acting: `sit_table`, `sit_offer` (seated, palms up), `sit_brace` (hauling a rope from the floor), `ride` (astride, seat 0.8), `kneel_both`, `cheer`, `lie_down_chair`, `kiss_over`, `pull_plug_self` (a line from one's own arm).

## Placement

Origins are on the floor; offsets are in the actor's frame.

- Sitting: origin under the seat centre, seat 0.45 m, feet about 0.45 m forward. Desk 0.75 m with hands 0.4–0.5 m forward. `sit_drive` wheel about 0.88 m up, 0.46 m forward.
- `lie`, `lie_front`: bed top 0.5 m, head toward −Z. `data.seat = 0` lies on the floor.
- `lie_chair`: seat 0.6 m, backrest 25° above horizontal toward −Z, feet toward +Z.
- `down`, `dead_back`: head toward −Z. `dead_front`: head toward +Z, as after falling forward.
- `type`, `operate`: console 1.0–1.1 m high, 0.45 m forward. `lean_wall`: wall 0.3 m behind.
- `hang`, `climb`, `shimmy`: grip 2.1 m up, 0.3 m forward. `wall_run_l` has the wall 0.5 m to the left.
- `wake` sits up in bed. `emerge` sits up from the floor, or onto one knee if the base is `kneel`.

## Runtime extras

`V.anim.tuning` (live values and switches, see `tuning.js`), `V.anim.onStep = (actor, side, pos, speed) => …`, `V.anim.sample(clip, t)`, `V.anim.list()`.
Weapon models may set `userData.gripL` for the support hand. Switches in `tuning.js` include `contact`, `autoPair`, `variety`, `easeTurns`, `autoShift`, `bearing`, `fitProps`, `liftComp`, `touch`, `trueSpeed`, `strain`, `aerial`, `stressSync`, `listening`, `faceLife`, `lipSync`, `gaze`, `holdFrame`, `transitions` and `sectors`. `tremorRad: 0` stills the tremor.

Rebuild with `tests/the-matrix/anim/` (see its README).

## Devices and frame rate

Every quality tier gets the same animation. One nearby figure costs roughly 20 µs a frame on a desktop core. Figures beyond 28 m update 30 times a second and beyond 55 m 15 times, at any frame rate. Motion is driven by elapsed time and holds up at 30 fps, with uneven frames and through hitches. Packs decode with `DecompressionStream`, or with the vendored `fflate` where Safari lacks it. `preload` hands back decoded frames left over from earlier chapters.
