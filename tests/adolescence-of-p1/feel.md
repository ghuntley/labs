# The Adolescence of P-1 · feel review

**Feeling:** The giddy, guilty thrill of raising something cleverer than you, inside a smoky seventies thriller.

Numbers live in `games/adolescence-of-p1/core/tuning.js` (`T`), switches in `FEEL`. `tests/adolescence-of-p1/sim.test.mjs` and `voice.test.mjs` check the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 160 ms buffer that also holds presses made during hit stop, 1.1 s mercy after a hit, one forgiven hit near the end, safety through a burst or dodge, cells that drift in, generous reach, queued moves on the map, timing windows that widen after a miss. `core/challenge.js`, `core/spark.js`, `core/puzzles.js` |
| Movement | Present. 100 ms to speed, 80–120 ms to stop, doubled turning, a burst that covers ground, sliding along walls. `core/game.js` `stepWalk`, `core/spark.js` |
| Response | Present. Fixed 60 Hz step, strikes land at 70 ms and chain after 200 ms, a refusal sound, shaped sticks, dynamic resolution. `core/brawl.js`, `js/input.js`, `js/gfx/quality.js` |
| Impact | Present. 70 ms hit stop (130 ms on big hits), knockback, trauma shake, slow motion on a win and after an evasion, particles and rings on every board. `js/gfx/view.js`, `js/board.js` |
| Animation | Present. Blended motion capture, mood-matched gestures held while the voice plays, mouths driven by each clip, head look, typing, seated poses, spinning tape reels. `js/gfx/actors.js`, `js/gfx/kit.js` |
| Camera | Present. Damped follow with collision, auto-follow on touch and pad, framed shots on whoever speaks, cuts to the terminal when the machine speaks, a wider lens on a burst. `js/gfx/view.js`, `js/gfx/coreview.js` |
| Sound | Present. A cue per verb, rising pitch on streaks, warnings before attacks, fourteen adaptive moods, ambience per place. The bed ducks under speech and recovers slowly. `js/synth.js`, `js/audio.js` |
| Voices | Dialogue advances 0.4 s after each line ends, the next clip is decoded ahead, one press skips, F or **Again** repeats, loud cues get a beat, and pausing keeps the place. Lines over play are spaced by progress, and any left over are heard afterwards. |
| Fair fights | Present. 0.6–0.8 s telegraphs, one attacker at a time in scuffles and two in core memory, 2.5 s before sweeps go live, 4 s to answer a purge, 2.6 s to save a line. |
| Teaching | Present. Device-specific hints for each challenge, an opening run that cannot be lost and a second where the first watcher sleeps, a nudge after a minute. `core/play.js`, `js/main.js` |
| Mastery | Partly. Perfect tumbler sets, counters for double damage, streaks, bonuses for health and time left, a named cause of failure and one-press retry. Each failure eases pressure by 12% up to 36%. |
| Reward | Present. Rolling score, popups, optional details, chapter tally, the shared surge and a final run where nothing can hurt you. |
| Interface | Present. Objectives top left, score and crew top right, dialogue, subtitles and prompts along the bottom. One press to start, edge arrow, hold 0.5 s to skip, recap, auto-pause when hidden, a 0.6 s guard before choices, and a save on every line. `js/hud.js`, `js/main.js` |
| Everyone can play | Present. Every action has a touch control. Lanes carry shapes as well as colours. Subtitles and sound captions, separate voice volume, text size, shake, flash and camera motion to zero, rebinding, gentler challenges, game speed to 50%, any challenge skippable. |
| Skipped | Jumping and platforming rules. Choices change dialogue only, because the story follows the novel. |

**Try:** In chapter 17, `sparkAccelSec` and `burstMul` set how the spark feels. If dialogue drags, lower `voiceGapSec`; if music fights the voices, lower `duckMusic`.
