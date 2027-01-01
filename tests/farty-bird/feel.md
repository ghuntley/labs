# Farty Bird · hand checks

**Feeling:** a mortified, overinflated bird rockets through polite society on pure wind, and every crash begs one more go.

Paths are relative to `games/farty-bird/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Hurtbox well inside the drawing, lip nudges, buffered toots on respawn, magnetic beans, mercy after fizz and chili. `sim.js` (`collide`, `nudge`, `respawn`, `collect`) |
| Movement | Hop defined by height and apex time, heavier fall, capped fall speed, committed rip that steers through the gap. `tuning.js`, `sim.js` |
| Response | Input applies in the event handler; 120 Hz fixed step with interpolation; refusal squeak on an empty tank; resolution and particles drop under load. `main.js` |
| Impact | Hit stop and brief slow motion in solo, trauma shake, layered bursts, feathers, debris. No hit stop in live heats, which share a clock. `fx.js`, `view.js`, `main.js` |
| Animation | Squash, rump jiggle and crest springs, moods, eye tracking, idle gags, fainting hecklers. `birdart.js`, `props.js`, `view.js` |
| Camera | Look-ahead framing per aspect ratio, optional zoom on rips. `view.js` |
| Sound | Ten synthesized toots without immediate repeats, seamless rip loops, rising bean notes, ducking, per-venue arrangements. `synth.js`, `music.js`, `audio.js` |
| Fair play | No hidden help in scoring; capped catch-up in heats; air fresheners penalise but never kill. `sim.js` |
| Teaching | Scripted opening for newcomers: beans, heckler, barricade, candle, tunnel. `course.js`, `main.js` |
| Mastery | Deterministic flight, instant retry, best-distance flag, optional barricade and candle lines. |
| Reward | Multiplier, medals, three goals per flight, unlockable birds and hats. `content.js` |
| Everyone can play | Zeroable shake and flash, reduced-motion default, hold / double tap / second key, rebinding, slower solo speed, shapes and text beside colour. No full captions; key sounds have on-screen words. |

Skipped on purpose: variable hop height and coyote time (they fight the fixed one-button rhythm), adaptive difficulty.

**Try:** ten quick taps, then one deliberate hold into the first barricade. If ordinary taps trigger rips, raise `ripDelaySec`. If the hop feels floaty, lower `hopApexSec`. If rips feel too frequent, lower `gasPerBean`.
