# anim

Animation library and runtime animator. `createAnim(R)` loads `assets/anim/*.mxa`; `bind(fig, actor)` returns `{update(dt, actor, ctx), reset(), dispose()}`.

## What the animator reads from an actor

| Field | Effect |
| --- | --- |
| `base` | Looping pose or locomotion set. `idle` picks a per-character idle. `fight_idle*` uses combat footwork. Any gait clip (`sneak`, `limp`, `crouch_walk`) selects that gait. |
| `speed`, `moveDir` | Drives the blend space. Gait phase follows distance travelled, and planted feet are locked. |
| `crouch`, `grounded`, `mode` | Crouch set, automatic jump/fall/land, `fly`/`fly_hover` in `fly` mode. |
| `act` | One-shot sampled at `act.t`. `act.upper` layers on the upper body. Optional `act.w` (weight) and `act.mirror`. |
| `lookAt` | Gaze across spine, neck, head and eyes. Optional `actor.lookW`. |
| `aim` | `{yaw, pitch, w}` in world yaw with pitch positive up, or `{to:[x,y,z], w}`. `{yaw, pitch, rel:true}` is relative to the actor. |
| `ik` | `{handL, handR, footL, footR}`: world `[x,y,z]` or `{pos, w}`. |
| `hands`, `held` | Finger poses. Held guns select the matching stance; props select a grip and carry pose. |
| `face`, `faceW`, `talk`, `speaking` | Blended expressions, blinking, lip flap. Speaking actors gesture automatically; `data.gestures = false` disables it. |
| `ragdoll` | `{impulse:[x,y,z], t, point?, power?, blend?, w?}`. Impulse is m/s. Clearing it blends back to animation. |
| `flinch` | `{dir, k, seq}` adds a physical flinch. Drops in `hp` flinch automatically. |
| `data.seat` | Seat or bed height override in metres. |
| `data.style` | Overrides fields of the character style in `style.js`. `data.stance = false` stops the automatic fight stance. |

## Metadata (`meta.js`, safe in simulation)

`CLIP_META[name]` = `{dur, loop, hold, upper, root, hits}` plus, where relevant:
`move` (horizontal metres, ≥ 0), `travel` [x,y,z] (x = actor's left, z = forward), `path` (12 samples of travel), `reach` (metres ahead of the origin at contact), `at` (contact point), `limb`, `cancel` (seconds), `pair` `{clip, dist, yaw, x?}`, `speed` (m/s of a gait), `start`/`end` (pose clip it begins or ends in), `events` `[[t, name]]`.

Helpers: `rootAt(clip, t)`, `rootDelta(actor, clip, t0, t1, scale)`, `applyRoot(actor, t0, t1, scale, clip)`, `playRoot(actor, clip, {dist|scale})`, `pairSpot(actor, clip)`, `playPair(actor, other, clip)`.

## Placement

- Sitting: origin on the floor under the seat centre, seat 0.45 m. Desk 0.75 m.
- `lie`: bed top 0.5 m, head toward −Z. `lie_chair`: seat 0.6 m, backrest 25° above horizontal, feet toward +Z.
- `hang`, `climb`, `shimmy`: grip 2.1 m up, 0.3 m forward.

## Runtime extras

`V.anim.tuning` (live values, see `tuning.js`), `V.anim.onStep = (actor, side, pos, speed) => …`, `V.anim.sample(clip, t)`, `V.anim.list()`.
Weapon models may set `userData.gripL` for the support hand.

Rebuild with `tests/the-matrix/anim/` (see its README).
