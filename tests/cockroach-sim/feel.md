# Underfoot · feel checks

**Feeling:** a tiny, quick, resourceful creature darting through a vast and beautiful world, snatching food from under the feet of giants.

Priorities by frequency: scurrying that starts and stops at once, pickups that chime, dodges that feel earned, hauling that feels heavy, and blows that read as fair. Paths are relative to `games/cockroach-sim/js/`. Numbers live in `tuning.js`; `F` there switches individual patterns.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Coyote time, leap and dash buffers, hurt radius under the drawn body, wide pickup radius, mercy time, dash grace. `roach.js`, `game.js` `hazards` |
| Movement | Present. Leap from height and time, variable height, faster fall, apex hang, carried speed after a dash, glide, wall climb and mantle, water, sticky and slick ground. `roach.js` |
| Response | Present. 60 Hz fixed step with interpolation, first-step response, newest key wins, shaped stick, refusal cues, predicted pickups online. `input.js`, `main.js` `frame`, `mirror.js` |
| Impact | Present. Hit stop, trauma shake, flash, knockback, dust and shock rings, slow motion on perfect dodges. `actors.js` `event`, `view.js` |
| Animation | Present. Planted tripod gait with IK, spring antennae, unfolding wings, squash spring, lean, idle look. `model.js`, `critters.js` |
| Camera | Present. Look-ahead, lazy vertical follow in the air, obstruction avoidance, speed FOV, opening crane, foliage cut-away. `view.js` `updateCamera`, `atmos.js` |
| Sound | Present. A cue per verb, variation, rising pickup chains, adaptive score per habitat, ducking. `synth.js`, `music.js`, `audio.js` |
| Fair fights | Present. Filling telegraphs, one attacker at a time, the first blow misses, last stand, off-screen markers, richer food in risky places. `colony.js` |
| Teaching | Present. A food trail out of the nest, landmarks at each exit, one-time contextual hints, a scent trail home. `layout.js` `finish`, `hud.js` `Hints` |
| Mastery | Present. Deterministic handling, perfect dodges refund stamina, dropped food can be recovered, cause of death with advice, practice from reached habitats. `game.js`, `main.js` |
| Reward | Present. Rolling score, counted-up results, frenzy, golden eggs, eight molts, a growing larder pile. `actors.js`, `tuning.js` `MOLTS` |
| Interface | Present. One press to play, load shown on the roach's back, trailing larder bar, pause on tab loss. `hud.js`, `style.css` |
| Everyone can play | Present. Remapping, toggle sprint, shake and flash to zero, reduced-motion defaults, captions, shape-coded markers, assists. `index.html` |
| Making it good | Present. Autopilot balance runs, step-rate checks, dynamic resolution. `tests/cockroach-sim/sim.test.mjs`, `bot.js` |

## Try by hand

- Weave between crumbs. Tune `accelSec`, `stopSec` and `camYawPerSec`.
- Dash out of a filling ring at the last moment. Tune `slamWarnSec`, `dashGraceSec` and `perfectDodgeSec`.
- Haul a feast alone, then with help. Tune `haulSoloMul` and `haulPairMul`.
- If habitats drag or rush past, change `goalBase` and `activeCrumbs`.
