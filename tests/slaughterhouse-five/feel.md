# Slaughterhouse-Five · feel review

**Feeling:** Drift gently through a life out of order, listening closely, with small things to do that answer at once and never punish.

Numbers live in `games/slaughterhouse-five/core/tuning.js` (`T`), switches in `FEEL`. `tests/slaughterhouse-five/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms action buffer, cleared on pause and choices. 0.5 m of grace once in reach, 200 ms rhythm window, 85% hazard radius, 250 ms grace when seen sneaking, generous pickups. `core/game.js` `buffered`, `pick`; `core/acts.js` |
| Movement | Present. 100 ms to full speed, 70 ms to stop, doubled on reversal. Ice and vehicles ease on purpose; mud slows. Checked at 30, 60 and 144 Hz. `core/game.js` `movePlayer` |
| Response | Present. Fixed 60 Hz step, presses on the canvas land on pointer down in activities, newest direction wins, shaped stick, refusal sound, dynamic resolution. `js/input.js`, `core/quality.js` `Governor` |
| Impact | Partly. 60 ms hit stop and stagger when struck, trauma shake, dust and snow, layered sound. Kept light because violence is not the point. `js/view.js` `handle` |
| Animation | Present. Motion capture blended by speed, gestures chosen by the line's emotion, heads turn to the speaker, mouths follow the voice, idle variety, vehicles lean. `js/view.js` `updateActors`, `js/gfx/actors.js` |
| Camera | Present. Damped follow, look ahead, auto-follow on touch and gamepad, wall collision, wider lens at speed, framed two-shots in conversation, and cuts through a clear pane when the speaker stands outside the dome. Indoors the near wall is cut away so the camera keeps its distance, and the frame leans toward the room and its people. Depth of field holds the speakers sharp; while walking outdoors only the far distance softens slightly, never while looking at something far off, and it follows the motion setting. `js/view.js` `updateCamera`, `pickShot`, `throughGlass` |
| Sound | Present. Directed voices for every line, a cue per verb with pitch jitter, rising pentatonic pickups, warnings before strikes, ambience beds, thirteen loops, music ducked under speech. `js/audio.js` |
| Fair fights | Present where it applies. One second of warning with a filling ring and a sound, the first strike lands off centre, being struck only staggers. `core/acts.js` `Dodge` |
| Teaching | Present. A device-specific hint the first time each verb appears, voiced hints for sight and coming unstuck, a nudge after 25 s. `js/main.js` `teach` |
| Mastery | Partly. Perfect beats, restart from the pause menu, a checkpoint at every moment. Nothing can be failed for good: misses creep forward and timing zones grow. |
| Reward | Present. Rolling score, optional details, chapter summaries, the range of moments filling in, the shared window on time. Moments of mourning award nothing. `js/hud.js` |
| Interface | Present. One press to begin, autosave on every line, all text docked at the screen edges (lesser items give way when space runs out), edge markers, auto-pause when hidden, any line, task or moment can be skipped. `js/main.js` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, text size, shake, flash and camera motion to zero, vibration toggle, rebinding, tap instead of hold, gentler timing, audiobook mode. |
| Skipped | Jumping and platforming rules, combat depth, fail states and costly choices: the story is fixed and the tone is elegiac. |

**Try:** In the first moment, type on the beat. If it feels strict, raise `beatGoodMs`. In the Luxembourg woods, follow Weary; `leadMps` and `camAutoPerSec` set the pace and how the camera trails. In the syrup factory, `sneakWarnSec` sets how much warning you get.
