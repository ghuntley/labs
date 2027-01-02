# play: set pieces

`await g.play(id, options)` runs a set piece and resolves `'perfect' | 'good' | 'ok'` (or `'time'` / `'until'` when `max` or an `until` function ends it).
Try any of them at `?play=<id>` or `?play=<id>-<variant>` (see `demo.js`), with `&auto=1` to watch the autopilot.

## Shared options

| Option | Meaning |
| --- | --- |
| `text`, `hint`, `at` | Objective and opening hint. |
| `barks: {event: group}`, `on: {event: (g, s) => …}` | React to events. `s.last` is usually the actor or prop involved. |
| `soft` | Never fail. Running out of health gives a second wind; running out of time ends with `'ok'`. `soft: false` insists on failure. |
| `fail` | Line on the clapperboard. |
| `max`, `until` | End early. |
| `preset` | A named bundle of defaults. Your own options win. |
| `buttons` | Relabel buttons. |
| `outro: false`, `slowmo: false`, `toasts: false`, `crowd: false`, `hints: false`, `loops: false` | Trim the trimmings. |

Every activity also emits `fail` when the take is blown (or let off by `soft`) and `wind` on a second wind.
Difficulty and timing assist apply everywhere. Each retake of a scene eases damage a little, and after three retakes the activity turns soft unless `soft: false`.
Feel numbers live in `tuning.js` (`FEEL`, `SWITCH`).

## fly
On-rails flight. Steer, fire (A), barrel roll through danger (B), boost (C).
```js
await g.play('fly', { text: 'Outrun the escort', len: 1800, foes: 6, barks: { hit: 'ouch' }, onAt: [{ at: 0.5, fn: g => g.bark('halfway') }] });
await g.play('fly', { preset: 'canal', curve: 'weave', ship: 'eagle' });
```
- Course: `path` [[x,y,z]…], `len` (1500) or `dur`, `speed` (60), `curve` `'weave'|'climb'|'dive'|'uturn'`, `alt`, `box` [halfW, halfH], `scale`.
- Craft: `ship` (existing prop, left at the end of the path) or `model`, `st`, `hp`, `hpLabel`, `cam` (distance), `fov`.
- Content: `rings` (10), `ringR`, `ringColor`, `ringAt: [{at, x, y, r}]`, `hazards` (14), `hazard` (prop spec), `hazardKind` `rock|mine|debris|balloon|spire|pylon|girder`, `hazardR`, `hazardAt`, `foes`, `foe`, `foeScale`, `foeHp`, `foeFire`, `fire`, `boost`, `coins`, `repair`. In `ringAt`/`hazardAt`, `at` ≤ 1 is a share of the course and x, y are −1..1.
- `theme`: `space sky hyper plaid gold descent desert city canal escape`. `ground: true | y` skims terrain. `scenery: false` drops generated surroundings; `tunnel: false`, `ir: true`.
- Presets: `getaway approach hyper plaid descent city canal escape uturn dogfight hull`.
- `cockpit: true` flies from the pilot's seat. `cockpit: 'cabin'` (automatic inside an interior set with no `path` or `ship`) streams the course past the windscreen; `crew: [ids]` sway with it, `cam` names the shot.
- `chaser: model` puts a pursuer on your tail.
- `onAt: [{at, fn}]`, `onK(g, s, k)`.
- Events: `ring perfect miss hit near kill roll boost coin repair deflect escaped end`.

### chase, escort, cockpit
Shorthands for `fly` with `mode`.
```js
await g.play('chase', { quarry: 'mercedes', len: 2000 });          // or { quarry: existingProp, mustCatch: true }
await g.play('escort', { ally: 'mercedes', allyLabel: 'The princess', foes: 8 });
await g.play('cockpit', { preset: 'descent' });
```
Chase: stay behind the quarry to close in. `endOnCatch` (true), `mustCatch`, `chaseLabel`. Events `caught`, `escaped`.
Escort: foes go for your wingmate. `allyHp`, `allyLabel`. Event `allyHit`.

## aim
Gunnery from a fixed camera.
```js
await g.play('aim', { preset: 'warning', cam: shot, targets: ['car'], need: 4, scale: 4, barks: { hit: 'near', oops: 'oops' } });
await g.play('aim', { preset: 'jam', cam: shot, targets: [{ thing: 'sb1', mark: 'radar' }], scale: 10 });
```
- `targets`: thing, id, point or `{ at | thing, model, shape, size, look, move: [x,y,z,f], path, dur, hp, r, off, mark, low, avoid, act, keep, onHit, update }`. `look`: `target dish balloon mine`.
- `need`, `hp`, `cam`, `from`, `shooter`, `fx`, `impact`, `boom`, `sfx`, `color`, `scale`, `range`, `gap`, `single`, `wobble`, `assist`, `time`, `act`, `label`.
- `miss: true` scores near misses; `near` widens the band, `oopsMax` fails after that many direct hits, `onOops`.
- `spawn(g, s)`, `every`, `alive`, `life`. `onHit(g, s, thing)`.
- `style`: `gun cannon scope zap gold pie`. `lock: seconds` requires holding the sight on target. `lob: 'jam'|'pie'`. `overlay: 'scope'|'visor'|null`.
- Presets: `warning`, `jam`, `schwartz`. The camera widens by itself if targets fall off screen (`fit: false` to stop it).
- Events: `fire hit chip miss oops lock escape`.

## shoot
Third-person blaster fight with automatic aim.
```js
await g.play('shoot', { waves: [wave1, wave2], allies: ['barf'], barks: { kill: 'fightBarks' } });
await g.play('shoot', { reflect: true, foes, barks: { reflect: 'pipe' } });   // Barf's pipe
await g.play('shoot', { preset: 'rampage', waves });                          // Vespa, two blasters
```
- `foes` or `waves`. Each foe: point, actor, or `{ at | actor, cast, hp, held, role, keep, still, gag, name }`. Roles: `grunt rusher heavy clumsy sniper` (mixed in automatically for 4+ foes; `roles: false`).
- `cast` (or list), `foeHp` (75), `foeHeld`, `foeDmg`, `weapon`, `dual`, `dmg` (15), `gap`, `range`, `hp`, `color`, `foeColor`, `allies`, `tokens`, `every`, `wind`, `keep`.
- `reflect` returns fire; `rampage` is a power trip. `cam`, `keepCam`, `keepBodies`, `pickups: false`, `gags: false`, `onKill(g, s, actor)`.
- Events: `fire kill hurt wave dodge reflect heal`.

## brawl
```js
await g.play('brawl', { foes: ['guard', 'guard2'], moves: ['punch', 'slap', 'kick'] });
```
Foes as in `shoot`. `moves`, `foeMoves`, `dmg` (10), `foeHp` (55), `weapon`, `special: false`, `specialLabel`. Events: `hit kill hurt wave dodge counter special heal`.

## duel
```js
await g.play('duel', { foe: 'helmet', until: 0.6, barks: { parry: 'clash' } });
await g.play('duel', { foe: 'helmet', start: 0.6, zaps: true });
```
- `foe`, `hp`, `foeHp` (100), `start` and `until` (shares of foe health, for multi-phase fights), `blade`, `foeBlade` (`null` for fists), `foeDmg`, `dmgK`, `wind`, `pace`.
- `zap` (ranged only), `zaps` (mixed in), `attacks: ['slash','slash2','thrust','heavy','charge','zap','feint']`, `moves`.
- `lock` blade-lock struggle (on by default for longer duels), `lockAt`. `ko` knocks the foe flat. `sheathe` restores hands and poses. `keepCam`, `side`.
- Presets: `unarmed`, `brawl`. Events: `attack hit block break parry dodge hurt crash lock lockWon lockLost won`.

## dodge
```js
await g.play('dodge', { from: 'helmet', n: 8, barks: { dodged: 'dodgeBarks' } });
```
`from`, `n` or `dur`, `every`, `r`, `wind`, `dmg`, `fx`, `sfx`, `color`, `patterns` (`one lead line ring cross rain`), `center`, `cam`, `keepCam`. Events: `warn dodged close hurt`.

## tug
A shoving or pulling match. Mash or hold.
```js
await g.play('tug', { foe: 'helmet', preset: 'knot' });
await g.play('tug', { label: 'Heave!', beam: { from: 'player', to: 'switch' }, onK: (g, s, k) => … });
```
`foe`, `who`, `style` `lock|knot|arm|strain`, `pull`, `label`, `pose`, `push`, `dur`, `hard` (can be lost), `ko`, `act`, `foeAct`, `beam`, `cam`, `keepCam`, `onK`. Presets `knot lock arm`. Events: `surge slipping won`.

## rhythm
```js
await g.play('rhythm', { style: 'aisle', to: 'halfway', crew: ['roland'] });
await g.play('rhythm', { bpm: 100, pattern: 'a.b.a--.r.c.', onBeat: (g, s, i, r) => … });
```
- `pattern`: `x` or `a b c` for lanes, `.` rest, `-` holds the note before, `r` means freeze (don't press), `|` ignored. Or `beats`. `bpm`, `div` (steps per beat), `repeat`, `lead`.
- `style`: `plain aisle radar dinks code dance march chant`, each with its own chart, sounds and backing groove (`groove: null` silences it).
- `names`, `labels` (text on notes), `sfx` (one or per lane), `notes` (sound per note), `act`, `missAct`, `pose`, `who`, `crew`, `crewAct`, `fx`.
- `to` or `path` walks the performer along, a stride per note.
- `need`, `onBeat(g, s, i, rating)`, `onHold`, `onRest`, `onTick(g, s, beat)`. Events: `hit perfect miss combo freeze`.

## focus
```js
await g.play('focus', { style: 'lift', lift: { thing: 'statue', h: 4 }, dur: 8, barks: { slip: 'liftBarks' } });
await g.play('focus', { style: 'reverse', target: sw, channel: { thing: 'maid', k: 'sw', to: 1 } });
```
- `dur` (7), `drift`, `r`, `decay`, `label`, `color`, `button`, `noHold`, `stages`, `surges`, `path` `circle|line|rise|dock|still`, `time` (soft unless `hard`).
- `style`: `schwartz dark lift reverse beam dock tractor`. `who`, `pose`, `target`, `beam: { from, to, fx, off, scale, color }`.
- Built-in payoffs: `lift: { thing, h, to }`, `slide: { thing, to }`, `channel: { thing, k, from, to }`.
- `onK(g, s, k, on)`, `onStage(g, s, n)`, `onSlip`. Events: `stage slip surge done`.

## balance, sneak, search, run, scrub, keypad, steps
Still the baseline versions; their options are listed at the top of each in `skill.js`.
