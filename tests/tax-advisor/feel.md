# Filing Frenzy: feel notes

**Feeling:** the unflappable pro in a storm of nonsense, swatting myths into the shredder one satisfying thwack before the client believes them.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 250 ms grace after a fuse burns out (`sim.js` `step`, `lateGraceSec`); an early dismiss inside 200 ms is kept (`dismiss`); fresh cards ignore double taps (`readGuardSec`); oversized card hit areas; flicks count as swipes (`main.js` `release`). |
| Movement | Not a movement game. Cards ride springs, tilt with the drag and fly out on eased arcs (`view.js` `update`, `drawFlyer`). |
| Response | Present. Buttons fire on pointer down, fixed 120 Hz step, four verbs, every refused action wobbles and clicks (`main.js` `act`). Focus drifts to a card about to expire. |
| Impact | Present. Stamp, hit stop, trauma shake, directional shreds and stars, coins flying to the score, slow motion on the boss kill (`view.js` `on`, `timeScale`). |
| Animation | Present. Squash and stretch, breathing, blinking, eyes that follow the focused card, cheering hops, weather in the window (`art.js` `person`, `robot`; `scene.js`). |
| Camera | Mostly fixed so text stays readable. Trauma shake and a small kick only. |
| Sound | Present. A sound per verb, pitch variation, streak notes climbing a pentatonic scale, layered adaptive music, ducking, warning ticks (`synth.js`, `audio.js`). |
| Fair fights | Present. At most two cards; 3 s warning; telegraphed boss wind-ups and surges; slightly longer fuses on the last heart (`ON.mercy`); no hidden help. |
| Teaching | Present. Three unfailable lesson cards, pinned notes for every non-obvious rule before it is tested, one new card type per shift, late hints (`lesson`, `chooseMemos`). |
| Mastery | Present. Sharp and close-call bonuses, instant retry from the shift checkpoint, the correction card says why (`drawFix`). |
| Reward | Present. Streak multiplier, Zone power window, rare golden cards, one-of-three perks, stars and a 100-rule handbook. |
| Interface | Present. One press to play, trailing heart ghost, rolling score, shield shown on the client, pause anywhere. |
| Everyone can play | Present. Shape plus colour on every verdict, remappable keys, swipe, tap or keys, sliders for shake and flash down to zero, reduced motion, fuse speed 50–100%, larger text. No spoken audio to caption. |

## Try by hand
- Fling a card left with a short flick, then drag one slowly and let go early. Tune `FX.flickPxPerSec` and `FX.swipeFrac`.
- If reading feels rushed, raise `T.fuseBaseSec` or `T.secondCardSec`. If it drags, lower them.
- Answer just as a fuse dies (`T.lateGraceSec`). Mash Enter on a correction (`T.fixLockSec`).
- Compare a streak with shake and flashes at zero.
