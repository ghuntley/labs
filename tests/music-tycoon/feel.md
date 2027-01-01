# Chart Toppers: feel notes

**Feeling:** the warm, greedy thrill of hearing your own half-formed tune grow into a hit while the numbers climb.

All values live in `games/music-tycoon/js/tuning.js`. `T.feel` switches each trick on or off, and `window.__ct.T` can be edited live in the console.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Sparks accept taps 180 ms after they fade (`sparkGraceMs`, `Game.catchSpark`) and have a pickup radius 1.7× their size (`sparkHitScale`, `View.sparkAt`). A release can be scrapped for a partial refund. A small overdraft is allowed and bankruptcy offers a rescue (`Game.rescue`). |
| Movement | Not a movement game. Orbs rise, slow and curve into their counters (`View.update`, `View.draw`). |
| Response | Present. Sparks are caught on pointer down. The simulation runs on fixed pulses (`Game.advance`) and is checked at several frame rates in `sim.test.mjs`. Refused actions wobble, sound and explain themselves (`refuse`). Canvas resolution drops if frames run long. |
| Impact | Present. Star bursts on sparks, trauma shake and a brief flash on big moments, confetti scaled to the result (`celebrate`). Gold records and trophies stay on the studio wall. Hit stop is skipped because nothing collides. |
| Animation | Present. Springy squash on band members, blinking, eyes that follow the pointer, distinct poses for writing, playing, cheering, slumping and resting (`drawPerson`). New hires drop in. Rooms have moving lights and spinning gear (`animateRoom`). |
| Camera | Present. Frame-rate-safe easing, a slow push-in while recording, a pull-back reveal on moving studio, and framing that avoids the HUD and crops to the band on tall screens (`View.fit`). |
| Sound | Present. A sound per verb with pitch variation (`Audio.play1`), orb and spark notes in the key of the song (`Audio.note`), rising pitch on streaks, stems that join stage by stage (`SHAPES`), ducking under fanfares, and vibration on big wins when shake is on. |
| Fair fights | No combat. The debut can't flop (`debutFloor`), expectations follow your own output within limits (`parFor`), and a small boost after two flops is stated in the liner notes. Risky event choices show their odds. |
| Teaching | Present. The calendar waits for the first move, the New song button glows, each hint appears once at the moment it matters, idle hints arrive late (`hintIdleSec`), and systems unlock gradually through research. |
| Mastery | Present. Liner notes say why a release scored as it did (`notes`). The combo book and per-era chart show improvement. Albums, fusions and the Rock Opera raise the stakes. |
| Reward | Present. Nested goals from one spark to a sixty-year legacy, orbs that fly to counters, rolling numbers, staggered reviews, four sizes of celebration, Flow as a burst of power, and visible growth in rooms and band size. |
| Interface | Present. Two presses to play, 160 ms dialogs that accept input at once, the composer remembers the last draft, tiredness shows on the characters, autosave every 45 s and on every milestone, a goal reminder on return, skippable reviews and 2× and 4× speed. |
| Everyone can play | Present. Shape and icon on every orb, symbol and word on every fit and priority. Shake and flash sliders reach zero, flashes are limited in `View.flash`, reduced motion follows the system setting. Automatic sparks, larger text, kind critics. Every cue has a visual twin. Keys are fixed; every action is also a button. |

## Try by hand
- Tap a spark just as it fades and just beside it. Tune `sparkGraceMs` and `sparkHitScale`.
- If a single drags or rushes past, change `tickSec` or `stageTicks`.
- If Flow comes too rarely, raise `flowPerSpark` or shorten `sparkEverySec`.
- If reviews feel harsh or soft, move `parScale` and `scoreSpan`.
- If the reveal drags on the tenth release, lower `reviewStaggerMs`.
