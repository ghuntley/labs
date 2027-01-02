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
| `outro: false`, `slowmo: false`, `toasts: false`, `crowd: false`, `hints: false`, `loops: false` | Trim the trimmings. `crowd: true` always applauds a clean finish. |

Every activity also emits `fail` when the take is blown (or let off by `soft`) and `wind` on a second wind.
Difficulty and timing assist apply everywhere. Each retake of a scene eases damage a little, and after three retakes the activity turns soft unless `soft: false`.
Feel numbers live in `tuning.js` (`FEEL`, `SWITCH`).
Tests: `node --test tests/spaceballs/play/*.test.mjs`, and `node tests/spaceballs/play/browser.mjs [keys,pad,touch,mouse] [demo,…]` and `node tests/spaceballs/play/touch.mjs` to play through real input in Chrome.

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
- `style`: `plain aisle radar dinks code dance march chant`, each with its own chart, sounds and backing groove (`groove: null` silences it). Without a style the groove follows the scene's music.
- `names`, `labels` (text on notes), `sfx` (one or per lane), `notes` (sound per note), `act`, `missAct`, `pose`, `who`, `crew`, `crewAct`, `fx`.
- `to` or `path` walks the performer along, a stride per note. `face` (a target or yaw) keeps them turned that way; dancers face the camera.
- Touch players tap the matching side of the screen. A mouse click plays whichever note is due.
- `need`, `onBeat(g, s, i, rating)`, `onHold`, `onRest`, `onTick(g, s, beat)`. Events: `hit perfect miss combo freeze`.

## focus
```js
await g.play('focus', { style: 'lift', lift: { thing: 'statue', h: 4 }, dur: 8, barks: { slip: 'liftBarks' } });
await g.play('focus', { style: 'reverse', target: sw, channel: { thing: 'maid', k: 'sw', to: 1 } });
```
- `dur` (7), `drift`, `r`, `decay`, `label`, `color`, `button`, `noHold`, `stages`, `surges`, `path` `circle|line|rise|dock|still`, `time` (soft unless `hard`).
- `style`: `schwartz dark lift reverse beam dock tractor romance`. `who`, `pose`, `target`, `beam: { from, to, fx, off, scale, color }`.
- Built-in payoffs: `lift: { thing, h, to }`, `slide: { thing, to }`, `channel: { thing, k, from, to }`.
- `onK(g, s, k, on)`, `onStage(g, s, n)`, `onSlip`. Events: `stage slip surge done`.

## balance
Keep a tipping load level.
```js
await g.play('balance', { style: 'luggage', path: ['hatch', 'aisle'], barks: { drop: 'haul' } });
await g.play('balance', { style: 'march', path: ['trek1', 'trek2'], crew: ['barf', 'vespa'], rider: 'dot' });
```
- `dur` (10) or `path` with `speed`, `tip`, `drops` (fail after that many), `label`, `goalLabel`, `sfx`, `fx`, `button`, `steady: false`.
- `style`: `luggage trunk tray cup grip march strut carry`. Indoors `march` becomes `strut`. `quips` replaces the lines on a drop. A named style poses the carrier, adds a load and, on a path, films from the front quarter (`keepCam` or `cam: false` to prevent, `cam: {...}` for a follow camera).
- `who`, `pose`, `load` (`'stack' 'tray'`, a model, a prop spec or an existing thing), `loadAt` [r,u,f], `keepLoad`, `rider` (actor carried), `crew`, `crewPose`.
- `onLean(g, s, v)`, `onDrop`, `onLeg(g, s, i)`, `onK`, `onGust(g, s, dir)`. Events: `drop gust wobble save steady`.

## sneak
```js
await g.play('sneak', { preset: 'disguise', to: 'cells', crew: ['barf'], guards: [{ actor: 'patrol', path: ['a', 'b'] }, { at: 'post', sweep: 0.8 }], barks: { seen: 'spotted' } });
```
- `guards: [{ at | path, cast, actor, held, pose, face, range (9), fov (1.1), sweep, rate, speed, pause, turnEvery, asleep, safe }]`, `to`, `via` (checkpoints), `r`, `speedK`, `pose`, `rate`, `cast`, `held`.
- `caught: 'fail' | 'reset'`, `lives`, `onCaught`. `freeze` (hold to act natural), `freezeLabel`, `freezePose`. `distract` (toss a noise), `takedown` (from behind; `onTake(g, s, actor)` replaces the knockout), `disguise` (hurrying looks guilty).
- Presets `stealth disguise pinch`. `crew`, `cam`, `cones: false`, `curious: false`, `keep`.
- Events: `seen lost caught fooled freeze distract takedown leg passed`.

## search
```js
await g.play('search', { style: 'shelf', items: [{ at: 'a', decoy: true }, { at: 'b' }], barks: { decoy: 'shelf' } });
await g.play('search', { style: 'sense', items: ['hatch'], barks: { warm: 'sense' } });
```
- `items`: point or `{ at | thing, label, model, shape, size, color, item, look, hidden, decoy, r, keep, text, bark, act, sfx, when, onFind }`. Without `items`, `n` finds and `decoys` are scattered around `center` within `spread`.
- `need`, `r` (2), `auto`, `mark`, `label`, `act`, `sfx`, `fx`, `time`, `held`, `pose`, `wrong` (lines for decoys).
- `scan` hot/cold meter, `scanR`, `scanLabel`, `beep`, `onHeat`. `clue` a sound or dialogue group heard from the target. `ping` button for a bearing. A marker appears after `hintAfter` (25 s) unless `help: false`.
- `style`: `plain shelf comb sense cells pods shop`. `look`: `find vhs mound loot canister toys doll`.
- `onFind(g, s, item)`. Events: `find decoy warm clue ping stuck`.

## run
```js
await g.play('run', { preset: 'chase', path: ['a', 'b', 'c'], crew: ['barf'], chasers: ['g1', 'g2'], door: true });
```
- `path`, `speed` (6), `width` (2), `obstacles` (count, or list of 0..1 or `{ at, kind: 'low'|'hurdle'|'high'|'tall', x, look, model, size }`), `pickups`, `time`, `lives`, `label`.
- `model` or `shape` with `size`, `color` replaces the dressing. `style`: `wedding palace base escape desert street`; presets `wedding escape chase desert`. `variety: false` keeps only side obstacles.
- `door: true | at` ends with a dive under a closing blast door. `crew`, `chasers`, `blasts`, `jump`, `slide` (button names).
- `onK`, `onLeg(g, s, i)`, `onAt: [{at, fn}]`, `onHit`. Events: `hit clear near coin jump slide door end`.

## scrub
```js
await g.play('scrub', { style: 'tape', stops: [0.4, { at: 0.8, label: 'Now' }], vhs: true, onScrub: (g, s, v, dir) => …, onStop: (g, s, i) => … });
```
`stops` (0..1 or `{ at, label, tol, drift, fn }`), `start`, `tol`, `rate`, `blind`, `label`, `button`, `gap`, `auto` (locks by dwelling), `time`, `vhs`, `style` `tape dial safe signal scan`, `onMiss`. Events: `stop miss`.

## keypad
```js
await g.play('keypad', { code: '12345', oneByOne: true, await: true, ask: (g, s, i) => g.say(`d${i + 1}.1`) });
```
`code`, `keys`, `cols`, `show: false` hides the code (help appears after misses), `oneByOne`, `guide`, `gap`, `lead`, `ask(g, s, i, key)` before each key, `onKey(g, s, i, key)` (`await: true` waits for a returned promise or number of seconds), `waitFor(g, s)`, `reset`, `sfx`, `act`, `time`. Events: `key miss done`.

## steps
```js
await g.play('steps', { list: true, gap: 1, steps: [{ label: 'Unfold the hull', kind: 'hold', fn: … }, { label: 'Crank out the arms', kind: 'mash', button: 'b' }] });
```
- `steps: [{ label, short, at, r, button, kind: 'press'|'hold'|'mash'|'tap'|'wait', dur, need, limit, gap, fn, enter, onK, onMiss, sfx, fx, shake, act, who, bark, cam, await }]`.
- `walk`, `any` (any order), `time`, `limit`, `gap`, `list` (checklist panel), `await` (wait for promises from `fn`), `onStep(g, s, i, step)`. Events: `step miss late`.
- Without `walk`, a tap or click anywhere on the picture works the current control.

## stash
Hide the evidence before inspection.
```js
await g.play('stash', { style: 'dolls', n: 5, to: 'chest', watcher: { cast: 'sandurz', at: 'door' }, barks: { caught: 'caught' } });
```
`items` (point or `{ at | thing, look, item, model, hold, label, onPick, onDrop }`) or `n`, `to` (one or several hiding places), `carry` (2), `time` (0 for none), `hard`, `watcher: actor | { cast, at, every }`, `auto: false` (require a press), `toss: false`, `style` `contraband dolls tidy haul`, `onPick`, `onDrop`, `onPeek`. Events: `grab stash swish warn peek clear caught done`.

## herd
```js
await g.play('herd', { style: 'dinks', n: 6, to: 'templeOut' });
await g.play('herd', { style: 'guards', flock: ['g1', 'g2', 'g3'], to: 'cell' });
```
`flock` (actors or points) or `n` with `cast`, `to`, `r`, `center`, `spread`, `mode: 'lead'|'drive'`, `style` `dinks critters guards guests zoo`, `need`, `time`, `hard`, `keep`, `onHome(g, s, actor)`. Events: `call join home`.

## scan
Sweep a view and pick the right contact. Accepts the same shape as the core `scan`.
```js
await g.play('scan', { style: 'stars', from: 'starr', barks: { miss: 'starMiss' } });
await g.play('scan', { style: 'scanner', from: camPos, spots: [{ yaw: 0.4, pitch: -0.1, ok: true }, { yaw: -0.3, pitch: 0.1, text: 'Laundry.' }] });
```
`from`, `yaw`, `pitch`, `toward`, `fov`, `range`, `dist`, `tol`, `speed`, `spots: [{ yaw, pitch } | { at | thing, mark }]` with `ok hidden prop look color text bark fn`, `need`, `n`, `decoys`, `meter`, `lock` (hold to scan), `ping`, `label`, `hide` (the hero), `keep`, `time`, `style` `stars scanner binoculars scope`, `onFind`, `onMiss`. Events: `hover found miss ping`.

## mash
```js
await g.play('mash', { label: 'Bop!', need: 20, act: ['punch', 'slap'], onK: (g, s, k) => …, onPress: (g, s, n) => … });
```
`need`, `decay`, `hold`, `goalLabel`, `sfx`, `fx`, `at`, `act`, `pose`, `who`, `loop`, `stages`, `onStage`, `ratchet`, `limit`, `hard`, `par`. Events: `stage done`.

## Dressing for core activities
`pump`, `holdWalk`, `timing` and `scan` from `core/blocking.js` pick up light dressing from `view/core.js`: a livelier meter, a marked path, a clearer cue and a scanner reticle. Pass `dressing: false` to leave them bare.
