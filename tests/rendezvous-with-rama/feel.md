# Rendezvous with Rama · feel review

**Feeling:** Stand small inside something vast and indifferent, and learn its rules with your own body.

Numbers live in `games/rendezvous-with-rama/js/tuning.js` (`T`), switches in `FEEL`. `tests/rendezvous-with-rama/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 180 ms action buffer, 110 ms coyote time and 130 ms jump buffer, cleared on pause, held speech and failure. Wide reach, generous flight gates, a wider cone for moving subjects, and tracking progress that drains slowly. `sim.js` `step`, `modes/walk.js`, `modes/scan.js` |
| Movement | Present. 100 ms to full speed, 80 ms to stop, doubled turning, 0.45 m step-up. Jumps follow true spin gravity with Coriolis drift. Ice slides and sponge drags. Raft, sky-bike and ships carry momentum. Checked at 30, 60 and 144 Hz. `modes/walk.js`, `world.js` |
| Response | Present. Fixed 60 Hz step, round dead zone with a curve, newest direction wins, refusal sound and shake on wrong steps, a governor that lowers resolution and then quality. `input.js`, `quality.js` |
| Impact | Present. Trauma shake, 70 ms stop on a stumble, slow motion for the lightning and the wave, layered sound, light and vibration on story events. `main.js` `onEvents`, `view.js` `cue` |
| Animation | Present. Motion capture blended by speed, cross-fades, speakers turn to face you, craft bank into turns, wings flex, biots walk on procedural legs. `gfx/people.js`, `gfx/actors.js` |
| Camera | Present. Damped chase cameras, wider lens at speed, framed dialogue shots, a telescope that closes in by itself, levels the horizon and stays on its subject while it is described, a wider view on tall screens. `view.js` |
| Sound | Present. A cue per verb with pitch jitter, rising notes for gates, gust warnings, wind and engine beds, nine orchestral loops, and a 6 dB duck under every voiced line. `audio.js` |
| Fair fights | No combat. Hazards warn first: terraces, gusts 1.2 s ahead, descent speed, hull heat, the wave. Gentle aim help for sticks and touch only. |
| Teaching | Present. A device-specific hint for each kind of scene, shorter on repeats, and a nudge after 25 s without progress. Trial runs come before the long crossing and the long flight. `hud.js` `hintFor` |
| Mastery | Partly. Bonuses for clean work, optional gates, named causes of failure, one-press retry. Each failure widens margins by 15%, up to three times, and any scene can be skipped. |
| Reward | Present. Rolling score, popups, optional discoveries, insight for first answers, chapter notes, a shared chart. `hud.js` |
| Interface | Present. Every word sits in an edge dock, with layouts for tall, short and wide screens and subtitles paged to fit. One press to continue, autosave every 5 s and after each objective, edge markers, gauges, auto-pause when hidden, a log of everything said. `main.js`, `hud.js` |
| Everyone can play | Present. Shake, flash, camera motion and depth of field to zero, vibration toggle, rebinding, subtitles with text size, separate voice volume, assist, game speed to 50%, touch and gamepad, shape as well as colour on markers. |
| Skipped | Combat patterns, dashes, faster falling and apex hang: there is no fighting, and long floaty jumps are the point of spin gravity. |

**Try:** Walk across the southern chequerboard and jump. `accelS` and `jumpSpeedMs` set how it answers. Slide down Stairway Alpha; `stairDrift` sets how hard the spin pulls. Fly Dragonfly south; `flyTurnRadS` sets steering and `paceMin` how far journeys slow while the story catches up.
