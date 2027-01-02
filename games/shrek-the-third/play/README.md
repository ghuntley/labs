# Gameplay

`sim.js` holds the controller, brawling and foes; `games.js` the shared minigames; `tuning.js` every number; `view.js`, `marks.js`, `course.js` and `draw.js` the presentation; `modes.js` the extra challenges and the glade used by live play.

## Hero
`g.hero(cast, at, { kit, hp, speed, jump, jumps, walkOnly, noJump, noFight, noFall, fallText, base, hud, cam })`.
Without a kit the hero explores (double jump, can smash props). `g.brawl` switches to the character's own fighting kit. `kit: 'fight'` picks it at once. `mode: 'fly'` gives free flight.

## Brawls
```js
await g.brawl({ text, hint, music, kit, hp, keepHp, max,
  foes: [...] | waves: [{ foes, text, title, sub, start(g, enc), update(g, enc, dt), until(g, enc), end(g, enc) }],
  allies: ['donkey', { actor | cast, at }], until(g, enc), survive: sec, update(g, enc, dt),
  noFail, failText, keep, keepFallen, follow: false, coins: false, hearts: false, barks: false });
// -> { won, hurt, time }
```
Foe: `{ type, cast, at (one target or a list), n, id, actor, name, hp, floor (0..1), boss, held, scale, speed, dmgMul, team, passive, keep }`. Omit `at` to spawn around the player. `enc.add(defs)` queues reinforcements and `enc.spawn(def)` adds one now. At most `max` (7) foes fight at once.
Allies given as existing actors follow the player again afterwards. `baby_swarm` foes vanish in a harmless puff.
Events: `swing hit blocked ko dodge perfectDodge special grab telegraph foeSpawn bossPhase wave brawlWon combo`.
Direct calls: `g.play.spawnFoe(def)`, `damage`, `ko`, `stun(f, sec)`, `heal`, `revive`, `shoot(from, to, { kind, speed, arc, onHit })`. Projectile kinds: arrow magic fire rock tomato pie apple slipper.
Props with `breakable` break when struck (`hp` = hits needed); small ones or `throwable: true` can be picked up and thrown.

## Minigames
Options are listed above each entry in `games.js`. Results are `{ won, score, ... }`. Pass `fail: 'reason'` to make losing restart the scene; otherwise play continues. `onStep(g, i, ok)` and `onTick(g, s, dt)` let scenes animate along. Useful state: balance `s.v s.c s.ok`, tug and mash `s.v`, courses `s.u s.x s.v s.d`, rhythm `s.streak`, defend `s.hp`.
For `steer`, `ride` and `fly` with a vehicle, attach the hero first: `hero.attach(horse, [0, 1, 0], { base: 'ride', socket: 'seat' })`.
Course furniture follows `theme`: `lists` (painted posts, pennants and a jousting ring), `wild` (lantern staffs and a wreath), `bare` (a ring alone, used on narrow courses) or `sky`. Without it the theme is guessed from the course and its obstacles. `lowObstacle: 'hurdle'` gives a painted jump. The models are built by `tests/shrek-the-third/play/course.py`; `tests/shrek-the-third/play/show.mjs` captures fixed views of warnings and courses.
