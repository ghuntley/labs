# Red Rising · feel review

**Feeling:** Rise from the mines by nerve, cunning and sudden, decisive violence.

Numbers live in `games/red-rising/js/tuning.js` (`T`), switches in `FEEL`. `tests/red-rising/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 180 ms buffer for strikes and jumps, cleared on pause and dialogue. A jump 120 ms late still clears a bar. Strikes pull toward a foe up to 5.5 m away. 70% hurtboxes, magnetic supplies, 1.2 s mercy on courses, 220 ms climbing window. Trial windows widen after misses. `journey.js` `collide`, `modes.js` `Fight.pick` |
| Movement | Present. 100 ms to full walking speed, 70 ms to stop, doubled turning. Long, floating jumps for Martian gravity that fall faster than they rise. Letting go follows the course. Checked at 30, 60 and 144 Hz. `modes.js` `walk`, `journey.js` `move` |
| Response | Present. Fixed 60 Hz step, 80 ms strike lead, cancels at 60% of a swing, dodges cancel anything, refusal sound, dynamic resolution. `main.js` `adapt` |
| Impact | Present. 60–140 ms hit stop, knockback, flinch, sparks, trauma shake, slow motion on a perfect dodge and the last blow. `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, hand-built poses for riding, climbing, falling, flying and fighting, galloping horses, lip sync driven by the voice, expressions per emotion, heads turning to the speaker. `gfx/actors.js`, `gfx/beasts.js` |
| Camera | Present. Damped follow, auto-follow after 1.2 s, framing of the nearest foe in a fight, collision with walls, foliage dissolving between lens and player, wider lens at speed. Dialogue shots look for a clear line and slide aside for panels. `view.js` `camera`, `talkShot` |
| Sound | Present. A cue per verb with pitch variation, warnings before gas, gusts and hazards, weather and drill beds, eleven original music loops ducked under the voiced lines. `audio.js` |
| Fair fights | Present. 700–1100 ms wind-ups with ground telegraphs, at most two attackers at once and one when health is low, 1.5 s warning before hazards, the first hazard misses, no one-hit loss from above 30%. `modes.js` `Fight` |
| Teaching | Present. Device-specific hint when each activity starts and again after 25 s without progress. The first obstacles on a course come singly. Temperament and bearing are shown in parley. `hud.js` `hintFor` |
| Mastery | Partly. Perfect dodges open counters, heavy blows break guards, vault and gate streaks, flawless bonuses, three difficulties, a named cause of failure and one-press retry from a checkpoint. Failure eases damage by up to 40% and any activity can be passed by. |
| Reward | Present. Rolling score, popups, insight for optional sights, codex entries, chapter summaries, the pack's shared morale. |
| Interface | Present. One press to continue, lagging health bar, auto-pause when hidden, autosave every few seconds. All text is docked to the edges: titles, warnings and a champion's health on top, subtitles, hints and prompts below (above on an upright phone), answers and trials in a corner. Only signs float in the world. Checked on phone, tablet and desktop sizes in `devices.mjs`. |
| Everyone can play | Present. Shake, flash and camera motion to zero, vibration toggle, rebinding, toggle for crouching, text size, subtitles, voice volume, touch and gamepad, Gentle difficulty where any press answers a dance. |
| Skipped | Ledge grabbing and wall jumps: courses are runs, not platforming. Winning the duel with Cassius in chapter 33, because the story turns on losing it. |

**Try:** In "The challenge" (31.1), dodge Pax's slam at the last moment and answer with a heavy blow. `perfectDodgeS` sets the leniency, `bossWindS` the warning and `bossHpK` the length of a duel. In "The clawDrill" (1.2), `heatPerS` sets how long you can push.
