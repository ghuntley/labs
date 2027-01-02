# Diaspora · feel review

**Feeling:** Weightless wonder, chasing something vast from one universe into the next.

Numbers live in `games/diaspora/js/tuning.js` (`T`), switches in `FEEL`. `tests/diaspora/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 220 ms buffer for interacting and dashing, cleared on pause and between activities. Presses during hit stop are kept. Rings count at 130% of their size, obstacles at 70%. 1.4 s mercy after a hit, 500 ms grace outside an orbit, magnetic waymarks and a gentle pull onto a resonance. `sim.js` `stepWalk`, `engines.js` |
| Movement | Present. 110 ms to full speed, 90 ms to stop, doubled turning, 180 ms dash with 350 ms of safety and carried momentum. Flight eases in and out and each ring gives a one-second surge. Checked at several frame rates. `sim.js` `drive` |
| Response | Present. Fixed 60 Hz step, three consistent verbs (act, shift or dash, rush), a refusal sound, shaped sticks, direct pointing on puzzles, dynamic resolution. `input.js`, `main.js` `adapt` |
| Impact | Present, kept light. 70 ms hit stop, knockback, sparks, trauma shake, vibration, a ripple across the screen on every shift between dimensions. `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, lip sync from the recorded voice, expressions that follow each line's mood, heads that turn to the speaker, banking in flight. `gfx/actors.js`, `view.js` `place` |
| Camera | Present. Damped follow, auto-follow after 1.4 s, collision with walls, wider lens and roll at speed, framed dialogue shots with a clear line of sight, boards fitted to any screen shape, and scenery and bystanders dissolve out of the line of sight. `view.js` `camera`, `talkShot` |
| Sound | Present. Every line voiced, music ducked under speech, a cue per verb, rising pitch for streaks and for a nearing resonance, warnings before pushes, surges and lightning, ambience per place, 28 orchestral loops. `audio.js` |
| Fair fights | Present. 0.8–1.1 s warnings, 3 s grace in the storm, no obstacles before the second ring, strength restored by clean streaks, gentle steering help on touch and gamepad. `engines.js` |
| Teaching | Present. The opening flight cannot be failed and introduces shifting halfway through. A tip before each challenge, device-specific hints that shorten on repeats, a guiding light, a nudge after 30 s idle, and puzzles that reveal their answer in time. `hud.js` `hintFor` |
| Mastery | Partly. Perfect windows inside generous ones, flawless and shortest-path bonuses, arriving before Blanca, three difficulties, named cause of failure, retry in place. Each retry is 15% gentler and any challenge can be skipped. |
| Reward | Present. Rolling score, optional discoveries, chapter results, a shared trail that rewards everyone, and a best expedition score. `hud.js`, `main.js` |
| Interface | Present. One press to continue from the exact line, all text docked at the edges so the middle stays clear, arrows toward off-screen goals, undo and hints in puzzles, auto-pause when hidden, a journal that replays any line. `hud.js`, `main.js` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, shake, flash, camera motion and depth of field to zero, pips on tiles and shapes on marks so colour is never the only cue, vibration toggle, toggle instead of hold, rebinding, text size, touch and gamepad, Story difficulty. |
| Skipped | Keeping text away from the edges (the project asks for edge-docked text). Jumping, coyote time, combat combos, random rewards and rubber banding. There is no platforming or fighting, and the story sets the pace. |

**Try:** On the opening flight, `flyAccelPerS` sets how sharply Yatima answers. In the Truth Mines, `gateK` and `flyHitK` trade generosity for tension. On the torus, `tuneRadius` and `tuneLockS` set how forgiving a lock is. Near Poincaré, `orbitThrust` sets how firmly the orbit can be held.
