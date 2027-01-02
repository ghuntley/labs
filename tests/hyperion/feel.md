# Hyperion · feel review

**Feeling:** Walk a long, melancholy road toward something terrible, and when the road turns violent, answer at once.

Numbers live in `games/hyperion/js/tuning.js` (`T`), switches in `FEEL`. `tests/hyperion/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 180 ms action buffer, cleared on pause, dialogue and death. Presses during hit stop are kept. Reach padding, 80% hurtboxes in flight, 115% rings, magnetic pickups, 0.8 s mercy, 200 ms rhythm window. `sim.js` `stepFight`, `stepFlight`, `collect` |
| Movement | Present. 90 ms to full speed, 70 ms to stop, doubled turning. Craft ease in and out. Checked at 30, 60 and 144 Hz. `sim.js` `move` |
| Response | Present. Fixed 60 Hz step, 80 ms strike lead, cancels at 60% of a swing, refusal sound, dynamic resolution that also trims surface relief and post effects. `sim.js` `strike`, `main.js` `adapt` |
| Impact | Present. 55–120 ms hit stop, knockback, flinch and flash, sparks, trauma shake, slow motion on the last kill. `sim.js` `land`, `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, cross-fades, strikes retimed to land on the hit frame, head and eye look, hand placement for carried things. Speakers and listeners wear the feeling directed for each line and gesture with it; lips take their shape from the recording; hems and capes trail with movement. `gfx/actors.js`, `acting.js` |
| Camera | Present. Damped follow, auto-follow after 1.2 s, collision with walls, wider lens at speed, framed dialogue shots with a clear line of sight, closer on the strongest lines, with the face held above the words. Depth of field is strongest on a speaker; in play only the far distance softens, and never while aiming. `view.js` `camera`, `talkShot` |
| Sound | Present. A cue per verb with pitch jitter, rising pickup and ring tones, warnings before strikes, weather and engine beds, eight orchestral loops, ducking in performances and under speech. Every line is voiced with its own direction; narration is paced to the scene and never cut off. `audio.js`, `voice.js`, `sim.js` `recite` |
| Fair fights | Present. 0.6–0.95 s wind-ups with ground telegraphs, two melee and two ranged attackers at most, the first shots miss, no one-hit kills from health, gunners prefer to fire on screen. Scattered clutter stays low where people walk and never collides. `sim.js` `stepFoe`, `hurt`, `clutter.js` |
| Teaching | Present. Device-specific hint at the start of each scene, shorter on repeats, and a nudge after 40 s idle. `hud.js` `hintFor` |
| Mastery | Partly. Perfect dodges, ring streaks, flawless bonus, three difficulties, named cause of death and one-press retry. Failure eases damage by up to 30% and any scene can be skipped. |
| Reward | Present. Rolling score, popups, optional memories, deductions, chapter completion, shared fellowship. `hud.js` |
| Interface | Present. All words in play sit along the edges of the screen; markers in the world carry none. Autosave inside scenes every 3 s and at each line. One press to continue, lagging health bar, edge markers, boss bar, auto-pause when hidden, automatic dialogue that waits on questions and opened lore. `hud.js`, `voice.js` |
| Everyone can play | Present. Shake, flash, camera motion and depth of field to zero, vibration toggle, rebinding, text size, touch and gamepad, Story difficulty, Space for any rhythm lane, voice volume, subtitles, replayable lines in the journal. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. |

**Try:** In Cicero's, chain three strikes and roll through a wind-up. If combos drop, raise `bufferMs`; if hits feel light, raise `hitStopMs`. On the flight to the Yggdrasil, `steerAccel` sets how sharply craft answer. In the prelude, `hitWindowS` sets leniency. At the table on the Yggdrasil, `voiceGapS` sets the breath between spoken lines.
