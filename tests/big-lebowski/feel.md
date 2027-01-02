# The Big Lebowski · feel review

**Feeling:** Drift through an absurd Los Angeles mystery as the most relaxed man in town. Keep your cool, land your lines on the beat, and roll a few frames while everyone around you loses their head.

Numbers live in `games/big-lebowski/js/core/tuning.js` (`T`) and in each act's `tuning.js`. `tests/big-lebowski/core.test.mjs` checks the timing rules at 30, 60 and 144 Hz.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for a press just before something comes in reach. 110 ms perfect and 260 ms good windows on cued lines, wider for cutting in. Timing zones grow after each miss, assists widen everything by 1.8×, and a mellow Dude gets 15% more. Steering assist and a reset for stray cars. `director.js` `cueLine`, `games.js` |
| Movement | Present. 120 ms to full speed, 100 ms to stop, doubled turning, slight lean, step snapping. `sim.js` |
| Response | Present. Fixed 60 Hz step, newest direction wins, shaped stick, refusal sound, dynamic resolution. `input.js`, `main.js` `adapt` |
| Impact | Present. Hit stop, trauma shake, slow motion, particles and vibration on the same event. Bowling impacts scale with pin count. `stage.js`, `js/bowl/` |
| Animation | Present. Motion capture blended by speed, gestures and faces chosen by each line's mood, lips driven by the recording, eyes that follow the speaker. `js/cast/`, `core/lips.js` |
| Camera | Present. Damped follow, collision, wider lens at speed, authored and automatic dialogue shots, punch-ins on punchlines, wider framing in portrait. `stage.js` |
| Sound | Present. Every line voiced and directed. Music and ambience duck 8 dB under speech and 4 dB under big impacts. Recorded variants rotate without repeating, feedback tones follow the key of the track, and rhythm games lock to its beat. `js/sound/`, `games.js` `rhythm` |
| Fair fights | Present. 0.9 s warning before each threat in dodge games, with sound and a marker. `games.js` `dodge` |
| Teaching | Present. Device-specific hint the first time each kind of game appears, shorter afterwards, and a nudge after 40 s idle. `hud.js` `hintFor` |
| Mastery | Partly. Perfect and good grades, named cause of failure, one-press retry, checkpoints about a minute apart. Each failure eases the next try by 15% up to 45%. |
| Reward | Present. Rolling score, optional discoveries, personal bests per chapter and in League Night. |
| Interface | Present. Dialogue follows the voice, one press skips a line, auto-pause when hidden, all words along the edges. `hud.js`, `style.css` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, text size, shake, flash and camera motion to zero, vibration toggle, rebinding, touch and gamepad, **Take it easy** for gentler timing, hold instead of repeated presses. |
| Skipped | Coyote time and ledge rules: there is no platforming. Strict failure in most scenes: fumbling is meant to be funny. |

**Try:** In chapter 2, land the Dude's replies. If the ring feels harsh, raise `cueGoodMs`; if exchanges drag, lower `lineGapSec` or `cueLeadSec`. In any timing bar, `beatWindowMs` sets leniency. On the road, `carSteerRadPerSec` sets how sharply the car answers.
