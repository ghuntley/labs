# The Martian · feel review

**Feeling:** Solve one impossible problem after another with your own hands, while the whole story is performed around you.

Numbers live in `games/the-martian/core/tuning.js` (`T`), switches in `FEEL`. `tests/the-martian/sim.test.mjs` checks the timing rules and `voice.test.mjs` checks the voice queue.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 130 ms jump buffer and 220 ms action buffer, cleared on pause. 0.6 m extra reach once work starts, work progress drains slowly, 2.2 m pickup radius, 1.5 s mercy after a knockdown, 4 s grace in process control, generous scan tolerance. `core/field.js`, `core/proc.js`, `core/puzzle.js` |
| Movement | Present. 140 ms to full speed, 120 ms to stop, 1.8× turning. The hop is derived from height and rise time, with variable height and a slightly faster fall kept low for Mars gravity. Checked at 30, 60 and 144 Hz. The rover has weight, slope drag and a towed trailer. `core/field.js` `move`, `core/drive.js` |
| Response | Present. Fixed 60 Hz step with capped catch-up, newest direction wins, round dead zone and curved stick, unsmoothed mouse look, refusal sounds and shakes, dynamic resolution. `js/input.js`, `js/main.js` `adapt` |
| Impact | Present. Trauma shake on gusts, bumps and blasts, dust, vibration, a longer beat after crashes and breaches. `js/view.js` `handle` |
| Animation | Present. Cross-faded motion capture matched to ground speed, tools and carried loads in hand, listeners turn toward the speaker, gestures follow the feeling of the line and the speaker's jaw follows the loudness of the recording. The opening get-up is keyed by hand and answers every press at once. `js/gfx/actor.js`, `js/gfx/pose.js`, `js/view.js` `speak` |
| Camera | Present. Damped follow, auto-follow after 1.2 s, look-ahead in the rover, wider lens at speed, reveal shots for distant sights, dialogue cuts chosen for a clear line of sight. The lens opens on upright screens and the subject moves into the space panels leave free. Focus is shallow on faces in conversation and nearly deep in play. `js/view.js` |
| Sound | Present. A cue per verb with pitch jitter, rising tones for pickups and streaks, wind, room tone, motor and rocket beds, six scores cross-faded by place and tension. Music and effects duck under speech and recover slowly. `js/audio.js`, `js/synth.js` |
| Voices | Present. The next line is decoded ahead of time. Dialogue advances 0.65 s after a line ends and any press skips ahead at once. A briefing keeps playing into the scene. During action at most two lines wait, so speech keeps up with play; results that were missed are read on the outcome card. Pausing holds the line. `core/voice.js`, `js/voice.js` |
| Fair fights | No combat. Gusts warn 1.1 s ahead with sound and text, ascent shear shows its direction, air and battery warn early, and air budgets are at least 1.8× a walk of the route. |
| Teaching | Present. The first scene is a single timed press with no way to fail. Device-specific hints the first time each kind of scene appears, automatic hints after three misses, a nudge after 60 s. `js/main.js` `teach` |
| Mastery | Partly. Perfect window inside the pulse band, flawless bonus, best score per chapter, three difficulties, a named cause for every failure and one-press retry that skips the briefing. |
| Reward | Present. Rolling score, three sizes of celebration, the farm and base change as the story goes on, shared supply drops. `core/world.js` |
| Interface | Present. All text stays along the edges: markers carry no labels, bearing and distance sit in a corner compass, and long subtitles are split into pages. One press to continue, lagging gauges, live worksheet results pinned beside the controls, trajectory preview, worksheet reset, auto-save at every step inside a scene (`core/resume.js`). |
| Everyone can play | Present. Shake, flash, camera motion and depth of field to zero, vibration toggle, rebinding, tap instead of hold (including bracing), tap to walk, sliders that answer a tap anywhere on the track, text size, subtitles with speaker names, sound captions, separate voice volume, action speed from 50%, flight assist, Story difficulty, every scene skippable, touch and gamepad. |
| Skipped | Hit stop, squash and stretch, dashes and hidden help: they fight a grounded engineering story. |

**Try:** In "Survey the damage", run and hop between waypoints; `accelS` and `hopRiseS` set the weight. On the first test drive, `roverTurnRad` sets steering. While burning hydrazine, `ctlLagPerS` sets how heavy the needle feels. In the first log entry, `voiceAdvanceS` sets the pause between lines.
