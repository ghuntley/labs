# Combat

Player controller, martial arts, gunplay, bullet time, enemy AI and the gameplay camera.
Everything the placeholder accepted still works. All tuning lives in `tuning.js` (`g.combat.tune`).

## Quick start

```js
g.hero('neo:coat', 'start', { kit: 'hero', weapon: 'dual_smg' });
await g.fight({
  text: 'Clear the lobby', music: 'lobby',
  allies: [{ type: 'ally_gunner', actor: 'trinity' }],
  waves: [
    { foes: [{ type: 'guard', at: ['g1', 'g2', 'g3'], n: 3 }] },
    { text: 'Soldiers incoming', foes: [{ type: 'soldier', at: ['s1', 's2'], n: 6 }], maxAlive: 4, stagger: 0.4 },
  ],
});
```

## Controls

| Action | Key | Pad | Use |
| --- | --- | --- | --- |
| attack | LMB / J | X, RT armed | Light strike, or fire. Strike as Smith leaps at you to meet him in mid-air |
| heavy | K / MMB | RB | Heavy strike. After 0–4 lights it picks a different ender (launcher, sweep, spin, flurry). A cold heavy is weaker and slower; each light before it adds weight. Pull away from the target to throw. Near an armed foe it disarms |
| counter | F / L | LB | Tap on a telegraph to counter (late = perfect parry). Hold to block |
| aim | RMB | LT | Aim down sights. Unarmed: hold to block |
| dodge | C / H | B | Dodge. Late = perfect dodge and slow motion. With a gun while firing: dive. Against incoming fire (hero kit): bullet-time evasion |
| special | R | D-pad up | Finisher, signature move, disarm or throw. The One: stop bullets, enter an Agent, repel |
| focus | Q | RT | Toggle bullet time |
| interact | E | Y | Pick up a weapon; otherwise disarm, throw, or take cover while armed |
| jump | Space | A | Jump, vault, mantle. Sprint-jump or jump at a gap to leap. Jump again in the air to fly (the One) |
| crouch | Z | D-pad left | Take or leave cover; otherwise crouch, or slide while sprinting |
| sprint | Shift | L3 | Sprint. On a pad one click lasts until the stick is released |
| reload / swap / lock | X / G or Tab / T | D-down / D-right / R3 | Reload, cycle weapons and fists, lock on |

On a gamepad RT fires while armed and D-pad up then toggles bullet time unless a finisher is offered.
Sprint and jump alongside a wall to wall-run. In flight: move, Space up, C down, Shift boost.

### Touch
`touch.js` fits every verb into the shell's eight buttons (`hud.touch`). Values are in `TUNE.touch`.

| Verb | On touch |
| --- | --- |
| Strike, fire | Hold Hit or Fire. Fire finds the nearest visible target. With assists off an Aim button toggles aiming |
| Counter, block | Tap or hold Parry |
| Heavy, throw, disarm | Heavy. Pull away for a throw. With a gun in hand Heavy also counters, disarms and finishes |
| Dodge, dive, cover | Dodge. A dive works for a second after firing. Dodge toward cover, or in place beside it, to take it; again to leave |
| Pick up, swap | Swap |
| Sprint, slide | Hold the stick at full tilt. Dodge onward at a sprint to slide |
| Lock on | Tap an opponent; tap again to let go. Duels lock on by themselves |
| Escape a grab | Hold Hit |

The layout holds still during a fight. A `g.ui.prompt` on another action takes the last slot for the rest of the fight. Fights that ask for throws or disarms (`goal`, `bot` or `asks`) get a Power button that prefers them, and `headshot` goals aim assisted fire at the head. Hints are reworded to name the buttons shown, and `{sprint}` becomes the stick. The camera turns toward opponents left out of view. Outside fights an armed, threatened or flying hero gets buttons through `g.ui.touch` unless a script set its own.

### Cover
In a fight, an armed hero (or anyone facing gunfire) can take cover behind nearby geometry.
- Waist-high cover: fire or aim to rise over it. Tall cover is taken at an open corner: fire or aim to lean out. Pillars work too.
- Move sideways to shuffle, pull away to leave, jump to vault. Slides, rolls and dives that end against cover settle in.
- Touch: dodge toward cover, or dodge in place beside it.
- Ducked, rounds from the far side are stopped and build a little focus. Leaning out, foes hit less often, spread is tighter and reloads are faster. Regeneration starts sooner. Foes flank a hero who stays put for long.

State is `actor.f.shelter`; `hud.cover` is `{low, peek, flanked}` or null. `spec.cover: false` disables it, `true` allows it unarmed. Collider tag `nocover` excludes a surface.

## `g.hero(cast, at, o)` extras
`weapons: [ids]` extra inventory, `floor` (0..1 hp floor), `style` (`neo|trinity|morpheus|agent|one`),
`leapMode: 'always' | false`, `fly: true` start airborne, `flyCeil`, `noFallKill`,
`perks: {melee, gun, reload, focus, leech}` multipliers (reload below 1 is faster; leech is the fraction of hp restored per kill).
`actor.invulnerable = true` on the player blocks damage, hit reactions and grabs.
Calling `g.abilities()` again keeps health and ammunition.

## `g.fight(spec)` → `'done'`

| Field | Meaning |
| --- | --- |
| `kit, add, remove, weapon, ammo, hp` | As in `g.hero`. Without melee or guns the kit becomes `awakened` (`keepKit: true` prevents that) |
| `weapons, infiniteAmmo, scarce` | Extra guns. By default an empty last gun is resupplied after 2.5 s; `scarce` makes ammo finite |
| `text, music` | Objective and music. A `g.hint` given within a second before the fight stays on screen until it expires or the fight ends |
| `foes` or `waves` | See below |
| `allies` | Foe-shaped defs, default type `ally`. Allies soften targets and leave the kill (`alliesKill: true` lifts that) |
| `until(g, enc)`, `survive` | End conditions. With either, clearing foes does not end the fight |
| `goal` | `{counter: 3, heavy: 2}` ends when the player has done these. Keys: `light heavy hits kill counter parry block dodge perfectDodge throw disarm finisher guardBreak breakFree focus dive nearMiss headshot special stopped absorb bulletTime wallKick pickup cover sheltered clash` |
| `bot` | Hint for the autopilot when using `until`: a goal key, a list, or `'flee'` |
| `asks` | Optional goal keys, such as a bonus. Their prompts persist and touch offers them directly |
| `noFail, failText, onDown` | Player at 0 hp emits `kill` and stays down until `g.combat.revive`. `onDown(g, enc, src, o)`; `onFail(g, enc, src, text)` runs just before a normal failure |
| `keep` | Leave surviving foes in the world afterwards |
| `update(g, enc, dt)` | Per-step hook |
| `duel, lock` | Force one-on-one or crowd rules; `lock:false` disables auto lock-on |
| `ring` | Duels drift back to open floor on their own. `false` disables; `{at, r}` or `[x0, z0, x1, z1]` pins the area |
| `cover, ragdoll` | `false` disables player cover or death physics |
| `nonlethal` | Knockouts instead of deaths, no blood. Default on for `sparring` and `master` |
| `checkpoint: true` | Dying in wave 2+ restarts that wave in place |
| `waveDelay, healOnWave` | Seconds between waves; fraction of hp restored |
| `pickups` | `[{weapon, at, ammo, auto}]` |
| `playerFloor, regen, damageTaken, foeHp, focus, focusDrain` | Balance knobs |
| `meleeTokens, rangedTokens` | Simultaneous attackers |
| `drops, barks, hints, cues, cam, cineCam, bulletTime, autoStop` | Set `false` to switch off |
| `disarmEquip` | Equip disarmed guns immediately |
| `fallKills: false`, `catchKills` | Falling is harmless; being caught by a chaser is fatal |
| `external, pvp` | Multiplayer, see below |

Resolves `'done'`. `enc.end(value)` ends early.

**Wave**: `{foes | foes(g, enc), text, start(g, enc), update(g, enc, dt), end(g, enc), until, goal, survive, bot, asks, delay, stagger, maxAlive, kit, weapon, heal, clear}`.
`clear: true` removes leftovers when a scripted wave ends.

**enc**: `{spec, wave, t, waveT, list, waves, counts, taken, dealt, best, alive(), spawn(def), end(v)}`.

### Foe
`{type, cast, at, n, id, actor, weapon, hp, floor, boss, name, team}` plus:

- `dmg, dmgMul, acc, speed, guard, armor` (0..1), `gunTaken`, `meleeTaken` (multipliers on damage received), `range: [min, max]`, `gap`, `windupMul`, `block`, `moves`, `heavies`, `heavyChance`
- `passive`, `hold` (stay put), `turret` (works in `mode:'fixed'`), `delay`, `after` (spawn late), `wait`, `aggressive` (ignores tokens), `target`
- `style: 'gun'|'melee'` for Agents, `bulletDodge`, `stamina`, `noFinish`, `nonlethal`, `drop` (weapon id or false), `prop`, `stance`, `enter: 'morph'|'code'`
- `phases: [0.6, 0.3] | [{at, name, clip, weapon, dur, start(g, actor, enc)}] | false`, `onPhase(g, actor, n)`, `onKill(g, actor, enc)`
- `yield: true` with `floor`: reaching the floor counts as defeated. Without any `until` this happens anyway after 6 s
- `absorb: true|false`, `absorbAt` for the One's dive
- `ragdoll: true|false`. Violent kills use physics for anonymous foes; foes with `id`, `actor`, `boss` or `deathClip` keep authored falls unless `ragdoll: true`. Animating or moving the body ends it
- chaser: `keepAway`, `relentless`, `catchKills`, `shoot:false`, `leap:false`, `leash`
- civilian: `calm`, `cower`, `fleeTo`, `vanish`
- ally: `mortal`, `canKill`. `bark: false | group`

Live switches on `actor.f`: `passive`, `inv` (seconds), `t` (seconds to next attack), `state`, `def`, `noDodge`, `forceTarget`.

### Archetypes
| Type | Asks the player to |
| --- | --- |
| thug, cop_melee | Counter strings, dodge the occasional haymaker or tackle |
| cop, guard | Close in or outshoot weak pistol fire |
| soldier, swat | Flank cover users who suppress and flank back |
| heavy | Break through armour; cannot be launched or disarmed |
| sparring, master | Duel: guard breaks, parries, punishes mashing. Duelists break out of long strings and can be thrown only after a guard break, perfect parry or perfect dodge. Master has 2 phases and grabs |
| agent, agent_boss | Dodge bullets in bursts. Wear them down with sustained fire, shoot point blank, or fight in melee |
| boss_smith | Three phases: composure, contempt, fury. Springs back for a mid-air clash that the player can meet with a strike |
| ally, ally_gunner | Support |
| civilian | Flees or cowers |
| chaser | Pursues across gaps, rubber-banded to stay close. Emits `caught` |

Against an armed hero, gunners open fire sooner, strafe and lead their shots (`TUNE.firefight`), and ordinary foes take reduced gun damage (`TUNE.gun.gruntGunMul`). A capable player deals about 22 damage a second to `boss_smith` in melee.

## Events (`g.on`)
`hit {target, src, dmg, kind, move, head, dir}` · `kill {target, src, kind}` · `wave {index}` · `waveEnd` · `fightEnd {enc}` · `foeSpawn {actor}` · `bullet {b}` · `shot` ·
`telegraph {actor, target, kind:'light'|'heavy'|'grab'|'shot', dur}` · `counter` · `parry` · `block` · `dodge` · `perfectDodge` · `guardBreak` · `launch` · `knockdown` · `wallSlam` · `wallKick` ·
`cover {actor, on, low, why}` · `peek` · `coverHit` · `clash {actor, target, met}` · `escape` · `flank` · `throw` · `disarm` · `finisher` · `special` · `grabbed` · `breakFree` · `phase {actor, phase, name}` · `floor {target}` · `yield` · `bulletDodge` · `worn` · `evade` ·
`focus {on}` · `bulletTime {phase}` · `nearMiss` · `dive` · `reload` · `pickup` · `arm` · `lock` · `revive` · `caught` · `panic` · `fled` ·
`callout {text, kind}` · `combo` · `comboEnd` · `checkpointRetry` · `refused` · `stopBullets` · `bulletStopped` · `bulletsDropped` · `absorb {phase}` · `jump` · `leap` · `land` · `vault` · `slide` · `wallrun` · `takeoff` · `propHit` · `explode` · `bark`.

## `g.combat`
- `spawnFoe(def, i)`, `dismiss(actor)`, `enemies`, `nearest(a)`, `enc`, `fighters`
- `damage(t, n, src, o)`, `kill(t, src)`, `heal(n, who?)`, `revive(a, frac=1)`, `stun(a, sec)`
- `arm`, `give(a, weapon, ammo, {equip})`, `addPickup(weapon, at, {ammo, auto})`
- `command(foe, move, target)` forces an enemy attack; `perform(hero, move, target)` plays a hero move
- `lockOn(t)`, `setFocus(bool)`, `focus`, `slow(scale, realSec)`, `explode(at, {radius, dmg})`, `say(barkId, actor)`
- `kitHud = true` shows the HUD outside fights. `leaps = [[x,y,z],…]` sets leap targets

### Bullets and set pieces
`fireBullet(from, to, {speed, hostile, life, dmg, harmless, frozen, collide})`. Harmless unless `dmg` is given.

`await g.combat.bulletTime({actor, from, count, dur, clip, qte, label, scale, a0, a1, radius, height, fov, keepCamera, holdPose, result})`
`qte` may be `false` or a `g.qte` options object. `result:true` returns the QTE grade.

`g.combat.stopBullets({actor, range, dist})` freezes rounds in flight; `dropBullets()` lets them fall.
`await g.combat.absorb(target)` plays the dive into an Agent.

## Sets
Collider `tag`: `cover`, `vault`, `climb`, `wallrun`, `novault`, `nowallrun`, `nocover`. Ordinary waist-high geometry is vaultable and used as cover. A strike at a foe just behind such cover vaults over it first.
Anchors named `leap*` attract superhuman leaps. Props with `breakable: true, hp` take damage (solid or not); `explosive: true | {radius, dmg}` blows up.

## HUD
`g.combat.hud` = `{hp, focus, focusing, weapon, ammo, reserve, combo, foes}` plus `label, mag, armed, reloading, aiming, state, slots, guard, locked, cover, target, boss, threats[{actor, kind, p, offscreen, angle}], prompts[{action, label, key, urgent}], touch[actions], callouts, hit, hurt, wave, waves`.

`cues.js` draws the combat layer on a canvas inside `#hud`: shaped telegraphs (amber chevron = counterable, red burst = dodge, violet jaws = grab, crosshair = incoming fire), off-screen arrows, foe and boss bars with guard, reticle, hit markers, damage direction, prompts and callouts. `g.fight({cues: false})` or `TUNE.opts.cues = false` hides it.

Only icons, bars and reticles sit on targets. Every word goes to an edge dock from `core/layout.js`, beside the same icon that marks its target: prompts and status at the bottom, boss state at the top, callouts by the combo counter, spare weapons by the ammunition. Docks avoid the shell's HUD, and lesser words are dropped when space runs out. `createPainter(ctx, env)` draws without a page, for tests.

### Camera
`camera.js` reads `g.aspect`. Below 1.2 it widens and backs off a little, centres the group or the locked pair, lifts fighters above the thumbs and looks along the pair in cinematic inserts (`TUNE.cam.tall*`). Screen shape affects framing only; the rules of a fight do not depend on it. On any screen, a camera left alone with a wall or post crowding it swings to a heading with more room (`TUNE.on.camRoom`).

## Modes
`modes.js` exports `MODES` and `HELP` for the shell. `?ch=ladder` is eight dojo bouts with four fighters, unlocking skills, optional feats and ranks. `?ch=survival` is twenty Construct waves with four loadouts, an upgrade after each wave, rearranging cover and a boss every fifth wave. `?ch=arena` is a hidden test fight. Best results persist in local storage (`the-matrix.combat-v1`).
Before ending, both set `g.vars.result = {won, title, text, stats: [[label, value], …], grade?}`. The ladder keeps `fighter`, `ranks` and `tally` in `g.vars`, so it resumes from a saved beat.

`arena.js` holds the Construct pieces and layouts. `g.addProp(id, {model: 'combat-block', size, data: {piece}})` places one; without `piece` the nearest model is stretched to fit.

## Weapon models
`V.combat.weapon(id)` returns a model with its origin at the grip, +Z along the barrel and +Y up. `userData.muzzle`, `eject` and `gripL` are Object3Ds; `userData.fire()` plays the recoil. `V.combat.muzzle(actor, hand)` gives the world position of a held muzzle. Slides, magazines, pumps and barrels move on their own.
Rebuild `assets/combat/weapons.glb` with `tests/the-matrix/combat/build_weapons.py` and `arena.glb` with `build_arena.py`. `node tests/the-matrix/combat/capture.mjs closeups,closearena --q high` shows them up close.
All weapons share one 2048 px atlas with colour, occlusion, roughness, metalness and normals; the shell halves it on phones. `gunsurf.py` paints edge wear, grime, scratches and smudges into it, along with the seams, grooves, vents and screws each gun lists in `guns_def.py`. Arena pieces use library materials with `wear`, `grime` and `finish` set, and rounded bevel normals so that edge wear finds their edges.

## Multiplayer
`siege.js` is the pure, deterministic helper for co-op Siege. Waves are 0-based. Pass the module as `new SiegeSession(hooks, {help})`.
- `setupSiege(g, {instant, radius})` places cover and a round boundary once and returns `{radius, center, cover, home(i), spawns(wave)}`. `clearSiege(g)` removes it.
- `siegeSpot(g, i, wave)` → `[x, y, z, yaw]`. `siegeHome(g, i)` is a player start.
- `siegeFoe(type, wave, players?)` → `{hp, dmgMul, enter, …}` to spread into a foe def.

Live duels rely on these, which stay stable: events `counter`, `perfectDodge` and `dodge` with `actor`; `f.blocking`, `f.inv`, `f.counterT`, `f.pguard`, `f.pvpCool`; the exports `clearSpot setState play dirTo isGun` (body.js), `impact perfectDodge startMove` (melee.js), `muzzle fireClip` (guns.js). A counter or dodge pressed up to 0.25 s before the rival's swing arrives still counts.

- `spawnFoe({...def, puppet: true})`: valid target, no AI, never moved by combat. `puppetReact: true` lets `kill` play a death clip.
- `damage(t, n, src, {remote: true})` applies exactly `n`. At `hpFloor` a `hit` is still emitted with the nominal `dmg` and `pinned: true`.
- `g.fight({external: true, foes: [], until, noFail: true})`; later `spawnFoe` calls append to `enc.list`. `pvp: true` removes difficulty scaling and hidden assists.
- `revive`, `heal`, `boost = {dmg, taken}`, `focus`, `noSlow`. `boost` and `noSlow` persist across beats.
- `addHero({id, cast, at, kit, weapon, team})` + `heroInput(a, {mx, my, yaw, down, hit})` for locally simulated extra heroes.
- `addRemote(def)`, `pack(a)`, `unpack(a, s)`, `snapshot()`, `applySnapshot(s)` for replicated fighters.
- `remoteDamage(index, n, src)`, `remoteKill(index, src)` by `enc.list` index or id.
- `g.combat.net = e => send(e)` or `record = true` + `drainEvents()` gives `[kind, who, move, target, dx, dy, dz]`; `playAttack(a, e)` replays one.

## For other systems
- anim: combat plays clips with `act.root = false` and moves the body itself. It reads `reach`, `at`, `cancel`, `pose`, `pair`, `dir` and `throws` from `CLIP_META`. Counters, throws, disarms and finishers play the paired `<clip>_v` half on the victim and follow its `path`. Duelists, Agents, bosses and heavies take `pair.stand`, with their usual stun. Every throw is staged in simulation with the authored direction nearest the wanted one (`throw_hip`, `throw_side`, `throw_shoulder`), setting `act.mirror` on both halves for the right and turning out the remainder. `pace.js` caps playback of wide strikes (`PACE`, `TUNE.melee.*ClipSpeed`) and eases recovery while gameplay timing stays put. Airborne strikes add `TUNE.melee.bakedLiftMul` of their lift on top of the baked height. A context-aware animator (`liftComp` in its tuning) chooses variants itself; older ones get `act.mirror` and `act.alt`. The animator may read `f.seq`, `f.state`, `f.stop`, `f.thud`, `f.mv`, `f.pair`, `f.pending.m`, `f.ddir`, `f.diveLanded`, `f.hand`, `f.grabbing` and `f.grabBy`.
- fx: bullets may carry `frozen`, `dropped`, `rest`, `staged`, `trail`, `dir`, `weapon`.
- audio: barks arrive as `line` events with `chapter: 'barks'`.

## Options
`TUNE.opts`: `shakeMul flashMul motionMul aimAssistMul toggleAim toggleSprint holdToCombo cinematic hints cues`. `TUNE.on` switches single feel patterns.

## Tests
`node --test tests/the-matrix/combat/*.test.mjs`. Stills: `node tests/the-matrix/combat/capture.mjs [scene|mode:beat:t1:t2] [--size 390x844] [--touch 1]`; the `frame` scene checks framing and cue placement. Real input through both modes on desktop, phone, tablet, WebKit when installed, and a mocked gamepad: `node tests/the-matrix/combat/browser.mjs [--only desk|touch|tablet|webkit|pad]`.
Balance with simulated players (`novice average cautious aggressive guns melee expert`, and `touch touchNovice touchCover` limited to on-screen buttons): `node tests/the-matrix/combat/balance.mjs [ladder|survival|siege|duels|story[:act]|ch:<id>[:beat]] --who novice,average --diff 1,2 --seeds 6 [--aspect 0.46]`. In story runs the autopilot walks between fights and the simulated player fights without protection. `idle` stands still to show how hard a fight presses.
