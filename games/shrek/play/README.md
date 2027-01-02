# play: movement, brawling and shared minigames

## Moving
`g.hero(who, at, { kit, speed, walkOnly, cam, plus, minus })`. Kits are in `KITS` (`engine/vocab.js`); the default is `roam`.
Outside fights the signature action (`roar`: Shrek roars, Donkey brays, Fiona gives a kiai) emits a `roar` event: `g.on('roar', e => …)`.
`g.on('fell', …)` replaces the default failure when the player drops below `killY`.

## Brawling
```js
await g.brawl({
  text: 'Flatten the knights', kit: 'ogre',            // ogre | kungfu | hooves, chosen from the hero by default
  waves: [{ text, foes: [{ type: 'knight', at: ['a', 'b'], n: 4 }], start(g, F) {}, end(g, F) {}, until(g, F) {} }],
  // or foes: [...]
  allies: [{ actor: donkey }],                          // or { who: 'fiona', at }
  max: 6, survive: 30, until(g, F) {}, update(g, F, dt) {},
  music: 'brawl', after: 'triumph', keep: false, clear: false, noFail: false, failText: '…',
});
```
Foe: `{ type, who, at, n, id, actor, hp, floor (0..1), boss, name, held, stats: { mps, dmg, … }, dmgMul }`. Types are `FOES`.
Nobody dies: beaten foes are knocked out and stay on the ground unless `clear`. On normal and tough, foes are sturdier than their listed `hp`, carry committed blows through light hits and hit back after several in a row. Allow about 2.5 s per ordinary foe.
Combos rotate through several strings of moves, an attack from a run opens with a charge, and the blow after a perfect dodge lands harder. The ogre lifts and hurls; the kung-fu style throws from the hip. The camera frames the pair trading blows from the side and waiting foes circle into view; `cam: { dist, fov, fixedYaw, autoTurn: false }` on `g.hero` overrides it.
Breakable props (`breakable: true`) smash when hit. Props with `wield: 'chair'` can be grabbed and swung (`uses`).
Fighters trade short voiced shouts between story lines; `barks: false` turns them off. `g.bark(actor, 'shrek_win')` plays one group from `play/lines/barks.js`.
Events: `hurt {target, src, dmg, dir, heavy}`, `ko {target, src}`, `windup {actor, dur}`, `wave`, `foe`, `roar`.
`g.sys.spawn(def)`, `hurt`, `stun`, `knockOut`, `heal`, `revive`, `foes()`.

## Minigames: `await g.games.<name>(spec)`
Most resolve to `{ q }` with q in 0..1. All work with keyboard, gamepad and touch and have an autopilot.
`onUpdate(s, g, dt)` lets you animate the world from the minigame state.

| name | what the player does | main options |
| --- | --- | --- |
| collect | gather items | `items: [at or {at, model, label}]`, `model`, `need`, `use` (label; otherwise walk over), `label`, `time`, `onGet(g, i, n)` |
| carry | pick up and deliver | `from, to, prop or model, hold, pose, label, dropLabel, text, toText, speed` |
| search | inspect spots for the right one | `spots: { key: { at, label, right, do } }`, `text` |
| stroll | walk and talk | `path, with: [actors], lines, lead, each(g, i), text` |
| balance | counter a drifting needle | `dur, drift, label, onSlip, strict`; state `s.x` -1..1, `s.p` |
| charge | hold and release in the zone | `rounds, zone, rate, button, onRound(g, i, q), onMiss`; state `s.v` |
| steady | keep a value in a moving band | `dur, width, wander, center(t), button`; state `s.v, s.inside, s.p` |
| tug | mash against resistance | `pull, start, button`; state `s.p` |
| rhythm | press on the beat | `bpm, beats, actions, labels, onBeat(g, i, hit), need`, `music` (a cue to start in time; take `bpm` from `TEMPO` in `audio/cues.js`) |
| sequence | chain of timed prompts | `[{ ...prompt, before, then(g, result) }]` |
| aim | aim and throw at targets | `targets: [at or {at, model, move(t, base, i)}], cam: {from, at, fov}, need, model, projectile, onHit, onShot, time` |
| course | steer along a path on foot, sliding or flying | `path, mode: 'run'/'slide'/'fly', speed, width, height, every, lows, obstacles, pickups, obstacle, low, pickup, actor, pose, chaser, gap, events: [{at, do}], lives, cam: {back, up, side}, rail` (follow the path's height). A mounted hero steers the mount; sizes scale to it |
| flee | outrun pursuers | `to, via, chasers: [actor or who], from, speed, time, gentle, music` |
| sneak | slip past watchers, whose sight shows on the ground | `to, via, watchers: [{actor or who, path or at, sweep}], range, cone, onSeen` |
| hazard | dodge marked blasts (not awaited; returns stop) | `every, radius, warn, lives, fx, sound, from, pick(g), onWarn, onHit` |

For anything else write `g.minigame({...})`.

## Camera and staging help from the engine
- **Walking and talking.** Outdoors, while the hero is limited to walking (`walkOnly`) toward a `reach` or `use` goal and talks with someone nearby, the camera moves in front of the pair and forward follows the path. Companions walk abreast meanwhile; a walk to a point more than 7 m away releases them. `g.cam.follow({ stroll: false })` (or `cam: { stroll: false }` on `g.hero`) turns it off. Long legs between waypoints work best.
- The same camera works in halls at least 30 m across; `stroll: true` allows it anywhere.
- When talk plays on while the hero has nothing to do, or follows the speaker (a `reach`, `use` or `pursue` job whose mark is that actor), the camera covers the pair and steering stays relative to the view. Wandering off or looking around ends it. `stroll: false` turns this off too.
- That coverage alternates between the group and closer shots of the speaker, closer still on tender or fierce lines. It also covers a hero talking alone, and cuts away briefly to someone speaking from afar.
- `g.cam.watch(actor, { side, dist })` keeps a pursuer or a looming giant in view behind the hero during play; `g.cam.watch(null)` ends it. Steering stays relative to the view, so fleeing means pulling back.
- `g.cam.frame` handles Dragon: singles fill the frame with her head, `frame(dragon, 'two', { with })` shows both in profile and `frame(small, 'two', { with: dragon })` looks over the small one's shoulder.
- Talk over play makes speaker and listener glance at each other. `actor.look()` overrides it.
- `g.cam.cover([actors or points], { yaw, fov, zoom, lift, body, blend })` finds a clear angle that fits them all, widening the lens in tight rooms. `g.cam.fit(...)` returns `{ pos, look, fov, cost }` without cutting.
- Shots with `on: actor | [actors]` pan after subjects who wander and open up when they don't fit. `hold: false` pins the shot.
- Framed shots look round `nocam` furniture, trunks and boulders. Mark see-through colliders such as cages with `see: true`. A chosen `angle` also gives way when blocked; `fixed: true` insists on it. Pairs sitting side by side are filmed from the front.
- `actor.turn()` works on an idle hero too, until the player steers.
- Walkers step round bystanders and stop beside an occupied destination. `go(t, { avoid: false })` or `data.ghost = true` opts out.
- `node tests/shrek/tools/playtest.mjs <chapter|realm>` plays like a slow first-timer, with damage on, and reports dead ends, falls and activities that drag.
- `node tests/shrek/tools/staging.mjs <chapter|realm>` reports speakers out of frame, blocked walks, overlapping bodies and overlong activities. `coverage.mjs <chapter|realm> --weak` measures how each line is framed.

## Touching and carrying
`await a.closeIn(b); a.touch('near', b, 'shoulder')` walks up and keeps a hand on someone. `a.clasp(b)` holds hands. `prop.carry(a)` puts a world prop in both hands. `donkey.attach(shrek, { hold: 'under' })` tucks a creature under one arm. Parts and options are in `anim/README.md`.

## Light for a shot
`g.cam.shot`, `frame`, `cover`, `orbit` and `drive` accept `light` and `subject` (an actor or a list). `g.talk(ids, { light })` and `light` on a line do the same for conversation coverage. `g.cam.light(desc, subject)` changes the shot in progress, which suits kit helpers that don't pass options on; `g.cam.light(desc, undefined, true)` sets a default for the rest of the scene. `false` turns shot lighting off. `gfx/README.md` describes what `desc` holds. Without `subject` the engine picks whoever the shot is about.
The renderer receives `shot: { mode, kind, cine, subject, subjects, figure, figures, light, take }` in `R.render`. `mode` is `follow`, `stroll`, `shot`, `drive` or `lens`.

## Speech
Every spoken line carries `line.speech` (the whole track: `segs`, `words`, `beats`, `phrases`) and `line.lips` (this instant: coarticulated weights `w` for fourteen shapes, `jaw`, `loud`, `stress`, `pitch`, `round`, `wide`, `shut`). See `engine/speech.js`. `audio.speech(line)` may supply measured data and `audio.mouth(line)` may set `line.heard` to the playback time.

## Coverage in cutscenes
`g.talk` chooses its own shots (`engine/director.js`): a two-shot to open, then over-the-shoulder, medium and close shots, closer on intimate or forceful lines and looser on broad ones. Consecutive calls in one scene carry on the same coverage. Long lines get a second shot, sometimes of the listener. `shots` on the call or `shot` on a line overrides this. Eye heights for each pose are measured from the built characters by `node tests/shrek/anim/eyes.mjs`.
