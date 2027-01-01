# Bowstorm · hand checks

**Feeling:** you are the soloist at the front of a roaring stage, and the violin sings because your hands are on the bow.

Paths are relative to `games/violin-hero/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Finger and bow may land 90 ms apart in either order; double stops wait for the second finger; sustains forgive an early lift and allow a quick regrab; strays right after a hit are ignored; touches near a lane edge go to the string that is due. `engine.js`, `input.js` (`pickLane`) |
| Movement | Not a movement game. The bow on the fingerboard and in the soloist's hand travels with each stroke. `highway.js`, `cast.js` |
| Response | Input is judged in the event handler at its timestamp against the audio clock. The violin part is scheduled ahead and gated by hits. Refused Crescendo shakes the meter and clicks. Resolution and particles drop under load. `main.js`, `audio.js`, `violin.js` |
| Impact | Directional sparks by grade, trauma shake on grand strokes and Crescendo, pyrotechnics, lightning, confetti. `view.js`, `stage.js`, `fx.js` |
| Animation | Soloists bow, finger, vibrate, lean and cheer; hair and coats follow through; the band and crowd move with the beat. `cast.js`, `stage.js` |
| Camera | Slow drift and a bump on big moments, both switchable. The fingerboard stays put. `stage.js` |
| Sound | Sampled violin with real vibrato; missed notes drop out of the mix; four scrape variants; chimes tuned to the key of the piece; ducking and doubling on Crescendo. `violin.js`, `audio.js`, `sfx.js` |
| Fair play | Notes are visible 1.2–1.9 s ahead. Crowd mercy exists in solo only. Live scores are capped by the clock. `engine.js`, `quartet.js` |
| Teaching | A 38-second warm-up introduces one technique at a time. Hints appear before the first use of each technique and after repeated misses. `lesson.js`, `main.js` (`teach`) |
| Mastery | Deterministic charts, Perfect/Great/Good windows, four difficulties, directional bowing, R to retry, personal bests and an explanation after a failed run. |
| Reward | Multiplier to ×4, Crescendo, five stars per chart, ranks and unlockable soloists. `records.js` |
| Everyone can play | Zeroable shake and flash, reduced-motion default, Quick bow, automatic vibrato, no-fail, timing offset, note speed, full rebinding, a shape per string and arrows for bow direction. No speech to caption; key sounds have on-screen words. |

Skipped on purpose: hit stop and slow motion (they break the beat), adaptive difficulty, slower playback (pre-rendered tracks).

**Try:** the warm-up with True bow, then Daybreak on the Quay on Medium. If finger and bow feel too strict together, raise `bowBufferSec`. If hits feel late, check Timing offset before widening `goodSec`. If sustains drop too easily, raise `releaseGraceSec`.
