# Six O'Clock Menace: feel notes

The feeling: loose, cheeky momentum through a real-feeling town, where one more trick is always tempting.

| Area | Status |
| --- | --- |
| Forgiveness | Present. 120 ms coyote time, 140 ms jump buffer, 220 ms trick buffer, 350 ms manual buffer, flips shortened to fit the air left, ledge pop, generous rail snap, spin assist, magnetised pickups, mercy after bails. `skater.js` |
| Movement | Present. Ollie derived from height and apex time, variable height, heavier fall, carried speed, Fizz burst, distinct grass and sand, moves that chain through a combo grace window. `skater.js`, `tuning.js` |
| Response | Present. Ollie and push act on the press; 120 Hz fixed step; newest key wins; shaped stick; refusal sound; dynamic resolution. `input.js`, `main.js` `govern` |
| Impact | Present. Trauma shake, short hit stop on crashes and smashes, slow motion on big launches, sparks, dust, debris, skid marks. `view.js` `handle`, `gfx/fx.js` |
| Animation | Present. IK-driven body with lean, landing spring, push cycle, wobble, breathing; pedestrians look at you. `gfx/skaterView.js`, `gfx/personView.js` |
| Camera | Present. Frame-rate-safe follow, look-ahead, holds height through hops, wider lens with speed, wall avoidance. `camera.js` |
| Sound | Present. A cue per verb, variants and pitch jitter, rising pickup notes, panned horns and sirens, ducking, chase music. `cues.js`, `audio.js` |
| Fair fights | Present. 600 ms lunge wind-up with flash, floor mark and shout; one attacker at a time; first lunge misses; softer last sliver of health; each retry eases goals and pursuit. `heat.js`, `game.js` |
| Teaching | Present. The first story teaches one verb at a time on a cleared street; prompts match the device; hints return after 40 s. `missions.js`, `hud.js` |
| Mastery | Present. Deterministic controller, instant retry, mid-story checkpoints, named gaps, stated failure causes. `game.js` |
| Reward | Present. Variety multiplier, rolling counters, tapes, photo ops, decks with perks, unlocks. `game.js`, `hud.js` |
| Interface | Present. Lagging health bar, off-screen objective marker, GPS minimap, skippable scenes, auto-pause. `hud.js`, `main.js` |
| Everyone can play | Present. Remapping, toggle boost, auto-push, balance assist, relaxed mode, game speed, HUD size, captions, sliders to zero for shake, flash and motion, shapes on map blips. `main.js` `openSettings` |

Skipped: dead-zone camera and quick stops, which fight rolling momentum.

## Try by hand

- Carve down King St. Change `turnRateHigh` or `grip` if steering feels heavy or twitchy.
- Ollie onto a rail. `grindSnapM` sets how forgiving the catch is.
- Chain flips into a manual. `comboGraceSec` is the window between tricks.
- Get chased. `lungeWindupSec`, `bustSec` and `copCarSpeed` set the pressure.
- Set shake, flashes and motion to zero and ride the same line.
