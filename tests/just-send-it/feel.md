# Just Send It! · feel review

**Feeling:** The giddy rush of ignoring the committee in your head, hurling yourself at the obvious bold move and watching the universe catch you.

Priorities: a send that answers at once, hesitation that is funny and costly, generous timing for anyone who commits, a readable road, and a quick rematch. Numbers live in `games/just-send-it/js/tuning.js` (`T`) with comparison switches in `T.feel`. Paths are relative to `games/just-send-it/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Presses are buffered 180 ms before a call or a landing, and a press 140 ms after the brink still counts. Targets reach 1.1 m wider than drawn, the hurtbox is about 70% of the body, pickups are generous, hits grant 1.3 s mercy. Any door pays. `sim.js` `act`, `findTarget`, `hit` |
| Movement | Present. 80 ms to full steer, 60 ms to stop, 40 ms to reverse. Hops are defined by height and time to apex with heavier falling. Earned speed bleeds off slowly. `sim.js` `steer`, `stepGround` |
| Response | Present. A press acts in the same event, fixed 60 Hz steps, newest direction wins, shaped stick, presses that can't act still get a sound and a wobble. Quality steps down on slow frames. `input.js`, `main.js` `act`, `adapt` |
| Impact | Present. 45–90 ms hit stop, trauma shake, lens kicks, flying debris, confetti, slow motion on the final leap. Hit stop and slow motion apply only when racing alone. `main.js` `feel`, `gfx/view.js` `onEvent` |
| Animation | Present. Squash and stretch, flips and spins, leaning into turns, capes, a pose per state, skid dust at the brink. `gfx/critter.js`, `gfx/view.js` |
| Camera | Present. Frame-rate-safe follow, look-ahead, wider lens with speed, pull-back and swing in the air, a tighter frame while overthinking, a sweep in during the countdown. `gfx/view.js` `updateCamera` |
| Sound | Present. A cue per verb with variants and pitch variation, sparks and grabs climb a pentatonic scale, ducking, three music layers that follow vibes and Full Send, muffled music while overthinking, vibration. `cues.js`, `audio.js`, `synth.js`, `music.js` |
| Fair fights | Present. Stamps mark the ground 1.05 s ahead, every row of obstacles leaves a lane, moments are spaced out, a hit costs time and never ends the race. Each callout names what hit you. `course.js`, `sim.js` `collide`, `hud.js` |
| Teaching | Present. The opening is always a leap, a smash and a choice. On the first race time stretches briefly for each new prompt. Device-aware hints appear once. `course.js` `PLAN`, `main.js` `feel`, `hud.js` `hint` |
| Mastery | Present. Committing within 0.6 s is Fearless, mashing forfeits it, perfect grabs pay more, near misses and combos up to ×4. Seeded courses. `sim.js` `grade`, `airPress` |
| Reward | Present. Rolling score, combo multiplier, Full Send with a warning before it ends, perks between legs, big red buttons, twelve medals and unlockable racers. `sim.js` `cheer`, `records.js` |
| Interface | Present. One press to race, one to go again, a trailing vibes bar, the prompt names the action, auto-pause when hidden. `hud.js`, `main.js` |
| Everyone can play | Present. Remappable keys, sliders for shake and flashes down to zero, camera motion off, reduced-motion defaults, captions, larger text, words and icons beside every colour, unranked wider timing, auto-send and 80% speed. `ui.js` `renderSettings` |

Try by hand: send the instant the prompt appears, then wait one out and watch the racer overthink. If Fearless feels strict change `fearlessSec`; if grabs feel fiddly change `chainOpenSec` or `chainWindow`; if Full Send is too rare change `vibesFearless`.
