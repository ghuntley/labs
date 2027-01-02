# anim

Animation library and runtime animator. `createAnim(R)` loads `assets/anim/*.mxa`; `bind(fig, actor)` returns `{update(dt, actor, ctx), reset(), dispose()}`.

## What the animator reads from an actor

| Field | Effect |
| --- | --- |
| `base` | Looping pose or locomotion set. `idle` picks a per-character idle. `fight_idle*` uses combat footwork. Any gait clip (`sneak`, `limp`, `crouch_walk`, `balance`) selects that gait. |
| `speed`, `moveDir` | Drives the blend space. Gait phase follows distance travelled, and planted feet are locked. |
| `crouch`, `grounded`, `mode` | Crouch set, automatic jump/fall/land, `fly`/`fly_hover` in `fly` mode. Flight pitches with velocity unless `pitch` is set. |
| `act` | One-shot sampled at `act.t`, so scrubbing with a near-zero speed works. `act.upper` layers on the upper body. Optional `act.w` (weight) and `act.mirror`. |
| `lookAt` | Gaze across spine, neck, head and eyes. Optional `actor.lookW`. `point` aims the arm at it. |
| `aim` | `{yaw, pitch, w}` in world yaw with pitch positive up, or `{to:[x,y,z], w}`. `{yaw, pitch, rel:true}` is relative to the actor. Works seated, kneeling and lying. |
| `ik` | `{handL, handR, footL, footR}`: world `[x,y,z]` or `{pos, w}`. Hands bring the palm to the point. |
| `hands`, `held` | Finger poses. Held guns select the matching stance; props select a grip and carry pose. |
| `face`, `faceW`, `talk`, `speaking` | Blended expressions, blinking, lip flap. `speaking.viseme` overrides the guessed mouth shape. Speaking actors gesture automatically. |
| `ragdoll` | `{impulse:[x,y,z], t, point?, power?, blend?, w?, free?}`. Impulse is m/s. Clearing it blends back to animation. Deaths on stairs and slopes settle with physics. |
| `flinch` | `{dir, k, seq}` adds a physical flinch. Drops in `hp` flinch automatically. |
| `baseSpeed` | Playback rate of the base loop. `climb` and `shimmy` pace themselves to movement. |

`actor.data` switches: `seat` (seat or bed height in metres), `style` (overrides fields in `style.js`), `gestures: false`, `glance: false`, `stance: false` (no automatic fight stance), `ragdoll: false` (no death physics), `phone: true|false`.

## Automatic adaptation

- **`hold: true`** on a gesture, strike, `leap`, `dive` or `land_hero` freezes at its key pose. `anim('cross', {hold:true})` holds the punch extended. A held `grab` keeps squeezing.
- **Posture.** Gestures layer over sitting, kneeling and lying. `spasm`, `electrocute`, `struggle` and `wake` have seated, bound, lying and jack-chair versions. `get_up` and `stand_up` rise from whatever posture the actor was just in. `come_on` keeps a fight stance. `loop: true` on `spasm` or `electrocute` loops seamlessly.
- **Staying seated.** An actor in `fixed` mode who is seated and then given `offer_hands`, `phone_talk`, `smoke`, `struggle`, `hands_head`, `arms_crossed`, `talk` or similar stays in the seat.
- **Phones.** Holding a `cellphone` while speaking, or after `phone_answer`, raises it to the ear. A `handset` is always at the ear.
- **Partners.** `handshake`, `embrace`, `kiss` and `give`/`take` find the nearest partner within 1.9 m and close small gaps. `kiss` facing someone lying down becomes `kiss_over`. One-armed gestures use the left hand when only it holds something.
- **Weapons.** Firing and reloading follow the weapon held: `deagle`, twin guns (alternating hands), `shotgun`, `smg`, `minigun`.
- **Combat.** With `act.root = false`, a victim held by combat plays the matching half of a paired move, `dive_shoot` follows the dive direction, `launched` stays airborne while juggled, and lift supplied by `actor.pos` replaces lift baked into airborne kicks. Fighters with the `onehand` ability, or in `guard_one`, strike one-handed.

## Metadata (`meta.js`, safe in simulation)

`CLIP_META[name]` = `{dur, loop, hold, upper, root, hits}` plus, where relevant:

| Field | Meaning |
| --- | --- |
| `move`, `travel`, `path` | Horizontal metres (≥ 0), end offset [x,y,z] (x = actor's left, z = forward), 12 samples along the way. Travel is removed from the pose. |
| `turn` | Radians turned over the clip (`turn_l`, `turn_r`). |
| `reach`, `at`, `limb` | Metres ahead of the origin at first contact, the contact point, and the striking bone. |
| `cancel` | Seconds after which recovery may be cancelled. |
| `pair` | `{clip, dist, yaw}`: the partner's clip and where they stand. |
| `pose` | Fraction 0..1 of the clip where its signature pose is held (`matrix_dodge`, `crane_kick`). |
| `speed` | Ground speed of a gait in m/s. |
| `start`, `end`, `kind` | Pose the clip begins or ends in, and its posture class. |
| `events` | `[[t, name]]`. |

Helpers: `rootAt(clip, t)`, `rootDelta(actor, clip, t0, t1, scale)`, `applyRoot(actor, t0, t1, scale, clip)`, `playRoot(actor, clip, {dist|scale})`, `pairSpot(actor, clip)`, `playPair(actor, other, clip, {speed, dur, travel, other})`, `eventAt(clip, name)`.

Events (seconds): `glasses_on` on 0.6; `glasses_off` off 0.6; `give` give 0.6; `take` take 0.6; `handshake` clasp 0.5; `interact` touch 0.45; `reach` touch 0.6; `press` press 0.33; `pickup` take 0.6; `open_door` grab 0.45, open 0.6; `phone_answer` answer 0.9; `phone_hangup` hangup 0.55; `earpiece` touch 0.4; `drink` gulp 1; `eat` bite 0.65; `swallow` take 0.4, gulp 0.65; `smoke` exhale 3.2; `throw` release 0.4; `vomit` retch 0.85, 1.3; `emerge` surface 1.4; `pull_plug` grip 0.5, pull 0.85; `coat_open` open 0.7; `disarm` disarm 0.4; `draw` draw 0.12; `holster` holster 0.3; `quickdraw` draw 0.05; `standoff` draw 1.05, ready 1.25; `reload` mag 0.8, rack 1.05; `rifle_reload` mag 1.05, rack 1.32; `stop_bullets` stop 0.3; `inspect_bullet` take 0.5, drop 1.95; `takeoff` launch 0.4.

## Paired moves

`playPair(a, b, clip)` places `b` and plays both halves. Distances are between origins, in metres.

| Clip | Partner | Distance |
| --- | --- | --- |
| `counter_a`, `counter_b`, `counter_c` | `<clip>_v` | 1.0, 1.15, 1.0 |
| `throw_hip` | `throw_hip_v` | 0.8 |
| `disarm` | `disarm_v` | 0.9 |
| `finisher_a`, `finisher_b`, `finisher_c` | `<clip>_v` | 1.0, 1.2, 0.95 |
| `grab`, `choke` | `choked` | 0.75 |
| `choke_rear` | `choked_rear` | 0.35, facing the same way |
| `handshake`, `embrace`, `kiss` | same clip | 1.0, 0.34, 0.42 |

## Extra clips

Beyond `core/vocab.js`: `stance_crane` (Morpheus on one leg), `stance_wide` (Neo's reset with one arm flung high), `choke_rear`/`choked_rear`, `one_palm`, `one_flick`, `dive_shoot_f` (the forward subway dive; plain `dive_shoot` goes right), `sit_table`, `sit_offer` (seated, palms up), `sit_brace` (hauling a rope from the floor), `ride` (astride, seat 0.8), `kneel_both`, `cheer`, `lie_down_chair`, `kiss_over`, `pull_plug_self` (a line from one's own arm), and the `_v` halves above.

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
Weapon models may set `userData.gripL` for the support hand.

Rebuild with `tests/the-matrix/anim/` (see its README).
