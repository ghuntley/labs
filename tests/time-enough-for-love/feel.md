# Time Enough for Love · feel review

**Feeling:** Be the oldest rascal alive, talking your way out of giving a straight answer and reliving the best roads you ever travelled.

Numbers live in `games/time-enough-for-love/js/tuning.js` (`T`), switches in `FEEL`. `tests/time-enough-for-love/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 240 ms rhythm window, 180 ms strike buffer cleared on pause and dialogue, 120 ms grace at the lip of a gully, 500 ms grace under a flare, 70% hurtboxes, magnetic water casks, 1.2 s mercy, generous flight rings. Task windows widen after misses. `journey.js` `rhythm`, `modes.js` |
| Movement | Present. 100 ms to full walking speed, 70 ms to stop, doubled turning. The wagon is deliberately heavy and answers each call to the team with a surge. Letting go follows the road. Checked at several frame rates. `modes.js` `walk`, `journey.js` `steerOn` |
| Response | Present. Fixed 60 Hz step, 80 ms strike lead, cancels at 60% of a swing, a refusal sound, dynamic resolution. `main.js` `adapt` |
| Impact | Present. Dust on each surge and knock, 70–140 ms hit stop, knockback, flinch, trauma shake, slow motion on a perfect dodge and the last blow. `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, hand-built poses for driving, crawling, lounging and work, a procedural gait for four- and six-legged animals, lip sync driven by the voice, expressions per emotion, heads turning to the speaker. `gfx/actors.js`, `gfx/beasts.js` |
| Camera | Present. Damped follow, auto-follow after 1.2 s, collision with walls and buildings, foliage dissolving between lens and player, wider lens and roll at speed. In a chase the camera pulls back so the pursuer stays in view. Dialogue shots look for a clear line and slide aside for panels. `view.js` `frame`, `talkShot` |
| Sound | Present. A cue per verb with pitch variation, warnings before lopers, flares and shells, animal calls, eleven original music loops ducked under the voiced lines. `audio.js` |
| Fair fights | Present. 1.8 s warning before lopers and shells, 1.4 s before a flare, 750 ms wind-ups with ground telegraphs, one attacker at a time, the first hazard misses, no one-hit loss from above 30%. `journey.js` `hurt`, `modes.js` `Duel` |
| Teaching | Present. Device-specific hint when each activity starts and again after 25 s without progress. Temperament and a read of the other person are shown in conversation. `hud.js` `hintFor` |
| Mastery | Partly. Rhythm chains, perfect timing, ring and gate streaks, flawless bonuses, three difficulties, a named cause of failure and one-press retry from a checkpoint. Failure eases damage by up to 40% and any activity can be passed by. |
| Reward | Present. Rolling score, popups, a count of wisdom withheld and leaked, insight for optional sights, notebook entries, chapter summaries, the shared campfire. |
| Interface | Present. One press to continue, lagging gauge, auto-pause when hidden, autosave every few seconds. All text is docked to the edges: titles and warnings on top, subtitles, hints and prompts below, answers and tasks in a corner. Only signs float in the world; their names and bearings sit in a list at the edge. Checked on phone, tablet and desktop sizes in `devices.mjs`. |
| Everyone can play | Present. Shake, flash and camera motion to zero, vibration toggle, rebinding, toggle for held actions, text size, subtitles, voice volume, touch and gamepad, Gentle difficulty where any press answers a sequence. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. Snappy acceleration in the wagon, because the weight of the team is the point. Timers on conversation, because the jokes want reading. |

**Try:** In "The dry crossing" (8.2), urge the team on in rhythm and hold against the lopers. `wagonMps` sets the weight of the wagon, `heaveWindowS` the leniency and `thirstPerS` the pressure. In "Star shells" (14.2), `flareGraceS` sets how kind the light is.
