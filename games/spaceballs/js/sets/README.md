# sets

The places shared across acts. Layout, marks, props, shots and variants live in `data/<set>.js`; each view is `<set>.js` and loads on demand. Rendering builds on `js/fleet/`.

## Common controls

- Most sets have an `fx` prop: `g.prop('fx').set('alarm', 1)`. `lights` dims the room and `alarm` turns it red wherever those channels exist.
- Channels jump with `set` and ease in the view, or follow `tween` exactly.
- `bridge`, `rv`, `office` and `control` have a `main` monitor and a `feed` shot. A live feed wins; otherwise the monitor mirrors matching `g.screen` kinds, then shows its idle picture.
- Sets also react on their own: `alarmLight` and `siren` emitters and the `alarm` look raise the alarm, `warp` and `plaid` emitters fill windows, and a transporter lights when someone on it dissolves.

## Sets

| Set | Variants | Controls |
| --- | --- | --- |
| `space` | `warm druidia vega spaceball asteroids hyper clear` | `fx.warp`, `fx.plaid` wrap a tunnel along +z around the camera; `fx.dust`. |
| `bridge` | `maid alarm red maidAlarm` | `door.open`, `coffee.on`, `radar.on/jam`, `rental.open`, `brake.on`, `speedo.level` 0..4 (1+ streaks, 4 plaid), `cancel.open`, `fx.alarm/warp/plaid/lights`. In `maid`: `pod1..4.open/gone`. The rental TV is screen `tv` and mirrors `tape`. |
| `rv` | `desert night canal day city hyper dusk` | `door.open`, `hatch.open`, `lever.on`, `scope.down`, `tank.open/glow`, `glovebox.open/empty`, `autopilot.on`, `mess.on`, `fx.warp/plaid/alarm/lights/curtains/tv`. |
| `car` | `day` | `roof.open`; show `ladder` to lower it; `fx.warp/alarm/lights/beam`. The handset hides while someone holds a phone. |
| `office` | `surgery` | `drawer.open`, `door.open`, `pod.on`; show `table` for the operating slab, `table.tilt` 1 lays it flat; `fx.lights/alarm/surgery/tv`. |
| `control` | `alarm` | `pod.on`, `door.open`, `fx.lights/alarm/tv`. Extra seats `op1..6`. |
| `chapel` | `again` | `door.open`, `exitDoor.open` (also opens for anyone running at it), `fx.lights/petals`. Extra seats `guest1..32`. |
| `grounds` | `again palace golden` | `sign.take` 1 first wedding, 2 second; `ramp.tilt` lifts the cradle 1 m and tips it 0.35 rad; `fx.fountains/petals`. |
| `desert` | `night harsh dusk golden` | Show `fire` for the campfire, `fire.on`; `hatch.found/open`; `fx.wind/wreck`. `DUNES` and `dune(x, z)` are exported from `index.js`. |
| `throne` | `study` | `door.open`, `fx.lights/gale`. A choking actor or a wind emitter also starts the gale. |
| `lair news royal comms` | | Backdrops for feeds. Marks `host side side2 front back`. The news inset appears once `g.screen` has shown `news`. |

## Building a set

`stage.js` loads `assets/sets/<name>.bin`:

```js
export default built('name', { art, sky, gnd, amb, gain, direct, surf, mirror }, (S, B, def) => ({
  reset() {}, update(dt, g) { S.move('door', S.st(g, 'door').open); },
}));
```

`S` offers `P` (parts), `move`, `show`, `group`, `chan`, `dim`, `st`, `monitor`, `live`, `many`, `screens`, `own`. Fill lights authored in Blender are evaluated in the set's own shader, so rooms stay lit on every tier.

- `common.js`: `ambience`, `transporter`, `viewer`, `slide`, `swingDoors`, `roller`, `addFx`, `starChart`, `standby`.
- `art.js`: signs, crests, portraits, instrument screens and `mirror` for `g.screen`.
- `fx.js`: `warpTunnel`, `card`, `flame`, `shimmer`, `threads`, `drift`, `pane`.
- `outside.js`, `terrain.js`: scenery beyond windows and heightfield ground.

## Rebuilding

```
python3 tests/spaceballs/sets/surfaces.py
blender -b --python tests/spaceballs/sets/build.py -- [name ...]
node --test tests/spaceballs/sets/sets.test.mjs
node tests/spaceballs/fleet/smoke.mjs --only sets
```

Build scripts read marks from `data/`, so rebuild a set after moving furniture marks.
