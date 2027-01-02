# Dark City · feel review

**Feeling:** Alone and nameless in a city that rebuilds itself around you every midnight, learning that your own will can bend it back.

Numbers live in `games/dark-city/js/core/feel.js` (`F`, also reachable live as `DC.F`). `tests/dark-city/core.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 120 ms coyote time, 130 ms jump buffer and 0.7 m ledge catch on the roofs; 220 ms strike buffer; generous reach and a wide tuning cone; a shaped building settles onto its goal; 1 s of mercy after a hit and halved damage near the end; steering assist in vehicles; a fall returns you to safety. `core/actor.js`, `core/tuner.js`, `core/action.js`, `core/play.js` |
| Movement | Present. 120 ms to full speed, 90 ms to stop, quicker turns, jump defined by height and time with a faster fall, step-up, riders carried by moving buildings, a short dodge. `core/actor.js` |
| Response | Present. Fixed 60 Hz step, shaped stick, dynamic resolution, one contextual Tune button across the whole game. `app/main.js`, `app/input.js`, `core/tuner.js` |
| Impact | Present. 80 ms hit stop (150 ms on a defeat), trauma shake, knockback, debris, slow motion on the decisive blow, vibration. `core/game.js`, `core/action.js`, `view/stage.js` |
| Animation | Present. Eased machinery with a grinding settle, blended locomotion, gestures and expressions chosen by each line's mood, head tracking, lips driven by the recording. `core/util.js`, `js/cast/`, `core/lips.js` |
| Camera | Present. Damped follow with a stance per kind of play that leans toward the goal ahead and gives way once the player tilts the view, quick pull-in and slow release at walls, drift behind movement, wider lens when running and tighter while tuning, framing that turns toward a held building, authored and automatic coverage in conversation that holds through short pauses and the closing fade. `view/camera.js` |
| Sound | Present. Every line voiced and directed, music ducking under speech, a moving city that is heard, a hum that follows strain, an adaptive score. `js/audio/`, `view/stage.js` `sound` |
| Fair fights | Present. 0.75 s wind-up before a blow and 1.1 s before a cast, one attacker at a time, 1.5 s grace at the start, telegraphed waves in the duel, suspicion that builds in stealth. `core/action.js`, `core/play.js` |
| Teaching | Present. Tuning grows over four acts from reflex to mastery. Device-specific hints, shorter on repeats, and a nudge after 40 s. `app/hud.js` `hintFor` |
| Mastery | Present. A building that catches can be heaved free, surges of the machines and of a rival will can be countered, Mr. Book's guard breaks under his own missiles, blows struck into an attack land harder, timed wards turn blows back, perfect beats score more. Holding on always works too. Each failure eases the next try by 15%, up to 45%, and any step can be skipped. |
| Reward | Present. Rolling score, hidden memories, notebook entries, choices that colour the ending, shared will. |
| Interface | Present. One press to continue, lagging health bar, edge markers, auto-pause when hidden. All words keep to the edges; long lines are paged in step with the voice. `app/hud.js`, `core/subs.js` |
| Everyone can play | Present. Subtitles, captions for sounds, separate volumes, text size, shake, flash and distortion to zero, vibration toggle, press-once tuning, holding in place of button mashing, rebinding, touch and gamepad, Story mode with guided shaping. |
| Skipped | Wall jumps, grid rules, muzzle flashes and combo chains: they fight a noir mystery. |

**Try:** In chapter 21, reshape a roof. `shapeMinSec` and `shapeMaxSec` set its weight, `snagSec` how long it catches and `shapeTolM` how close is close enough. In chapter 7, `foeWindupSec` sets how much warning a blow gives and `parryWindowMs` the window for turning it. In chapter 13, `opposeHoldMul` sets how long resistance takes and `surgeSec` the window for a counter. In chapter 28, `duelGapSec` sets the pace of the duel, `duelBreakSec` the strength of the guard and `clashPace` the length of a clash.
