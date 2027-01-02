# Hyperion · feel review

**Feeling:** Walk a long, melancholy road toward something terrible, and when the road turns violent, answer at once.

Numbers live in `games/hyperion/js/tuning.js` (`T`), switches in `FEEL`. `tests/hyperion/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 180 ms action buffer, cleared on pause, dialogue and death. Presses during hit stop are kept. Reach padding, 80% hurtboxes in flight, 115% rings, magnetic pickups, 0.8 s mercy, 200 ms rhythm window. `sim.js` `stepFight`, `stepFlight`, `collect` |
| Movement | Present. 90 ms to full speed, 70 ms to stop, doubled turning. Craft ease in and out. Checked at 30, 60 and 144 Hz. `sim.js` `move` |
| Response | Present. Fixed 60 Hz step, 80 ms strike lead, cancels at 60% of a swing, refusal sound, dynamic resolution. `sim.js` `strike`, `main.js` `adapt` |
| Impact | Present. 55–120 ms hit stop, knockback, flinch and flash, sparks, trauma shake, slow motion on the last kill. `sim.js` `land`, `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, cross-fades, strikes retimed to land on the hit frame, head look, hand placement for carried things. `gfx/actors.js` |
| Camera | Present. Damped follow, auto-follow after 1.2 s, collision with walls, wider lens at speed, framed dialogue shots with a clear line of sight. `view.js` `camera`, `talkShot` |
| Sound | Present. A cue per verb with pitch jitter, rising pickup and ring tones, warnings before strikes, weather and engine beds, eight orchestral loops, ducking in performances. `audio.js` |
| Fair fights | Present. 0.6–0.95 s wind-ups with ground telegraphs, two melee and two ranged attackers at most, the first shots miss, no one-hit kills from health, gunners prefer to fire on screen. `sim.js` `stepFoe`, `hurt` |
| Teaching | Present. Device-specific hint at the start of each scene, shorter on repeats, and a nudge after 40 s idle. `hud.js` `hintFor` |
| Mastery | Partly. Perfect dodges, ring streaks, flawless bonus, three difficulties, named cause of death and one-press retry. Failure eases damage by up to 30% and any scene can be skipped. |
| Reward | Present. Rolling score, popups, optional memories, deductions, chapter completion, shared fellowship. `hud.js` |
| Interface | Present. One press to continue, lagging health bar, edge markers, boss bar, auto-pause when hidden. `hud.js` |
| Everyone can play | Present. Shake, flash and camera motion to zero, vibration toggle, rebinding, text size, touch and gamepad, Story difficulty, Space for any rhythm lane. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. |

**Try:** In Cicero's, chain three strikes and roll through a wind-up. If combos drop, raise `bufferMs`; if hits feel light, raise `hitStopMs`. On the flight to the Yggdrasil, `steerAccel` sets how sharply craft answer. In the prelude, `hitWindowS` sets leniency.
