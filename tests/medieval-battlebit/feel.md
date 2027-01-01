# Bannerbreak · feel review

**Feeling:** Wade into a huge, chaotic medieval battle where your own blows land hard and at once, and the walls around you come down.

The five priorities are swings that connect when they look like they should, shots that fly where the crosshair sits, movement that starts and stops cleanly, threats that can be read in a crowd, and a short trip back to the front. Numbers live in `games/medieval-battlebit/core/tuning.js` (`T`), with switches in `F` and per-weapon values in `core/data.js`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 120 ms jump buffer, one queued action for 220 ms (longer mid-swing), cleared on pause and death. Padded melee reach and projectile hit areas, a smaller hurtbox for players, 2.5 s spawn shield. `js/player.js` `onFoot`, `strike`, `clearInput`; `core/sim.js` `stepProjs` |
| Movement | Present. 90 ms to speed, 70 ms to stop, doubled on reversal. Jump from height and apex time with a faster fall, step-up to 0.55 m, mantle to 1.5 m, carried momentum, a shield charge, slower wading. `js/player.js` `physics`, `ledge` |
| Response | Present. Look is applied outside the fixed 60 Hz step; swings start in 50–120 ms; refused actions say why. Newest key wins, shaped sticks, hold to repeat, local hits online, resolution drops when frames run slow. `js/main.js` `frame`, `adapt`; `js/input.js` |
| Impact | Present. 45–110 ms hit stop on the hands, 90 ms flash, trauma shake and directional kick, knockback, recoil, oversized arrows with trails, debris, scorch marks, bodies thrown by blasts, slow motion at the end. `js/view.js` `handle`, `boom`, `crumble`; `js/gfx/fx.js` |
| Animation | Present. Keyed three-stroke combos, reloads per weapon, weapon sway and spring recoil, lean, breathing, gaits, capes, flags, galloping horses and flapping wings. `js/gfx/hands.js`, `js/gfx/pose.js` |
| Camera | Present. Damped chase cameras that pull in from walls, wider lens at speed, a death camera that turns to the killer. Allies step out of the line of fire. `js/view.js` `updateCamera`; `core/bots.js` `move` |
| Sound | Present. A cue for every verb with varied pitch and samples, rising tones for chained score and multikills, positional warnings, a driving stem that follows the fight, ducking, vibration. `js/cues.js`, `js/audio.js` |
| Fair fights | Present. 0.5 s telegraphed wind-ups with a sound and off-screen arrows, landing rings for artillery, two melee and three ranged attackers at most, a deliberate first miss, a last stand against bot one-shots, lunges, aim assist on touch and pad. `core/bots.js` `tokens`, `botFire`; `core/sim.js` `hurt` |
| Teaching | Partly. Device-aware hints at the moment each verb matters, banners and landmarks to steer by, a field manual. There is no separate tutorial. `js/main.js` `teach`; `js/ui.js` `buildHelp` |
| Mastery | Present. Seeded simulation, 4 s respawn near the front or on a squadmate, the killer and their health named, timed parries, headshots, long shots. `js/main.js` `openDeploy`; `core/sim.js` `spawnPos` |
| Reward | Present. Itemised rolling score, multikill medals, a squad barrage, engines to take, career ranks. `js/hud.js` `points`, `medal`; `core/data.js` `RANKS` |
| Interface | Present. One press to play, lagging health bar, distinct class silhouettes, smoking engines, auto-pause on tab loss. `js/hud.js`; `js/gfx/models.js` |
| Everyone can play | Present. Full remapping, toggle aim and sprint, round and diamond markers, shake, flash and bob down to zero, reduced-motion defaults, captions, interface size, an unranked armour assist. `js/ui.js` `buildSettings` |
| Making it good | Present. Timing rules tested at their edges, frame rates compared, whole battles played by an autopilot, live tuning through `?debug`. `tests/medieval-battlebit/sim.test.mjs` |

Skipped: wall jumps, grid and platform patterns, variable jump height, mercy invincibility after each hit, and hidden rubber banding, which fight a grounded first-person battle.

## Try by hand

- Swing at a foe a few steps away. `lungeRangeM` and `lungeConeDeg` set how far the lunge reaches.
- Parry a wind-up. Widen `parryMs` or lengthen `botWindupS` if it is too strict.
- If fights feel unfair, lower `botVsHumanMul` or `botRangedTokens`, or raise `botSpreadDeg`.
- If battles drag, change `tickets` or `bleedPerPointPerS`.
- Set shake, flashes and head bob to zero and play the same fight.
- Check latency and safe areas on a real phone separately from emulation.
