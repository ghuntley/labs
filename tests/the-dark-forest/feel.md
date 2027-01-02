# The Dark Forest · feel review

**Feeling:** Scheme in the shadows of a silent universe, then hold your nerve inside a battle humanity cannot win.

Numbers live in `games/the-dark-forest/js/tuning.js` (`T`), switches in `FEEL`. `tests/the-dark-forest/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 180 ms buffer for actions, dodges and rolls, cleared on pause, held speech and failure. Wide reach, generous waymarks, a hurtbox smaller than the craft, one second of mercy after a hit, invulnerability mid-roll. Hazards on foot lengthen their warning after each miss and give way after three. `sim.js` `step`, `modes/walk.js`, `modes/fly.js` |
| Movement | Present. 120 ms to full speed, 90 ms to stop, doubled turning. A dodge on foot and a barrel roll in flight. Drift in weightlessness, cars and craft carry momentum, rough ground drags and soft verges steer back. Checked at 30, 60 and 144 Hz. `modes/walk.js`, `modes/drive.js`, `modes/fly.js` |
| Response | Present. Fixed 60 Hz step, round dead zone with a curve, newest direction wins, refusal sound on wrong steps and on a salvo still charging, a governor that lowers resolution and then quality. `input.js`, `quality.js` |
| Impact | Present. Trauma shake, 70 ms stop on a hit, slow motion for the first piercing and for narrow escapes, muzzle glow, tracers, layered explosions, wrecks left where they fell. `main.js` `onEvents`, `view.js`, `gfx/space.js` |
| Animation | Present. Motion capture blended by speed, lips driven by the voice, faces that follow the mood of a line, heads that turn to the speaker, craft banking into turns, an ant on six walking legs. `gfx/actors.js`, `view.js` |
| Camera | Present. Damped chase cameras that drift in behind a walker, wider lens at speed, framed dialogue shots with depth of field, a gaze that lingers on what was found, the subject swung clear of docked panels, the command field turned on tall screens. `view.js`, `gfx/space.js` |
| Sound | Present. A cue per verb with pitch jitter, rising notes for waymarks, a warning before every strike, engine and wind beds, eleven original loops, radio colouring and a 6 dB duck under every voiced line. `audio.js` |
| Fair fights | Present. The droplet's line shows 1.6 s ahead and never while survivors are coming aboard. Falling hazards glow for 1.3 s, incoming fire for 1.8 s. Hunters show their sight. Hulls mend out of combat. Gentle aim help for sticks and touch. `modes/fly.js` `dragon`, `modes/guard.js`, `modes/forest.js` |
| Teaching | Present. A device-specific hint for each kind of scene, shorter on repeats, a nudge after 25 s without progress, and a guided look for anyone who cannot find a subject. The swarm drill and the chase past Neptune come before the battle. `hud.js` `hintFor` |
| Mastery | Partly. Bonuses for clean work, waymark chains, evasions and swift rescues, named causes of failure, one-press retry. Each failure widens margins by 15%, up to three times, and any scene can be skipped. |
| Reward | Present. Rolling score, popups, optional discoveries, insight for first answers, narrated field notes, shared fleet readiness. `hud.js` |
| Interface | Present. Every word sits in an edge dock, with layouts for tall, short and wide screens and subtitles paged to fit. One press into the battle, autosave every 5 s and after each objective, edge markers, gauges, auto-pause when hidden, an archive of everything said. `main.js`, `hud.js` |
| Everyone can play | Present. Shake, flash, camera motion and depth of field to zero, vibration toggle, rebinding, subtitles with text size, separate voice volume, assist, game speed to 50%, touch and gamepad, shape as well as colour on markers. |
| Skipped | Jumping, coyote time, wall jumps and squash and stretch: there is no platforming and the look is realistic. Hidden help in ranked play: assisted and slowed runs are never published. |

**Try:** Fly out of the metal cloud in chapter 25. `flyTurnRadS` sets steering, `dragonWarnS` how long the droplet's line shows and `flyAssistRadS` how much the nose drifts toward the next mark. Hold the line in chapter 24; `guardConeRad` and `guardHeatPerS` set aim and heat. Cross the city in chapter 19; `hazardWarnS` and `dodgeMs` set the dodge.
