# Set pieces

`const r = await g.play(kind, spec)` resolves `{ won, grade, ...extra }`.

Every spec accepts `text` (goal), `hint` (`{use}`-style tokens), `easy`, `noFail` and `fail` (message).
Most games forgive mistakes and only lower the grade. Add `strict: true` to make failure possible, or `noFail: true` to get `{ won: false }` back.
All fields are optional. Try one with `?game=<kind>&place=yard&spec={...}`.

## Investigation
- `search` `{ items, count, text, par, revealAfter, onEach(key, n), onShared(key, g) }` → `{ found }`. Items as in `g.gather`. `hidden: true` items appear when the player uses a knack; with `need`, only that friend's knack finds them from afar.
- `inspect` `{ title, text, art | paint(ctx, w, h), spots: [{ id, label, text, x, y, line, clue, run, show }] }`. The picture is 3:2; x and y run 0..1.
- `deduce` `{ events: [{ id, text, short, time, line, clue, wrong }] }` in the right order, or `{ rounds: [{ q, ask, options: [text | { text, line, why, need }], answer, right, wrong, clue }] }` → `{ misses }`.
- `bluff` `{ with, label, start, limit, strict, recover, rounds: [{ ask, q, limit, options: [{ line | text, heat: -1..1, reply, need, only, key, value, run }] }] }` → `{ heat, slips }`. Negative heat calms. Without `strict` a full meter drops back after `recover`.

## Vehicles
- `drive` `{ car, to | distance | route: [targets], traffic 0..1, models, siren: true | 'on', limit, chase, flee, careful, bumps, strict, maxSpeed, hazards, hazard, obstacles: [{ model, at, hard }], sidewalk, cruise, passengers, lines, events: [{ at 0..1, run(g, s) }], onBump, onHorn, onStep(g, s, dt), stop, rolling, cam: false, cover: false }` → `{ bumps, near, time }`.
  Unseated party members get in automatically (`seat: false` prevents it). In events, `s.hold = true` stops the car, `s.cap` limits speed, `s.finish = true` ends the drive, `s.free = true` lifts lane limits. Every event and line runs before it resolves.
- `ride` `{ car, sec, speed, lines, run(g, car), route, cam: 'ride' | 'chase' | false, traffic, rolling }`.
- `push` `{ car, to | distance, pushers, heaves }`.

## Action
- `dodge` `{ from: id | [ids], kind: 'swing'|'punch'|'zap'|'grab'|'swipe'|'throw', count, lives, scripted, actor, onHit, onDodge, cam: false }` → `{ hits }`. `scripted` lands the last blow. Only fails with `lives`, `strict` or `noFail`.
- `scuffle` `{ foes, goal: 'win'|'survive'|'escape', to, sec, hp, forgiving }`.
- `sneak` `{ to, r, watchers: [{ actor, path, fov, range, pause, sweep }], tricks, strict, caught, onSeen }` → `{ seen }`.
- `haul` `{ thing, path | to, label, meter, noise, speed, crew, warn, bump, oops, strict, onWarn, onWake }`.

## Small games
- `timing` `{ label, rounds, speed, width, act, actor, sound, once, strict, onHit, onMiss }`.
- `balance` `{ label, sec, drift, limit, actor, onStep }`.
- `effort` `{ label, sec, limit, hold, act, sound, onStep }`.
- `toss` `{ item, at, up, count, from, lives, sound, onHit, onMiss }`.
- `catch` `{ item, count, from, lives, onHit }`.
- `fiddle` `{ kind: 'pack'|'pour'|'count'|'untangle'|'pick'|'dial'|'rps', steps, label, verb, number, each, sound }`. For `rps`, `win` or `lose` fixes the result and `with` names the opponent.
- `rhythm` `{ song, bpm, beats | sec, lanes 1..3, lines, label, names, act, crew, pass, onBeat }`. Starts the song and lasts as long as `lines`.

## Tables
- `blackjack` `{ stake = 10000, target = 82400, hands, scripted = true, count, heat, tips, dealer, table, events: [{ at, run(g, T) }], onHand(g, T, net), onHeat(g, T) }` → `{ cash, hands, heat }`.
- `craps` `{ stake, target, rolls, scripted = true, table, onRoll(g, S, n) }` → `{ winnings }`.
