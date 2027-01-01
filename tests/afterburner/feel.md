# Burn Vector · feel review

**Feeling:** Skim the deck at impossible speed, paint a whole formation with locks and watch it come apart in one salvo.

The five priorities are steering that answers at once, locks that are easy to gather, threats you can read and beat, kills that land hard, and a retry that costs one press. Numbers live in `games/afterburner/js/tuning.js` (`T`), with on/off switches in `F`. Paths below are relative to `games/afterburner/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Roll and missile presses are buffered (220 and 250 ms) and cleared on death. Lock progress survives a 150 ms slip and locks hold for 3 s. Firing with no lock snaps to a target within 20°. The hurtbox is 4 m on a 13 m wingspan; enemy hit areas are generous. 1.2 s mercy after a hit, and one hit can't destroy a jet above 40 armor. `sim.js` `updatePlayer`, `updateWeapons`, `launch`, `hurt` |
| Movement | Present. 140 ms to full strafe, 110 ms to stop, 1.8× on reversal, soft envelope edges. The roll is a burst move with an eased 12 m shift. Jump and slope patterns don't apply. `sim.js` `updatePlayer` |
| Response | Present. Velocity changes on the first step; fixed 120 Hz steps with capped catch-up; newest key wins; shaped stick; a tap of the cannon gives a 250 ms burst. Damage is predicted locally online. Dynamic resolution holds the frame rate. `sim.js`, `input.js` `axis`, `shapeStick`, `main.js` `stepFixed`, `govern` |
| Impact | Present. Trauma shake, 80 ms hit flash, muzzle flash, oversized tracers, layered blasts, burning wrecks and debris. Hit stop and slow motion on heavy kills and perfect dodges in solo; online the shared clock keeps running and only the effects hold. Smoke thins out when the sky is crowded. `view.js` `handle`, `updateCamera`, `gfx/fx.js` `explosion` |
| Animation | Present. Banking and pitch follow velocity, control surfaces deflect, wingtip vapour in hard turns, spray or dust when skimming, idle sway, eased roll. `view.js` `drawHero` |
| Camera | Present. Frame-rate-safe follow, look-ahead, banking into bends, wider lens and pull-back on afterburner, drop-in and climb-out between stages. `view.js` `updateCamera`, `frame` |
| Sound | Present. A cue for every verb, varied pitch and rotating variants, rising lock tones, panned threats, ducking, three music stems switched on the half bar, silence before the fortress, vibration. `cues.js`, `audio.js`, `synth.js` |
| Fair fights | Present. 700 ms telegraph on every attack, 1.3 s flak warning, attack tokens, no fire from off screen, first shots miss, optional aim assist, fewer attackers and more supplies when hurt. Each enemy type asks something different. `sim.js` `enemyAI`, `launchAttack`, `ARMS` |
| Teaching | Present. The first formation is unarmed, then each enemy type arrives alone. Prompts match the device in use and return if missiles go unused. `rules.js` `schedule`, `main.js` `teach` |
| Mastery | Present. Deterministic schedules, one-press retry from the current stage, perfect dodges, the untouched bonus, ranks, harder loops, and the cause of every loss. `main.js` `finish`, `rank` |
| Reward | Present. Chain multiplier, multi-kills, magnetised pickups, rolling score, staggered tally, extra jets, Overdrive, stage unlocks, liveries. `sim.js` `kill`, `updatePickups`, `hud.js` `tally` |
| Interface | Present. One press to fly, lagging armor bar, smoke from a damaged jet, roll cooldown beside the jet, warnings and off-screen markers, auto-pause on tab loss. `hud.js`, `main.js` `bindUi` |
| Everyone can play | Present. Full remapping, toggle boost, invert, mouse steering, automatic cannon and missiles, aim assist, half damage, sliders to zero for shake, flash and motion, reduced-motion defaults, subtitles, shapes as well as colours on markers. `main.js` `buildSettings` |
| Making it good | Present. Timing rules tested at their edges, 60 and 120 Hz compared, full sorties flown by an autopilot, switches in `F`, live tuning through `?debug`. `tests/afterburner/sim.test.mjs` |

Skipped: platforming forgiveness, checkpoints mid-stage and hidden shortcuts, which fight a continuous forward rush.

## Try by hand

- Tap left and right quickly. If the jet feels floaty, lower `accelSec` and `brakeSec`; if the reticle is twitchy, lower `aimGainX`.
- Sweep across a formation. Change `lockConeDeg` or `lockAcquireSec` if locks come too easily or too slowly.
- Roll as a missile closes. `perfectDodgeSec` sets how late a perfect dodge must be, `rollCooldownSec` how often you can roll.
- Hold the afterburner. `fovBoostDeg` and `boostOverspeed` set how fast it looks.
- If later stages feel unfair, raise `attackGapSec` or lower `maxAttackers`.
- Set shake, flashes and motion to zero and fly the same stretch.
- Check latency and safe areas on a real phone separately from emulation.
