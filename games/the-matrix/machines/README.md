# machines

Sentinels, their swarm and the other machines. `models` in `index.js` replaces shared models by name, so existing props and `V.model(name)` calls pick these up unchanged. If a model fails to load, the act's own model is used.

## Models

Use `g.addProp(id, { model, pos, data })` and change `prop.data` at any time, or `await V.model(name, opts)` in view code. Directly created models animate themselves until `userData.update` is called.

Every model has `userData.set(state)`, `userData.update(dt, state, prop)`, `userData.state`, `userData.body`, `userData.dispose()` and `userData.machine = true`.

### `sentinel`

Same size, origin, facing, options and state as the first release: head 2.5 m across, about 10 m long, faces +Z, origin at the head centre.

- Options: `scale`, `lod` (1 is the cheap version), `seed`. New: `hero` (always the detailed model), `length` (share of the usual tentacle length; 0.55 by default below scale 0.8).
- State: `mode` (`swim open attack crawl dead`), `speed`, `eyes`, `laser`, `reach`. New: `target` ([x, y, z] world point the arms and laser aim at), `scan` 0..1, `swarm` (see below).
- `scan` makes it search: the sensor dish unfolds beside the head and some arms probe ahead. Left unset, a Sentinel outside the glass of `neb-cockpit` searches by itself. It then turns three-quarters to the window, comes up close enough to fill the view, takes a cold key light of its own with lit murk behind it, turns down the set's tracking lamps and softens a `searchlight` emitter carried on it. Set `scan` to any number (0 for none) to stage and light it yourself.
- `userData.laserTip` sits where the beam lands.

Detailed Sentinels have simulated tentacles that lag, follow through, plant their feet on the floor or the hull of a `neb` prop, and bend away from the camera. Only a few per set get this treatment; the rest, and every `lod: 1` machine outdoors, share one instanced draw.

### `neb`

The Nebuchadnezzar from outside, with the same size, origin, facing, options and state as the first release: 14 × 12 × 40 m, nose toward +Z, origin at the hull centre.

- Options: `scale`, `origin` (`'base'` puts the origin under the landing gear), `hover`. New: `lod` (1 is the reduced hull), `seed`.
- State: `power`, `charge`, `hover`, `lights`, each 0..1.
- `userData.marks` (`emp`, `top`, `belly`, `nose`, `cockpit`) and `userData.pads` ([x, y, z, dx, dy, dz] each).

Powered pads carry a turbulent sheath of discharge, tendrils and bolts between neighbours and onto the hull. In flight, above about 8 m/s, discharge trails astern. Flicker follows the flash setting.

## Swarm

A swarm of instanced machines attaches by itself in `sewer` once four or more scripted Sentinels are visible. It follows them, gathers around the ship (or their `sq.look`) when they arrive, keeps the view of a detailed Sentinel held close to the camera clear, and dies outward from an `emp` effect, a `g.call('emp')`, or when most of the scripted ones die. Followers jump with their leaders on a cut. If the leaders start already gathered, so does the swarm.

Controls, all optional:

- Per beat: `g.swarm = {...}` or `g.fin.swarm = {...}`. `false` turns it off. Mutate fields at any time.
- Per prop: `prop.data.swarm = false` (not a leader), a number (weight), or `{...}` (controls for the whole swarm).
- A dedicated prop: `g.addProp('swarm', { model: 'swarm', pos, data: {...} })` leads a swarm from that point without scripted Sentinels.
- View code: `const s = V.machines.swarm({...})`, then `s.set({...})`, `s.kill(pos, { speed, delay, radius })`, `s.revive()`, `s.dispose()`. `V.machines.current` is the swarm running now. `s.backend` is `'webgpu'` or `'cpu'`.

| Field | Meaning |
| --- | --- |
| `count` | Machines simulated. Fixed at creation; lower tiers cap it. |
| `density` | 0..1 share shown. |
| `mode` | `'auto'`, `'follow'`, `'stream'`, `'orbit'`, `'hold'`. |
| `target` | [x, y, z] to gather at. |
| `pos` | [x, y, z] to lead from when there are no leaders. `on: true` also starts a swarm outside `sewer`. |
| `path` | [[x, y, z], ...] for `stream`. |
| `radius`, `spread`, `length`, `speed` | Size of the gathering, width and length of the river, cruising speed. |
| `eyes`, `scale` | Glow 0..1 and size of each machine. |
| `clear` | Metres kept free around the camera. |
| `focus` | [x, y, z, r] whose sightline stays open; `null` disables the automatic one. |
| `avoid` | [[x, y, z, r], ...] spheres to steer around. |
| `kill` | `true` or [x, y, z]. Setting it back to `false` revives. |
| `follow`, `bounds`, `gpu`, `seed` | `follow: false` ignores scripted Sentinels; `bounds: null` removes the sewer walls; `gpu: false` stays on the CPU. |

## Files

- `tuning.js`: budgets per quality level and feel constants.
- `chain.js`, `flock.js`, `hull.js`: pure simulation.
- `gpu.js`: the flocking as a WebGPU compute kernel.
- `kit.js`, `material.js`, `fx.js`, `shoal.js`: loading, rigging, shading, effects, instancing.
- `sentinel.js`, `neb.js`, `swarm.js`, `system.js`: models and per-set upkeep.
- `discharge.js`: the ship's electromagnetic discharge.
- `window.js`: staging and light for a Sentinel seen through the cockpit glass.

Assets are rebuilt with `sh tests/the-matrix/machines/build.sh`.
