# Neuromancer · feel review

**Feeling:** Drift through a rain-soaked noir you can hear, then snap into the rush of the matrix.

Numbers live in `games/neuromancer/core/tuning.js` (`T`), switches in `FEEL`. `tests/neuromancer/sim.test.mjs`, `voice.test.mjs` and `cast.test.mjs` check the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 180 ms action buffer that also holds presses made during hit stop, 0.8 s mercy after a hit, 0.4 s safety after a dodge, generous reach and pickups, aim assist, timing windows that widen after a miss. `core/game.js`, `core/course.js`, `core/tasks.js` |
| Movement | Present. 120 ms to speed, 90 ms to stop, doubled turning, a dodge burst, looser drift in zero gravity. Checked at 30 and 144 Hz. `core/game.js` `play` |
| Response | Present. Fixed 60 Hz step, strikes land at 70 ms and cancel into movement after 200 ms, refusal sound, shaped sticks, dynamic resolution. `core/game.js`, `js/input.js`, `js/gfx/quality.js` |
| Impact | Present. 70 ms hit stop (140 ms on a kill), knockback, trauma shake, slow motion on the last kill and on perfect dodges. On flights, recoil, shards, shock rings and light that spills over the scenery. `core/game.js` `hitFoe`, `js/gfx/view.js` |
| Animation | Present. Blended motion capture with a take per mood, three-hit combos, recoil, leaning into starts and turns, steps when turning on the spot, breathing and fidgets. Eyes lead the head toward whoever speaks within 6 m. Mouths follow lip tracks aligned to each recording, 50 ms ahead of the sound, and faces and gestures carry the mood each line was directed with. Listeners react, hair follows through, crowds idle, drink and walk. `js/gfx/actors.js`, `js/gfx/cast/face.js`, `js/gfx/view.js` |
| Camera | Present. Damped follow with collision, auto-follow on touch and pad, framed three-quarter shots on whoever speaks, a shot on the player or the screen when the other voice is disembodied, a gentle turn toward foes in fights, wider lens at speed. `js/gfx/view.js` `camera`, `js/gfx/course.js` |
| Sound | Present. A cue per verb, rising pickup pitch, warnings before strikes, nineteen adaptive moods, ambience per place, silence before reveals. Music, ambience and effects duck under speech, deeper during flights, stay down between lines and recover slowly. `js/synth.js`, `js/audio.js`, `js/voice.js` |
| Voices | Dialogue advances 0.45 s after each line ends, the next clip is decoded ahead, one press skips, F or **Again** repeats the line, loud cues get a beat before the next line, and pausing keeps the place. Lines on a flight are spaced by their length, the flight is lengthened and then eases off to fit them, and anything left over is heard on arrival. `core/voice.js`, `js/voice.js` |
| Fair fights | Present. 0.5–1.1 s telegraphs, two attackers at a time, grace for off-screen foes, the first shot misses, no one-hit kills from health, eight kinds of foe. `core/game.js` `fight` |
| Teaching | Present. Device-specific hints the first time each verb appears, safe flights before dangerous ones, a nudge after 40 s. `js/main.js` `teach` |
| Mastery | Partly. Perfect dodges that open a 1.5 s window for a double-damage counter, perfect gates, near misses, streaks, named cause of failure and one-press retry. Each failure eases damage by 10% up to 30%. |
| Reward | Present. Rolling score, popups, optional details for the Archive, chapter tally, the shared surge and Fury on the last run. `js/hud.js` |
| Interface | Present. Every word on the gameplay screen sits at an edge: objectives and gauges top left, score and crew top right, dialogue, subtitles and prompts along the bottom (on upright phones, passing notices hang under the top corners and the prompt waits between the thumbs). Notices take turns, and a held-back hint or note waits up to 20 s. One press to start, lagging health bar, edge markers, hold 0.5 s to skip, recap, auto-pause when hidden, a 0.6 s guard so presses carried over from dialogue cannot pick a choice, and a save on every line that resumes at the same line. `js/hud.js`, `js/main.js` |
| Everyone can play | Present. Every action has a touch control, including dash in chases and brake on flights. Subtitles and sound captions, separate voice volume, text size, shake, flash and camera motion to zero (flashes on flights ease off too), rebinding, toggle run, gentler challenges, game speed to 50%, any challenge skippable. |
| Skipped | Jumping and platforming rules. Choices change dialogue only, because the story follows the novel. |

**Try:** Listen through the Chatsubo scene. If the pacing drags, lower `voiceGapSec`; if music fights the voices, lower `voiceDuckMusic`. In the Sense/Net fight, `bufferMs` and `hitStopMs` set how combos feel. On a matrix run, `courseAccel` sets how sharply you steer.
