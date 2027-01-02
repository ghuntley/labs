# fx: effects and loose physics

`const fx = await createFx(R)` implements the fx interface of the contract. Vectors may be `[x, y, z]` or `THREE.Vector3`.
Colours may be hex numbers, CSS strings, `THREE.Color` or linear `[r, g, b]`. Every handle has `set`, `stop` and `remove`.

## Calls

- `await fx.preload(names?)` compiles shaders and fetches debris materials for the names given.
- `fx.burst(name, { pos, dir, normal, scale, color, to })`. Extra: `delay` (s), `kind` (matter for impact, debris, crumble), `count`, `size`.
  With `to`, tuning effects travel from `pos` and land at `to`. Returns false for unknown names.
  `shockwave` with a `dir` is a forward shove; without one it spreads all round. `muzzle` without `dir` fires at arm's length from a head, toward sparks struck in the same frame.
  A point buried inside a building (found through the ground function) is moved out to the face toward the camera; `exact: true` prevents that.
  `dust`, `debris`, `riseDust` and `impact` given a sideways `normal` act on one stretch of wall, which suits a moving city. Many bursts at once each spend fewer particles.
- `fx.emit(name, { pos, size, rate, color, parent, dir })`.
  `size` is in metres: a number is the width, `[w, h, d]` a box centred on `pos`. `rate` multiplies the natural rate (1 = normal).
  Wide sources spread over their area: `steam` of 4 m or more is vapour over a pool, a wide `fire` is a burning house.
  `caustics` with a number fills the room around it; with `dir` or a flat box it lies on one surface.
  Extra: `scale` (multiplier instead of `size`), `on`, `warm: false`, `light: false`, `smoke: false`.
- `fx.beam({ from, to, kind, power, clash })`. `from`/`to` may be arrays, a live `Vector3`, an Object3D, a figure, `{ fig, bone }` or a function.
  Will shows as a current of stirred air that bends the picture, carries dust and makes the surfaces it bears on swim.
  Width follows length. Seen from behind, loose knots of pressure travel down it; where it meets a building, dust and grit come off the wall.
  In a `clash` two pressures meet in a buckled front that bows away from the side gaining. Loose pieces hang in the air about it and the ground splits beneath; the cracks outlast the contest.
  An `arc` sent from the far end of a clash is drawn as a surge of that pressure. A clash at close quarters, most of all against a wall, is held back so it does not flood the frame.
  Extra: `scale`, `color`, `color2`, `arcs` (electric discharge along it; off unless set). `handle.point` is where the wills meet.
- `fx.aura(target, { kind, power })`. Target: Object3D, figure, city building, `Box3`, or `null` with `pos` and `radius`. On large things a held aura gathers about the point where the beam lands.
  Things without a usable surface get their strain laid over whatever stands inside their bounds. Extra: `color`, `wear` (0..1, opens fissures in a shield; follows Mr. Book's guard by itself), `handle.hit(pos, k)`.
- `fx.debris({ pos, count, kind, size, vel, spread })`. `size` in metres, `vel` a vector or a speed. Without `vel`, heavy pieces (0.4 m and up) placed more than 5 m above the floor drop in a stagger. Extra: `gravity`, `life`, `color`, `delay` (stagger in s). Stone 1.5 m and larger comes as torn sections of facade. Masonry that lands hard may break again.
- `fx.shatter(obj, { point, dir, force, kind })` takes ownership of `obj`. `force` 1 is a firm blow, 0 lets it collapse, 3 is violent; `speed` gives m/s directly.
  `kind` is guessed when omitted; `'glassDust'` pours the pane down as dust. Props keep their own surfaces. Extra: `radius` (break only a hole), `count`, `gravity`, `life`.
  Solid things break into interlocking cells cut along the real surface, each closed with a raw interior; brickwork parts in clumps along its joints.
  Children named `frag_*` or marked `userData.frag` are used as pieces modelled ahead of time (`userData.kind` on a child sets its matter).
- `fx.setGround(fn | height | city | world)`. Given the game's collision `World`, debris also stops at walls.
- `fx.water({ kind, pos, size: [w, d], parent })`. `level` is a height in the same frame as `pos[1]`. `agitation` 0..2. `flow` is m/s or `[x, z]`.
  An ocean 200 m or wider reaches the horizon. Laid just over flat ground, its shore is the edge nearest the middle of the set and the deep is imagined.
  Extra options: `shape` ('rect' | 'round' | 'tub'), `depth`, `color`, `yaw`, `shore` ([x, z] toward land, `{ dir, at }` or false), `surf`, `front`, `surge` (s or false), `glow`, `caustics`, `clarity`, `mirror`.
  Extra on the handle: `heightAt(x, z)`, `contains(x, z)`, `set({ front, surge, instant })`.
- `fx.weather(kind | null, k, { add, instant })`.
- `fx.goalMark()` and `fx.missiles()` stand in for `goalMark` and `Missiles` of `js/view/marks.js`, with the same calls. The stage uses them by itself.
  The goal is the intended roofline drawn just off the masonry, with corner ticks and chevrons for the way to travel. It is hidden by whatever stands in front.
  Hurled masonry comes in six broken pieces of facade that trail grit. Bolts and waves of force are torn, refractive fronts. Tune them under "marks of play" in `tuning.js`.

## Extras

- `fx.load(info)` and `fx.attach(ctx)` are called by the stage for each set. Through them effects learn what the ground is made of and who stands where.
  They also stage set pieces unasked (`fx.tuning.on.setPieces`): a city building animated toward more `damage` and less `h` collapses in sections of facade and rolling dust,
  rising buildings grind dust out at their foot, the `plug` of `edge` breaks blow by blow and is drawn into the void, and `bigTank` in `aquarium` spills its water.
- Bursts `collapse` (`size: [w, h, d]`, `pos` at the foot, `to` height left, `dur`, `yaw`) and `spill` (water let go along `dir`; `width`, `reach`, `height`).
- Bursts: `explosion`, `arc`, `grit`, `tuneFail`, `paper`, `crack` (splits the floor, or a wall given `normal`; `open` and `life` in seconds). Emitters: `pour`, `cigarette`.
- `fx.setColliders(boxes | city | world)`, `fx.push(pos, radius, speed)`, `fx.waterAt(x, z)`, `fx.setEnv({ look, ambient, sun, sunDir, daylight, exposure, wind, interior })`.
- `fx.impulse` offers `{ trauma, shake, x, y, roll }` for the camera. `fx.onImpact = (kind, pos, speed, radius) => {}`.
- `fx.tuning` (see `tuning.js`; `fx.tuning.on` switches layers off), `fx.stats()`, `fx.names`.

## Tools

- `tests/dark-city/fx/dev.html?scene=clash&q=high` shows one effect at a time.
- `node tests/dark-city/fx/shoot.mjs out clash,pool` and `node tests/dark-city/fx/game.mjs out midnight:1:7:1.2` take stills.
- `node tests/dark-city/fx/reel.mjs out --tag tune [--strip]` captures the fixed comparison shots in `shots.mjs`.
- `node --test tests/dark-city/fx/fx.test.mjs`. `python3 tests/dark-city/fx/bake.py` and the scripts in `tests/dark-city/fx/art/` rebuild the textures.
