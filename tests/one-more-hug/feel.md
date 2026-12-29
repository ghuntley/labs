# One More Hug · hand checks

**Feeling:** Dad is barely awake, the nursery is getting louder, and for one long squeeze everything else can wait.

Five priorities: answer each press on its own audio timestamp, catch a fumbled pat or grip, keep the hand and quilt in time, make the next star readable at full tempo, and let the hug and hush interrupt even the busiest arrangement. The fixed shot, one-button controls, first 20 stars and “Dad?” stay. No travel, combat, camera chase, hit stop or vibration: none of those should interrupt the pulse.

Evidence relative to `games/one-more-hug/js/`:

| Area | Review | Evidence |
| --- | --- | --- |
| Forgiveness | Present: first-beat bonus, early buffer, late grace, re-grip, shared Good. Neighbouring windows split at the midpoint. | `night.js:31–44,56–90,91–130` |
| Movement | Present: instant pats fit the gap; exponential ease for the hug and quilt. Locomotion not suitable. | `night.js:75–82,132–151`, `family.js:163–185` |
| Response | Present: captured pointers and keyboard sample the same transport as rendering. Absolute deadlines replace frame accumulation; no physics to step. | `main.js:205–235,275–290`, `audio.js:35–83` |
| Impact | Present: ring compression, early/late words, stars, hearts and rate-limited local glow. No hit stop. | `view.js:10–65,129–166,206–219` |
| Animation | Present: breathing, rub, gaze, lift, squash, tail, feet, nuzzle and facepalm. Key poses follow the score. | `family.js:81,111,163`, `songs.js:71–83` |
| Camera | Present: fixed safe-area nursery monitor, optional shake. Follow camera not suitable. | `view.js:84–114,165–168` |
| Sound | Present: count-in, five original hooks, tempo changes, layered percussion, held-chord break, modulation, stutters, hush. Cloth, kiss and in-key streak sounds answer immediately. | `songs.js:3–28,93–142`, `audio.js:69–168` |
| Fair play | Present: identical chart on replay, no loss of control on miss. No gifts from initial snapshots, old retries or shared stars. | `songs.js:30–83`, `live.js:3–32` |
| Teaching | Present: easy opener, beat marks, approaching stars, linked hearts, changing verb and optional guide. | `view.js:10–65`, `night.js:44–55`, `main.js:240–272` |
| Mastery | Present: four timing profiles, ×4 ceiling, letter grades, personal bests and instant Replay/R. | `tuning.js:1–15`, `night.js:5–43`, `main.js:122–166` |
| Reward | Present: quilt advances by earned tucks, stillness bonus, next night at 60% unmultiplied accuracy. Independent bests per night and difficulty, no public ranking. | `night.js:56–81`, `progress.js:14–56` |
| Interface | Present: one play surface; safe pause on app switch; quick setlist, next and replay. | `main.js:93–202,287–301`, `../index.html` |
| Everyone can play | Partial: tap toggle, 70% tempo, mute, shape and text cues, independent shake/flash to zero, reduced motion. Fixed alternate keys, no key editor. | `main.js:13–58,205–272`, `../index.html` |
| Making it good | Present: cached background, adaptive foreground resolution, 30/60/144 Hz and gesture tests. Browser emulation does not measure phone latency. | `view.js:84–128`, `tests/one-more-hug/` in repo root |

## Try by hand

1. Play Moonlit Lullaby with and without sound. Tap just before the ring, then right in the middle. Compare against Expert; tune `bufferSec`, `greatSec` or `perfectSec` one at a time in `tuning.js`.
2. Slide off the lane during a hug, briefly lift, grab again and release on the second heart. Try the two-tap option. Tune `regripSec` if needed.
3. Use two devices on different nights. Centre a star on one and miss the next pat on the other. Look for **Shared star!**, no bounce-back, and continued gifts past star 20.
4. Try Bedtime Bedlam with 70% tempo, pause during the build, switch back to full speed and resume. Check that the music, ring and hand agree through the lift. Try the last tucks on mute; adjust `leadSec` if they are hard to read.
5. Keep still, then try tapping during the hush. Check the breakdown, play the newly opened night and reload. Switch difficulty: unlocks travel, personal bests stay separate. Local-only keys: `one-more-hug.setlist-v1`, `one-more-hug.settings-v1` and the opener’s `one-more-hug.best-v1`.
