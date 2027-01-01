# Leapfrog Rally · hand checks

**Feeling:** a springy, cheeky daredevil threading traffic one hop ahead of disaster, laughing either way.

Priorities, in order: hops that answer on the press, landings that forgive, a leap you can read before you commit, near misses that feel earned, and getting straight back in after a splat. Paths are under `games/frog-crossing/src/`; every number is in `tuning.js`, with on/off switches in `T.feel`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms input buffer cleared on death and pause, 140 ms coyote time off sinking pads, hurtbox about two thirds of the body, landing assist onto logs, corner slip, 0.7 s tongue rescue from water, no forced leapfrog into danger. `sim.js` `command`, `assist`, `fall`, `hop` |
| Movement | Present. Fixed 130 ms hop with a quicker fall, three charge tiers, one mid-air correction, tongue zip as the burst move. `sim.js` `arc`, `launchLeap`, `steer`, `startGrab` |
| Response | Present. Moves begin inside the input event; 120 Hz fixed step; refusal sound and nudge; newest direction wins. `input.js`, `main.js` `frame` |
| Impact | Present. Trauma shake, layered bursts, hit-stop and final-death slow motion when racing alone (shared traffic never freezes). `view.js` `onEvent`, `onDie`; `main.js` `hitStop` |
| Animation | Present. Spring squash and stretch, trailing legs, flips, twin scarf tails, eye tracking, blinking, idle antics, swaying trees. `frog.js`, `view.js` `poseFrog` |
| Camera | Present. Frame-rate-safe follow with look-ahead; eases back as the heron closes. `view.js` `updateCamera` |
| Sound | Present. A voice per verb, pitch variation, rising pentatonic gulps in the song's key, layered music per biome, ducking, bells and horns before trains. `synth.js`, `music.js`, `sound.js` |
| Fair play | Present. 1.7 s train warnings, shivering turtles, edge warnings for fast traffic, bounded rubber-banding for computer rivals only. `course.js`, `overlay.js`, `rally.js` |
| Teaching | Present. Flies on the start line, a quiet road, a one-lane leap lesson, a calm river with a grab ring, then the first railway. Hints retire once learned. `course.js` `buildStage`, `main.js` `coach` |
| Mastery | Present. Deterministic moves, respawn under a second, instant retry, cause of death shown, best-distance flag. `sim.js` `respawn`, `quips.js` |
| Reward | Present. Stunt chains to ×5, leap pips refunded by daring, Frenzy, three rolling missions, ten frogs. `sim.js` `award`, `meta.js` |
| Interface | Present. One press to play, landing marker with ✕ for danger, pips beside the frog, rolling score over an exact total. `view.js` `drawHelpers`, `ui.js` |
| Everyone can play | Present. Rebinding, tap-to-toggle charge, shake and flash to zero, reduced motion, captions, practice speed and relaxed heron, shapes backing every colour cue. `main.js` `apply` |

## Try by hand
- Tap forward in rhythm, then mash. Extra presses should queue once, never pile up (`bufferSec`, `repeatDelaySec`).
- Hold Space at a river. The marker should turn from ✕ to ● as a log arrives. Compare `leapCharge1Sec`, `leapCharge2Sec` and `leapAssistTiles`.
- Step out of a lane just before a bumper. If near misses feel cheap or stingy, change `nearMissSec`.
- Hop into open water and hit Tongue (`flailSec`). Stand on a brown pad until it sinks and hop late (`coyoteSec`).
- Dawdle until Gertrude appears, then sprint away (`heronBaseSpeed`, `heronMaxGapTiles`).
- On a phone, hold Leap with one thumb and aim with the other.
