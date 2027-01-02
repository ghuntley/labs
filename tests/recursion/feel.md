# Recursion · feel review

**Feeling:** Walk through a hushed, uncanny mystery you can hear, and feel reality slip under your feet.

Numbers live in `games/recursion/core/tuning.js` (`T`), switches in `FEEL`. `tests/recursion/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer on examining, generous reach, obstacles 80% of their drawn width, wide pickups, 1.5 s mercy after a hit, sparks that fly to the cursor, 0.45 s guard so a press carried over from dialogue cannot answer. `core/game.js`, `core/engines.js` |
| Movement | Present. 120 ms to speed, 90 ms to stop, quick turning, sliding along walls, tap to walk. Checked at 30, 60 and 144 Hz. `core/game.js` `explore`, `core/nav.js` |
| Response | Present. Fixed 60 Hz step, touch buttons act on press, several taps in one slow frame all count, refusal sound, dynamic resolution that also shortens parallax reach. `js/input.js`, `js/gfx/quality.js` |
| Impact | Present. Trauma shake, double exposure on wrong answers, a ripple on crossing timelines, a full shift when history changes. `js/gfx/view.js` |
| Animation | Present. Blended motion capture, head look, seated and reclining poses, phone to ear, jaws driven by each clip, idle crowds. `js/gfx/actors.js`, `js/gfx/view.js` |
| Camera | Present. Damped follow with collision, auto-follow on touch, framed shots on whoever speaks that look for a clear line past furniture, people drawn together to talk, a slow push in, a dedicated shot for holding challenges. `js/gfx/view.js` `camera`, `js/gfx/sight.js`, `core/game.js` `gather` |
| Sound | Present. A cue per verb, rising pickup pitch, sixteen moods, ambience per place, ducking under speech. Dialogue advances 0.4 s after each line ends and pausing keeps the place. `js/synth.js`, `js/audio.js`, `js/main.js` |
| Fair fights | Present for stealth. Visible sight cones, 1.1 s to be noticed, 1.3 s rewind. No combat. `core/engines.js` `Sneak` |
| Teaching | Present. Device-specific hints on first use, a safe helicopter flight before chases, a nudge after 25 s idle, a hint after one wrong deduction. `js/main.js` `teach` |
| Mastery | Partly. Near misses, quick answers, a clean bonus. Each failure widens windows or shortens guards' sight. `core/engines.js` |
| Reward | Present. Rolling score, popups, optional details, clues in the pause menu, chapter tally, shared Resonance. `js/hud.js` |
| Interface | Present. All words sit at the edges: objectives top left, score top right, dialogue and prompts along the bottom. World markers and memory fragments carry no words. Hold 0.6 s to skip, recap, auto-pause, save on every line. `js/hud.js`, `style.css` |
| Everyone can play | Present. Touch for every action, subtitles, sound captions, voice volume, text size, shake, flash and motion to zero, rebinding, toggle run, holding in place of rapid tapping, gentler challenges, speed to 50%, any challenge skippable. Shape as well as colour marks echoes and intrusions. |
| Skipped | Jumping and combat. Choices change dialogue only, because the story follows the novel. |

**Try:** Walk the Poe Building and click a marker. If walking feels floaty, lower `stopSec`. In "Clear your mind", `holdPush` and `holdZone` set the difficulty. On a drive, `runSteer` sets how sharply you steer.
