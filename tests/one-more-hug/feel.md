# One More Hug · hand checks

**Feeling:** you can barely keep your eyes open, but when those little arms reach up you’re wide awake.

The five priorities are a next-frame pat, a forgiving beat, a hug you actually hold, a quilt that follows your hand and a few seconds where doing nothing is exactly right. The shot stays put. Missing a note never costs the chance to hug the cub. No combat, travel, camera chase, hit stop, vibration or music: they would get in the way of the small gestures.

Evidence relative to `games/one-more-hug/js/`:

| Area | Present / limits | Evidence |
| --- | --- | --- |
| Forgiveness | First-beat bonus, early buffer, late grace, re-grip, a shared star on missed pats and tucks | `night.js:21–26,38–56,63–99` |
| Movement | Instant arm action, eased embrace and blanket pull; no locomotion | `night.js:101–118`, `family.js:163–235` |
| Response | Captured pointers and keyboard edges, capped 120 Hz simulation, lane interpolated between ticks | `main.js:141–174,203–220`, `view.js:11–53` |
| Impact | Local glow, directional hearts/stars, little ring compression, gesture-specific feedback | `view.js:110–194` |
| Animation | Breathing, rub, head turns, lift and squash, tail, feet and facepalm | `family.js:81,111,163` |
| Camera | Fixed nursery monitor, safe-area framing; shake is optional | `view.js:71–98,131` |
| Sound | Cloth, taps, warning tick, squeak, kiss, pitch variation and streak lift | `audio.js:17–58` |
| Fair play | Visible cues, identical score chart, no loss of control on miss, only new peer Perfects can help | `night.js:3,38`, `live.js:9` |
| Teaching | Slow opening, moving stars, distinct linked hearts, dynamic verb and optional guide | `view.js:11`, `night.js:27`, `main.js:176–200` |
| Mastery | Broad catches, narrow Perfect, immediate R or Play again, no waiting for the network | `tuning.js:3–18`, `main.js:105–120,158–174` |
| Reward | Quilt advances by sixths, nuzzle, eye glint after the quiet bonus, local best | `family.js:163`, `night.js:38,101`, `main.js:113` |
| Interface | One play surface; pause on app switch; menus outside pointer capture | `main.js:122,141,222`, `../index.html` |
| Everyone can play | Tap toggle, slower tempo, mute, visual cues, independent shake/flash to zero, reduced motion. Fixed alternate keys, no key editor. | `main.js:17–50,176`, `../index.html` |
| Making it good | Cached room, adaptive foreground resolution, 30/60/144 Hz tests and touch tests. Desktop browser emulation doesn’t measure a real phone’s latency. | `view.js:71–109`, `tests/one-more-hug/` in repo root |

## Try by hand

1. Press a little before the first star and lift immediately. Compare an early pat to a centred one. Tune `bufferSec`, `lateGraceSec` and `perfectSec` one at a time in `tuning.js`.
2. Start a hug, slide off the lane, lift briefly and grab again. Change `regripSec` if it breaks too readily. Try again with the two-tap option.
3. Play on two devices: centre a star on one and miss the next pat on the other. Watch for **Shared star!** and check that it doesn’t bounce back.
4. After the final tuck, take your hands off. Compare the last pose with the first. Try a tap during the hush instead, then retry with reduced motion and sound off.
