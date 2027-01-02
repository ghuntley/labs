# A Wrinkle in Time · feel review

**Feeling:** Live inside a full-cast telling of the story, where every challenge is a small act of courage that anyone can finish.

Numbers live in `games/wrinkle-in-time/js/tuning.js` (`T`), switches in `FEEL`. `tests/wrinkle-in-time/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for interacting and dashing, cleared on pause and between activities. Presses during hit stop are kept. 350 ms mercy outside the band, 190 ms rhythm window, 130% rings, 70% hazards, 1.2 s mercy after a hit, magnetic pickups. `sim.js` `stepWalk`, `engines.js` |
| Movement | Present. 110 ms to full speed, 80 ms to stop, doubled turning, 180 ms dash with 300 ms of safety. Flight eases in and out. Checked at 30, 60 and 144 Hz. `sim.js` `drive` |
| Response | Present. Fixed 60 Hz step, one main action in every activity, refusal sound, shaped sticks, hold-to-repeat on the fold grid, dynamic resolution. `input.js`, `main.js` `adapt` |
| Impact | Present, kept gentle. 70 ms hit stop, knockback, sparks, trauma shake, vibration, larger bursts for the nova and the ending. `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, lip sync from the recorded voice, expressions that follow each line's mood, heads that turn to the speaker, banking in flight. `gfx/actors.js`, `view.js` `place` |
| Camera | Present. Damped follow, auto-follow after 1.4 s, collision with walls, wider lens at speed, framed dialogue shots with a clear line of sight, composed shots for set pieces, and bystanders fade out of the line of sight. `view.js` `camera`, `talkShot` |
| Sound | Present. Every line voiced, music ducked under speech and rhythm play, a cue per verb, rising pitch for streaks, warnings before shoves and waves, ambience per place, 17 orchestral loops. `audio.js` |
| Fair fights | Present. 0.7–1.2 s warnings, 2.5 s grace in arenas, two free beats in rhythm, a hold challenge waits for the first press, gentle steering help on touch and gamepad. `engines.js` |
| Teaching | Present. A tip before each challenge, device-specific hints that shorten on repeats, golden stars and a guiding star, a nudge after 30 s idle. The first hold is a comic boot pull. `hud.js` `hintFor` |
| Mastery | Partly. Perfect windows inside generous ones, flawless bonus, three difficulties, named cause of failure, retry in place. Each retry is 15% gentler and any challenge can be skipped. |
| Reward | Present. Rolling score, optional discoveries, gifts from the story, chapter results, shared constellations. `hud.js` |
| Interface | Present. One press to continue, all text docked at the edges so the middle stays clear, arrows toward off-screen goals, golden stars for goals and rings for discoveries, undo and hints for folds, auto-pause when hidden, a journal that replays any line. `hud.js`, `main.js` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, shake, flash and camera motion to zero, vibration toggle, toggle instead of hold, rebinding, text size, touch and gamepad, Story difficulty. |
| Skipped | Keeping text away from the edges (the project asks for edge-docked text). Jumping, coyote time, combat combos, random rewards and rubber banding. There is no platforming or fighting, and the story sets the pace. |

**Try:** In the kitchen, pull off the boot. If the light feels slippery, raise `holdInertiaPerS`. On Camazotz, tap along with the bouncing balls and adjust `hitWindowMs`. Over Uriel, `flyAccelPerS` sets how sharply she answers. If lines follow each other too closely, raise `lineGapS`.
