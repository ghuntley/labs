# training: act 2

Chapters `pod`, `neb`, `construct`, `dojo`, `jump`, `red-dress`, `sentinel`, `cypher` (film 1942–4028 s).

| Path | Contents |
| --- | --- |
| `<chapter>.js`, `lines/` | Beats and dialogue |
| `lib.js` | Staging, conversation coverage, choices, exploration, intercuts |
| `play.js`, `tuning.js` | Bespoke mechanics on `g.activity` and their tuning |
| `crowd.js` | Deterministic pedestrian flow |
| `sets/` | Pure set data. `own.js` holds the act's private sets |
| `view/` | Set views. `kit.js` is the shared runtime |
| `models.js` | Small props and stand-ins for `neb` and `sentinel` |

## Shared sets

`construct`, `dojo`, `neb-core`, `neb-quarters` and `neb-cockpit` keep every placeholder anchor, prop and variant at its original position. Each file in `sets/` describes its layout.

Every view returns `cache: true` and `resume(g)`. All content lives under `root`, and state is derived each frame, so intercutting is cheap and nothing leaks between visits.

Steer a view for the current beat with `g.call('set', {...})`. Values reset at the next beat or set change; `g.call('set', null)` resets them at once.

### `neb-core`
- 16 × 16 × 6 m. Core radius 1.6 at the origin, operator console on the −Z wall.
- `chair0`–`chair6`: Neo, Morpheus, Trinity, Cypher, Apoc, Switch, Mouse. Lie an actor there with pose `lie_chair` and `mode: 'fixed'`. Chairs are non-solid props.
- `besideN` and `headN` are standing spots beside each chair and its head end.
- `body` (floor near the console), `stash` and `stash2` (lockers in two corners), `breach` (ceiling at (−4, 6, 2)) with `breach_floor`, `plaque`, `core_front`, `ladder_up`, `gather`.
- Variants `night`, `alarm`, `wrecked` (torn ceiling at `breach`, fire and sparks), `dark`.
- `g.call('set', { power: 0..1, alarm: 0..1, screens: 0..1, code: true })`. `code` tints the monitors green. `screens` prop state below 0 turns the monitors off.

### `construct`
- No fixed colliders. `chairs` adds two armchairs and a television; `guns` adds the non-solid `racks` prop with a clear aisle along Z (|x| < 1.6).
- `tv` prop state: 0 off, 1 city, 2 ruins, 3 static, 4 towers. `g.call('set', { tv, appear: 0..1 })` overrides the channel and scales the furniture in.

### `dojo`
- Hall x −11..9.5, z −7..7, ceiling 7 m, shrine in the +X wall. Posts at z = ±5, plus two flanking the shrine at x = 7. Extra anchors `shrine`, `entry`, `wall_n`, `wall_s`.

### `neb-quarters`
- `door` prop state 0 open (default), 1 closed. Non-solid. Variant `night`. `g.call('set', { power })`.

### `neb-cockpit`
- Seat pilots at `pilot`/`copilot` with `sit` or `sit_drive` and `mode: 'fixed'`. The camera passes through the windshield at z = 2; `outside` lies in the tunnel beyond.
- Variants `dark`, `alarm`. `g.call('set', { power, contact: 0..1, emp: 0..1, outside: false, track: [x, y, z] })`. `contact` moves a blip on the hologram, `emp` lights the EMP warning, `outside: false` hides the tunnel and `track` lights something passing outside.

## Inside the act

Chapters drive views through `ch(g, {...})` in `lib.js`, a beat-scoped object the views read every frame.

`cover()` and `talk()` frame conversations around walls and bystanders. `intercut()` cuts to the crew watching on the main deck and back.

Mechanics in `play.js`: `struggle`, `steady`, `timing`, `lookAround`, `balance`, `glide`, plus `act()` for one-offs. All work with keyboard, gamepad and touch, time out safely and have an autopilot. `steady` and `timing` widen after misses. Numbers and switches are in `tuning.js`.

## Tests and tools

```
node --test tests/the-matrix/training/training.test.mjs
node tests/the-matrix/training/cache.browser.mjs
node tests/the-matrix/training/shots.mjs list.json outdir
sh tests/the-matrix/training/build.sh [core dojo ...]
```
