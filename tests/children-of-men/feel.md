# The Children of Men · feel review

**Feeling:** Walk through a quiet, ending England as if inside an audiobook, and act without fumbling when the quiet breaks.

Numbers live in `games/children-of-men/js/core/tuning.js` (`T`). `tests/children-of-men/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for a press just before something comes in reach, cleared on pause and in dialogue. Generous reach, 200 ms timing window, aim assist, 0.8 s grace at the start of stealth, steering assist and a reset when a car strays. `main.js` `frame`, `sim.js` |
| Movement | Present. 120 ms to full speed, 100 ms to stop, doubled turning, slight lean. Checked at 30, 60 and 144 Hz. `sim.js` `Body.move` |
| Response | Present. Fixed 60 Hz step, refusal sound, dynamic resolution. `main.js` `adapt` |
| Impact | Present. 70 ms hit stop on a hit, recoil, trauma shake, splash and dust, slow motion at the climax. `stage.js` `challenge` |
| Animation | Present. Motion capture blended by speed, cross-fades, head tracking led by the eyes, blended expressions and gestures chosen by each line's direction, lips, nods and brows driven by the recording. `gfx/actor.js`, `core/lips.js`, `stage.js` `animate` |
| Camera | Present. Damped follow, auto-follow after 1.5 s, collision with walls, wider lens at speed, framed dialogue shots with a clear line of sight, walks that begin facing the way on, and framing that moves aside for a panel. `stage.js` `camera`, `cut` |
| Sound | Present. Every line voiced and directed, music and ambience duck 8 dB under speech, a cue per verb with pitch jitter, rising tones on streaks, thirteen score loops. `audio.js`, `voice.js` |
| Fair fights | Present. Visible patrol cones, suspicion that builds, 0.6 s before a chase, warnings before waves and sweeps. `sim.js` `Stealth`, `Surf`, `Hide` |
| Teaching | Present. Device-specific hint at each kind of step, shorter on repeats, and a nudge after 45 s. `hud.js` `hintFor` |
| Mastery | Partly. Perfect timing, well-judged answers, named cause of failure and one-press retry. Each failure eases the next try by 15%, up to 45%, and any step can be skipped. |
| Reward | Present. Rolling score, optional memories, chapter completion, shared resolve. |
| Interface | Present. One press to continue, dialogue that follows the voice, lagging composure bar, edge markers, auto-pause when hidden. All words keep to the edges; long lines are paged in step with the voice. `hud.js`, `core/subs.js` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, text size, shake, flash and camera motion to zero, vibration toggle, rebinding, touch and gamepad, Story mode with no debate clock and hold instead of repeated presses. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. |

**Try:** In chapter 15, walk past a patrol. If you are seen too easily, lower `detectPerSec`. On the road to Suffolk, `carSteerRadPerSec` sets how sharply the car answers. In any timed action, `beatWindowMs` sets leniency. `lineGapSec` sets the pause between spoken lines.
