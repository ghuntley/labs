# Feed · feel review

**Feeling:** Drift through a glossy, tempting future while the feed in your head keeps asking for your attention.

Numbers live in `games/feed/js/tuning.js` (`T`), switches in `FEEL`. `tests/feed/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 180 ms dash buffer and 270 ms launch buffer, cleared on pause; 120 ms grace after leaving the floor and 250 ms after touching a wall in low gravity; ±160 ms dance window; 6 m flight gates against a 2.5 m collision radius; blasts hurt inside 85% of their circle; generous tap reach for things in the feed; launches home in on the chosen friend; 1.3 s mercy after a hit. Trial windows widen after misses. `modes.js` `Bounce`, `Roam`, `Dance`, `pickAt`; `flight.js` |
| Movement | Present. 100 ms to full walking speed, 70 ms to stop, doubled turning. Upcars steer with damped velocity and bank into turns. Low gravity is deliberately floaty, with air control and one free push in mid-air. Checked at 30, 60 and 144 Hz. `modes.js` `walk`, `flight.js` |
| Response | Present. Fixed 60 Hz step, presses latched between frames, refusal sound, newest of two opposite keys wins, dynamic resolution and automatic quality. `input.js`, `main.js` `adapt` |
| Impact | Present. 70 ms hit stop and knockback on a slam, slow motion on the last one, sparks and a speed kick through gates, trauma shake and a glitch on collisions, confetti for purchases. `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, hand-built poses for sitting, lying, drifting and rowing, lip sync driven by the voice, expressions per emotion, heads turning to the speaker. `gfx/actors.js` |
| Camera | Present. Damped follow, auto-follow after 1.2 s, collision with walls and buildings, foliage dissolving between lens and player, a raised view over the maze, wider lens and roll at speed. Dialogue shots look for a clear line, avoid lamps behind heads and slide aside for panels. `view.js` `frame`, `talkShot`, `camera` |
| Sound | Present. A cue per verb with pitch variation and rising notes on streaks, wind, rain and engine beds, 19 original music loops ducked under the voices. Dance tracks lock to the beat. The feed's chatter gives way to the story. `audio.js` |
| Fair fights | Present. 1.5 s warning before crosswinds, 1.1 s ground telegraphs before blasts, 1.5 s head start in the chase, red marks on traffic ahead, the first hazard misses, no one-hit loss from above 30%. `flight.js`, `modes.js` `Mode.hurt` |
| Teaching | Present. Device-specific hint when each activity starts, again after 25 s without progress, and once when the first offer arrives. Each answer in conversation names its approach. `hud.js` `hintFor` |
| Mastery | Partly. Gate, slam and dance streaks, perfect timing, near misses, flawless bonuses, three difficulties, a named cause of failure and one-press retry from a checkpoint. Failure eases damage by up to 40% and any activity can be passed by. |
| Reward | Present. Rolling score, popups, perks for purchases, awareness for reading and exploring, notebook entries, episode summaries, the shared hype meter and trend. |
| Interface | Present. One press to continue, lagging shield bar, auto-pause when hidden, autosave every 3 s. All text is docked to the edges: titles and warnings on top, subtitles, hints and prompts below (above on an upright phone), offers, answers and trials in a corner or along the lower edge. Only signs float in the world. Checked on phone, tablet and desktop sizes in `devices.mjs`. |
| Everyone can play | Present. Shake, flash, camera motion and depth of field to zero, vibration toggle, rebinding, toggle for held actions, text size, subtitles, voice volume, voiced chatter on or off, touch and gamepad, tap a place to walk there. Easygoing difficulty steers gently, accepts any key in dances and patterns, and stays off the leaderboard. |
| Skipped | Platforming rules and faster falls: floating is the point of the Ricochet Lounge. Failing dances, swarms and the maze, because the story has to go on. A few scripted moments cannot be won, as in the novel. |

**Try:** In "Through the suburbs" (6.2), chain gates and boost. `flySteerResp` sets how quickly the upcar answers and `gateM` how forgiving the gates are. In "The Ricochet Lounge" (2.1), `gravMps2` sets the float and `slamM` the reach of a slam. `danceWindowS` sets the leniency of every dance and `adEveryS` how often the feed interrupts.
