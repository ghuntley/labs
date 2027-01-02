# The Hitchhiker's Guide to the Galaxy · feel review

**Feeling:** Being swept through an absurd universe with a towel and a straight face, where the jokes land on time and anyone can reach the end.

Numbers live in `games/hitchhikers-guide/js/tuning.js` (`T`), switches in `FEEL`. `tests/hitchhikers-guide/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for interacting and dashing, cleared on pause. Presses during hit stop are kept. 350 ms mercy outside the band, 190 ms rhythm window, 130% rings, 70% hazards, 1.2 s mercy after a hit, magnetic pickups, and dial rings that lock within 0.13 rad. `sim.js` `stepWalk`, `engines.js` |
| Movement | Present. 110 ms to full speed, 80 ms to stop, doubled turning, 180 ms dash with 300 ms of safety. Flight eases in and out. Checked at 30, 60 and 144 Hz. `sim.js` `drive` |
| Response | Present. Fixed 60 Hz step, one main action in every activity, refusal sound, shaped sticks, number keys for every choice, finer dial control near the mark, dynamic resolution. `input.js`, `engines.js` `Align`, `main.js` `adapt` |
| Impact | Present, kept light. 70 ms hit stop, knockback, sparks, trauma shake, vibration, and a thud and white-out when the whale lands. `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, lip sync from the recorded voice, expressions that follow each line's mood, heads that turn to the speaker or the machine speaking, poses for each challenge, banking craft and swimming creatures. `gfx/actors.js`, `view.js` `place`, `placeCraft` |
| Camera | Present. Damped follow, auto-follow after 1.4 s, collision with walls, wider lens at speed, framed dialogue shots with a clear line of sight, shots at mouse height, composed shots for set pieces, and bystanders and obstacles kept out of the line of sight. `view.js` `camera`, `talkShot` |
| Sound | Present. Every line voiced and directed. Pauses between lines follow the comedy: retorts cut in after 60 ms, marked beats hold 0.9 or 1.6 s. Music ducks under speech and rhythm play, each verb has a cue, streaks rise in pitch, 16 original loops. `sim.js` `gap`, `audio.js` |
| Fair fights | Present. 0.7–1.2 s warnings, obstacles marked in red and never on the line between two rings, 2.5 s grace in arenas, two free beats in rhythm, a hold challenge waits for the first press, gentle steering help on touch and gamepad. `engines.js` |
| Teaching | Present. A tip before each challenge, device-specific hints that shorten on repeats, golden markers and a friendly towel, a nudge after 30 s idle. `hud.js` `hintFor` |
| Mastery | Partly. Perfect windows inside generous ones, coupled rings in later rounds, flawless bonus, three difficulties, named cause of failure, retry in place. Each retry is 15% gentler and any challenge can be skipped. |
| Reward | Present. Rolling score, optional discoveries, entries from the Guide, chapter results, a shared improbability drive that fires at 42. `hud.js`, `main.js` |
| Interface | Present. One press to continue, all text docked at the edges so the middle stays clear, arrows toward off-screen goals, stars for goals and rings for discoveries, undo and hints for puzzles, auto-pause when hidden, autosave to the line, a journal that replays any line. `hud.js`, `main.js` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, shake, flash and camera motion to zero, vibration toggle, toggle instead of hold, rebinding, text size, touch and gamepad, Story difficulty that keeps recipes in view. |
| Skipped | Keeping text away from the edges (the project asks for edge-docked text). Jumping, coyote time, combat combos, random rewards and rubber banding. There is no platforming or fighting, and the story sets the pace. |

**Try:** In the pub, mix the Gargle Blaster. If the recipe vanishes too soon, raise `mixShowPerItemS`. On the Sub-Etha signal, `alignTolRad` sets how close a ring must be. During Vogon poetry, adjust `hitWindowMs`. If exchanges feel rushed, raise `lineGapS` and `replyGapS`.
