# Time Pilot · feel checks

**Feeling:** one fearless pilot carving loops through a century of dogfights, always moving and always turning into the next fight.

Priorities, in order of how often they happen: steering that answers at once, a cannon that feels good held down, kills that pop, deaths that read as fair, and rescues worth detouring for. Paths are relative to `games/time-pilot/js/`. Every number lives in `tuning.js` or `eras.js`; `F` in `tuning.js` switches individual patterns.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Hurtbox far smaller than the sprite, padded enemy hit areas, buffered fire and roll, rescue magnet, mercy on respawn, roll grace. `game.js` `fly`, `collide`, `safe` |
| Movement | Present. Constant cruise, fast eased turning, barrel roll with carried speed. `game.js` `fly` |
| Response | Present. 120 Hz fixed step with interpolation, first-step response, refusal cue, newest key wins, predicted kills online. `main.js` `tick`, `input.js` `axis`, `mirror.js` `hit` |
| Impact | Present. Hit flash, recoil, trauma shake, blasts, falling wrecks. Hit stop only for heavies, deaths and motherships; slow motion only on a mothership kill. `render.js` `handle`, `main.js` `onEvent` |
| Animation | Present. Banking, roll spin, propellers, rotors, waving parachutists, drifting cloud and birds. `render.js` `craft`, `drawHero`, `drawChute` |
| Camera | Look-ahead and dead zones skipped on purpose: the fixed centre is the identity of the game. Slight pull-back for motherships and edge markers instead. `render.js` `draw`, `drawMarkers` |
| Sound | Present. A cue per verb, pitch variation, rising kill chain and rescue notes, per-era score with intensity layers, silence before the mothership, ducking. `synth.js`, `music.js`, `audio.js` |
| Fair fights | Present. Telegraphs, attack tokens, no fire from off screen or at point blank, most passes slip by instead of ramming, optional aim assist. No hidden adaptive difficulty. `world.js` `gunnery`, `stepEnemies`, `spawnFighter` |
| Teaching | Present. Head-on opening targets, an early parachutist in the flight path, one-time contextual hints. `world.js` `spawnFighter`, `spawnChute`; `main.js` `hints` |
| Mastery | Present. Deterministic handling, instant retry, grazing refunds roll, escalating rescues, cause of death shown, practice from reached eras. `game.js` `graze`, `main.js` `finish` |
| Reward | Present. Rolling score, extra planes, overdrive on rescue, three sizes of celebration. `main.js` `hud`, `onEvent` |
| Interface | Present. One press to fly, roll and overdrive gauges on the plane, trailing mothership health. `render.js` `drawGauge`, `style.css` `#progress-lag` |
| Everyone can play | Present. Remapping, autofire, shake and flash to zero, reduced-motion defaults, captions, shape-coded threats and wingmen, shield and speed assists. `main.js` settings, `index.html` |
| Making it good | Present. Autopilot balance runs, 30/60/144 Hz checks, adaptive quality. `tests/time-pilot/sim.test.mjs`, `bot.js` |

## Try by hand

- Fly a tight circle, then reverse. If the plane feels sluggish raise `turnRateRad`; if aim overshoots raise `turnEaseRad`.
- Hold fire through a formation. `fireIntervalSec` and `shotSpeed` set the weight of the stream.
- Weave through 1940 flak without firing. Lower `pilotHurtRadius` if hits feel cheap; raise `grazeRadius` to reward weaving more.
- Roll just before a missile lands. Tune `rollSec` and `rollCooldownSec`.
- If the sky feels empty or crowded, change `maxActive` and `spawnEvery` per era in `eras.js`, and `tokens` for pressure.
