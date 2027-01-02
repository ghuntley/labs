# The Matrix · feel review

**Feeling:** You are inside the film, and as you start to believe, the rules of the world bend around you.

Priorities: strikes and counters that answer at once, attacks you can read, bullet time that feels earned, and a story that never strands the player. Numbers live in `games/the-matrix/combat/tuning.js` (`TUNE`, with switches in `TUNE.on` and live access through `g.combat.tune`), `core/tuning.js` (`T`) and each act's `tuning.js`. Paths are relative to `games/the-matrix/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 130 ms jump buffer, one queued strike kept for 260 ms, 160 ms for semi-automatic fire. Counters count 120 ms early and 90 ms late. The player's hurtbox is 0.26 m against 0.42 m for foes, pickups reach 2 m, and 450 ms of mercy follows a hit. `combat/player.js`, `combat/melee.js`, `combat/guns.js` |
| Movement | Present. 110 ms to full speed, 80 ms to stop, 1.8× on reversal. Jumps are built from height and time to apex with a short hop, faster fall and a little hang. Vaults, mantles, slides, wall runs, gap-aware leaps and flight chain into each other. `combat/player.js`, `combat/body.js` |
| Response | Present. Light strikes land in 100 ms. Fixed 60 Hz step, shaped sticks, newest key wins, a governor that trades resolution for steady frames. Squash and stretch is left out because it fights the realistic bodies. `app/main.js` `advance`, `app/input.js` `shape`, `gfx/index.js` |
| Impact | Present. Hit stop from 45 ms on a jab to 150 ms on a kill, trauma shake, knockback, wall slams, launchers, ragdolls, surface-specific impacts and decals, fracture, and slow motion on the last blow and on perfect dodges. `combat/melee.js`, `fx/` |
| Animation | Present. 455 clips with inertialized blends, foot locking and IK, look-at, per-character idles, fidgets, listening nods, lip sync from the recorded voices, simulated coats and hair. `anim/`, `cast/cloth.js` |
| Camera | Present. Frame-rate-safe follow that pulls back for crowds, frames the duel, widens with speed, swings clear of walls and refits for upright screens. Brief cinematic angles on finishers can be turned off. `combat/camera.js`, `core/camera.js` |
| Sound | Present. A cue per verb with variants and pitch variation, rising pitch through a combo, footsteps per surface, reverb per room, layered music that follows intensity, ducking under dialogue, a heartbeat at low health, vibration. `audio/index.js`, `combat/sim.js`, `app/input.js` `rumble` |
| Fair fights | Present. 550–800 ms wind-ups, attack tokens, a delayed first attack and a first shot that misses, 600 ms grace for off-screen attackers, aim assist and magnetism. Below hard difficulty damage eases under 25% health, no single blow kills from above 30%, and each retry softens the fight by 8% up to 24%. Sixteen archetypes, including Agents who dodge bullets until worn down. `combat/ai.js`, `combat/sim.js` |
| Teaching | Present. The dojo teaches one verb per lesson before mixing them. Telegraphs and prompts carry labels for their first few appearances, hints name the bound control, and a hint returns after 45 s stuck or three failures. `acts/training/dojo.js`, `combat/cues.js`, `core/game.js` |
| Mastery | Present. Deterministic simulation, a checkpoint at every scene, one press to retry, perfect parries, dodges and prompts, grades from C to S against a measured par, optional challenges in the dojo ladder, and a named cause for every failure. `core/progress.js`, `combat/ladder.js`, `app/main.js` `finish` |
| Reward | Present. Rolling score, combo counter, focus earned by risk, abilities that grow from civilian to the One, optional discoveries, the shared Free Mind surge, upgrades between survival waves. `app/hud.js`, `core/arena.js`, `combat/survival.js` |
| Interface | Present. One press to continue, lagging health bars, edge-pinned markers, all text docked at the screen edges, skippable cutscenes, auto-pause, progress saved at every scene, recent dialogue in the pause menu. `app/hud.js`, `core/layout.js`, `app/main.js` |
| Everyone can play | Present. Remapping, toggle holds, hold to attack, holding instead of mashing, three difficulties, adjustable aim assist, game speed down to 50%, sliders to zero for shake, flash, motion and depth of field with reduced-motion defaults, subtitles with size control, sound captions, interface scale, shapes beside colours on telegraphs, and a skip for any scene. `app/main.js` `buildOptions`, `core/captions.js` |
| Making it good | Present. Timing edges tested, frame rates compared, every chapter finished by an autopilot with the recorded voice lengths, balance measured with simulated novice, average, expert and touch players. `tests/the-matrix/combat/timing.test.mjs`, `combat/balance.mjs`, `tests/the-matrix/release.test.mjs` |

## Try by hand

- Fight the dojo lessons (`?ch=dojo&beat=3`). `defend.counterWindowMs` and `ai.windupLightSec` set how forgiving counters are; `melee.bufferMs` and `melee.cancelAfterSec` set how fast strikes chain.
- Play the lobby (`?ch=lobby&beat=1`). `gun.foeDmgMul` and `firefight.gapMul` set the pressure; `focus.drainPerSec` sets how long bullet time lasts.
- Dodge on the rooftop (`?ch=bullet-time&beat=1`). `qteWindowSec` in `core/tuning.js` widens timed prompts everywhere.
- If hits feel soft, raise `feel.stopHeavyMs` or `feel.shakeHeavy`.
