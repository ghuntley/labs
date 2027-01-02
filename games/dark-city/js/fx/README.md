# fx: effects and loose physics

`const fx = await createFx(R)` implements the fx interface of the contract. Vectors may be `[x, y, z]` or `THREE.Vector3`.
Colours may be hex numbers, CSS strings, `THREE.Color` or linear `[r, g, b]`. Every handle has `set`, `stop` and `remove`.

## Calls

- `await fx.preload(names?)` compiles shaders and fetches debris materials for the names given.
- `fx.burst(name, { pos, dir, normal, scale, color, to })`. Extra: `delay` (s), `kind` (matter for impact, debris, crumble), `count`, `size`.
  With `to`, tuning effects travel from `pos` and land at `to`. Returns false for unknown names.
- `fx.emit(name, { pos, size, rate, color, parent, dir })`.
  `size` is in metres: a number is the width, `[w, h, d]` a box centred on `pos`. `rate` multiplies the natural rate (1 = normal).
  Extra: `scale` (multiplier instead of `size`), `on`, `warm: false`, `light: false`, `smoke: false`.
- `fx.beam({ from, to, kind, power, clash })`. `from`/`to` may be arrays, a live `Vector3`, an Object3D, a figure, `{ fig, bone }` or a function.
  Extra: `scale`, `color`, `color2`, `arcs`. `handle.point` is where the wills meet.
- `fx.aura(target, { kind, power })`. Target: Object3D, figure, city building, `Box3`, or `null` with `pos` and `radius`. Extra: `color`, `handle.hit(pos, k)`.
- `fx.debris({ pos, count, kind, size, vel, spread })`. `size` in metres, `vel` a vector or a speed. Extra: `gravity`, `life`, `color`.
- `fx.shatter(obj, { point, dir, force, kind })` takes ownership of `obj`. `force` 1 is a firm blow (0 lets it collapse; above 3 it is read as m/s).
  `kind` is guessed when omitted; `'glassDust'` pours the pane down as dust. Extra: `radius` (break only a hole), `count`, `gravity`, `life`.
- `fx.setGround(fn | height | city)`.
- `fx.water({ kind, pos, size: [w, d], parent })`. `level` is an absolute height like `pos[1]`. `agitation` 0..2. `flow` is m/s or `[x, z]`.
  Extra options: `shape` ('rect' | 'round' | 'tub'), `depth`, `color`, `yaw`, `shore`, `surf`, `front`, `surge`, `glow`, `caustics`.
  Extra on the handle: `heightAt(x, z)`, `contains(x, z)`, `set({ front, surge, instant })`.
- `fx.weather(kind | null, k, { add, instant })`.

## Extras

- Bursts: `explosion`, `arc`, `grit`, `tuneFail`, `paper`. Emitters: `pour`, `cigarette`.
- `fx.setColliders(boxes | city)`, `fx.push(pos, radius, speed)`, `fx.waterAt(x, z)`, `fx.setEnv({ look, ambient, sun, sunDir, daylight, exposure, wind, interior })`.
- `fx.impulse` offers `{ trauma, shake, x, y, roll }` for the camera. `fx.onImpact = (kind, pos, speed, radius) => {}`.
- `fx.tuning`, `fx.stats()`, `fx.names`.
