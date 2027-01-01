# Great Question!: feel checks

The feeling: the glee of cornering a slippery talker on live television, with time to enjoy the joke first.

All numbers live in `games/ask-the-ai/js/tuning.js`. `T` holds rules and timing, `FX` presentation, and `FEEL` switches single patterns off for comparison. Interview lengths and trick mixes are in `rules.js`; the shared press room is tuned by `LIVE` in `room.js`. The simulation steps at a fixed 60 Hz.

## Try this

| Try | Expect | Tune |
| --- | --- | --- |
| Answer the moment a line appears | It counts, and Frank reels at once | `minReadSec`, `inputBufferSec` |
| Wait for the marker to reach the gold | "GOTCHA!", a heavier hit and a bonus second | `goldWidthSec`, `goldAtMin`, `goldGraceSec` |
| Press the wrong counter | A buzzer, lost seconds and a hint naming the right counter | `missCostSec`, `hintAfterMisses` |
| Lose a long streak, then land a Gotcha | Half the streak comes back | `rescueWindowSec` |
| Read a wobbly answer | Frank switches family before the gold zone | `swerveAtSec`, `swerveGoldDelaySec` |
| Stay quiet when Frank whispers | He blurts something out | `baitSec`, `baitDmg` |
| Want longer to read the comebacks | Raise the pause after a hit; any press skips it | `reactHitSec`, `skipReactAfterSec` |
| Fill the heat meter | Eight loud seconds, with a warning near the end | `heatGotcha`, `grillSec`, `grillWarnSec` |
| Find one interview too long or hard | Change that interview only | `hp`, `air`, `fuse` in `rules.js` |

## Patterns

- Forgiveness: very early presses are buffered and the buffer clears on pause; grace on both edges of the gold zone and after clutter expires; generous tap areas; the finisher always ends in a pin.
- Response: counters resolve on the press itself; refused presses tick and shake the button; recovery can be skipped.
- Impact: hit stop and trauma shake scaled to the hit, knockback on a rolling chair, object flashes, slow motion when composure cracks, scrap left on the floor. Shake, flash and camera motion slide to zero and follow the system reduced-motion setting.
- Fairness: each family has its own colour, shape, icon, pose and prop. Tricks announce themselves. One last gasp per solo interview. No hidden help in the press room.
- Teaching: the first interview holds the clock for one safe example of each family. Later interviews debut each new trick on its own before mixing.
- Mastery and reward: a wide success window with a narrow gold one, streaks that can be half recovered, a choice of three perks, sixteen clippings, eight outfits and four endings.
- Sound: a sound per verb, pitch variation, rising notes with streaks, layered music per studio that changes on the beat, ducking under big moments.
- Access: remappable keys, captions, larger text, highlighted counters, automatic Grill, solo speed down to 50% and a gentler Friendly chat setting. No button mashing.

Left out on purpose: movement and jump patterns, since nobody walks around, and undo, since answers are instant.
