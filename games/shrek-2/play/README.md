# play: movement, brawling and challenges

Try everything with `?ch=gauntlet&scene=n` or `?ch=brawl`. Tuning lives in `tuning.js`; movesets and foes in `kits.js`.

## Movement

`g.hero(ref, at, { kit, add, remove, hp, speed, noJump, cam, control, safeFall, respawn, fallFail, fallText, climbAll })`

- Coyote time, buffered and variable jumps, ledge mantling. `doublejump` and `climb` come with the `puss` and `tiny` kits.
- Climbers scale solids tagged `climb` (or with `climb: true`) by jumping at them. `climbAll: true` lets them climb anything.
- Falling below `fallY` fails the scene. `respawn: true` (and Story difficulty) puts the hero back instead; `safeFall: true` only emits `fell`.
- `mode: 'fly'` on the hero gives free flight (jump up, dodge down).
- A hero riding a quadruped steers it. `dodge` rolls; with the `run` kit, dodge while sprinting slides.

## Brawling

`await g.brawl({ text, music, kit, weapon, hp, foes | waves: [{ foes, text, start, end, until, update }], allies, until, survive, label, gap, noFail, failText, canFail, keep, restore, unarmed, update, external })`

- `until(g, F)` and `update(g, F, dt)` get `F = { list, wave, t, wt, spec }`. `list` holds the current wave's foes.
- The hero keeps the fighting kit afterwards. `restore: true` returns the previous one.
- Story difficulty cannot be lost unless `canFail`. Repeated losses quietly soften the fight.
- Foe: `{ type, char, at, n, id, actor, hp, floor, boss, name, weapon, team, speed, dmg, dmgMul, attacks, ranged, passive, target, noGrab, hover, puppet, onPhase(g, a, phase) }`.
  `attacks` lists names from `ATTACKS` in `kits.js`. `puppet: true` or a driver function takes over its movement. `a.f.passive` pauses it.
- `allies`: actor ids or foe specs. Borrowed leads fight in character.
- Props with `breakable: true` shatter when struck.
- Events: `fighter windup hit ko blocked special perfectDodge phase wave dodged jumped landed`.
- Direct calls: `g.play.damage(t, n, src, o)`, `knockOut`, `revive`, `heal`, `daze(t, sec)`, `addFighter(def, i)`, `shoot(from, to, { kind, speed, dmg, arc, color, hostile, harmless, onHit })`.

## Challenges

`await g.challenge(kind, spec)` resolves to `{ won, score, … }`. Most accept `text`, `label` and `update(s, dt, g)`.
Where losing is possible, `failText` sets the message, `noFail: true` returns `{ won: false }` and `onFail(g)` handles it yourself.

| kind | spec |
| --- | --- |
| ride | `path, mount, seat, vehicle, speed, width, fly, obstacles` (count or `[{ at: 0..1 \| target, x, kind: 'block'\|'hurdle', model, prop, look, w }]`), `look` (crate rock hay snow barrel cactus log fence), `coins, coinKind, time, cam, buttons, labels, onPoint(i, g), onBump`. `update` may return a result to end early; set `s.mul` to scale speed. |
| chase | `target, path, speed, r, hold` (share of the route before they tire), `minTime, loop, direct, onPoint` |
| escape | `to, chasers: [{ type, char, at, actor }], speed, r, strikes` |
| sneak | `to` or `until(g, s)`, `watchers: [{ actor \| char, at, path, pause, speed, range, fov, sweep, weapon }]`, `lights: [{ path \| at, r, speed, phase }]`, `cover: [target \| { at, r }]`, `hidden(g)`, `bot(i, t, g, s)`, `keep`. Set `watcher.off = true` to blind one. `searchlights` is an alias. |
| rhythm | `beats` or `dur` or `pattern: [lane \| { lane, b }]`, `bpm` (follows the tempo of `music` or the cue playing), `every, lanes, labels, moves, actor, music, window, pass, onBeat(i, hit, g, grade)`. Only fails with `failText` or `pass`. |
| tug | `label, pull, rate, start, dur, surges, mercy, update(v, g)` |
| aim | `targets: [target \| { at, r }], need, from, kind, move, label, time, ammo, respawn, radius, fx, sound, onHit(i, g), onMiss`. Frame the targets with the camera first. |
| balance | `dur, drift, band, update(offset -0.5..0.5, progress, g)` |
| keepaway | `friends, grabber, holder, item, passes, window, cam: false, onAim(i, from, to, g), onPass(i, from, to, g), onFumble`. Resolves with `holder`. |
| collect | `points, kind, need, time, lift, marker, onGet(n, g)` |
| dodge | `dur, area: [x, z, r], kind` (fireball rock milk magic pie), `fx, sound, rate, r, warn, extra, lives, from, onHit, onLand`. `s.add(pos)` drops another. |
| carry | `items: [target \| { at, to, prop, model, held, look, label }]`, `to, need, look` (sack crate suitcase gift cake barrel log), `pickLabel, dropLabel, dropText, keep, onPick, onDrop` |
| crank | `turns, label, pose` (or false), `actor, slip, sound, update(p, angle, g)` |
| mix | `steps: [label \| { label, color, at, sound }], speed, onStep(i, grade, g), update(v, i, g)` |

Pickup kinds for `g.coins`: coin star gumdrop onion apple heart gem cookie muffin flower key potion scroll egg firefly.
Projectile kinds: arrow bolt star fireball food pie rock tomato snowball milk mud gumdrop potion onion.
