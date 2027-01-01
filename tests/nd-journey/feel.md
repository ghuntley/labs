# Higher Dimensions · hand checks

**Feeling:** a middle-aged layabout takes one enormous rip, watches reality unfold, and strolls around a wall through a direction that wasn't there a moment ago.

Paths are relative to `games/nd-journey/js/`. Numbers live in `tuning.js`; `T.feel` switches the main patterns.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | A shift pressed up to 1.1 u off a pad slides on and lands. Presses are buffered for 250 ms and through a shift in flight. The briefest tap still draws breath. Hurt radius is smaller than the body, with 1.6 s mercy. A bonk never takes the last of your lift, and dropped crisps can be picked up. You cannot walk off an edge. `landing`, `shiftBy`, `bonk` in `sim.js` |
| Movement | Full speed in 70 ms, stop in 60 ms, doubled acceleration on reversal. Glancing slides and a 0.5 u corner nudge. One press rides through empty passage stops; holding repeats. `walk`, `slide`, `ride` in `sim.js` |
| Response | Shifts apply inside the input handler, on pointer down for touch. 60 Hz fixed step with interpolation. Refusals shake the button and say why. Resolution drops when frames run long. `main.js`, `input.js` |
| Impact | 70 ms hit stop and trauma shake on a bonk, squash and stretch springs, shock rings, a camera kick along the shifted axis, brief slow motion on donuts and arrival. `onEvent` in `view.js` |
| Animation | Breathing, glances, a walk cycle, the bong raised to the mouth, swelling on the inhale, coughing, staggering and cheering. `poseCharacter` in `models.js` |
| Camera | Frame-rate-safe follow with look-ahead toward motion and the next doorway. Pulls back when lifted, leans in on the inhale, and slides clear of the HUD. The opening sweep from B yields to any input. `updateCamera` in `view.js` |
| Sound | Synthesised variants, rising pitch across snack streaks, a note per axis, panned rivals, ducking under big moments. The dub score adds pads and an arpeggio whose length follows the dimension count. `cues.js`, `audio.js`, `music.js` |
| Fair fights | Buzzkills move on fixed paths. Those arriving through another axis mark the floor with a ring and a sound first. An exhale shoos them. Rivals aim for times around par. `updateThings` in `view.js`, `bot.js` |
| Teaching | The hand-built first leg teaches one idea at a time: rip, shift, a second axis, coming back, slipping around a thin wall. The next three legs each introduce one new idea. A nudge returns after 30 s without progress. `campaign.js`, `teach` in `main.js` |
| Mastery and reward | Releasing in the 400 ms gold window gives 13 s of lift, a longer trail and a burst of speed. Three stars per leg for arriving, beating par and finding donuts off the trail. The guide can be shortened or turned off. `rate` in `sim.js` |
| Interface | Play starts on one press. The lift gauge drains twice. Every axis has a letter, colour and glyph. The rack shows you, B and the reachable range on each axis. Edge markers point to B. `hud.js`, `style.css` |
| Everyone can play | Rebinding, tap instead of hold, shake and flash to zero, camera motion and vibration toggles, larger text, sound captions, and unranked slower speed, longer lift, harmless buzzkills and leg skipping. |

Skipped on purpose: lives, death and checkpoints. Getting lost is the only failure, and the pause menu offers a way back to A.

**Try:** play the first two legs with the keyboard. If rips feel fiddly, widen the gap between `ripCleanFromSec` and `ripCleanToSec`. If lift runs out too soon, raise `liftCleanSec` or lower `shiftCostSec`. If rivals run away, raise `botPar`. If drifts end early, raise `DRIFT.gainPar`.
