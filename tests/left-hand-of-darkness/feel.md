# The Left Hand of Darkness · feel review

**Feeling:** Earn trust in a cold, beautiful world, one careful word and one hard mile at a time.

Numbers live in `games/left-hand-of-darkness/js/tuning.js` (`T`), switches in `FEEL`. `tests/left-hand-of-darkness/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 240 ms heave window, 180 ms strike buffer cleared on pause and dialogue, 120 ms grace at a crevasse lip, 70% hurtboxes, magnetic provisions, 1.2 s mercy, wide ski gates. Trial windows widen after misses. `journey.js` `rhythm`, `modes.js` |
| Movement | Present. 100 ms to full walking speed, 70 ms to stop, doubled turning. Hauling is deliberately heavy: a slow cruise that eases in and answers each heave with a surge. Letting go follows the road. Checked at 30, 60 and 144 Hz. `modes.js` `walk`, `journey.js` `steerOn` |
| Response | Present. Fixed 60 Hz step, 80 ms strike lead, cancels at 60% of a swing, refusal sound, dynamic resolution that also thins surface relief. `main.js` `adapt` |
| Impact | Present. Snow kicked up on each heave, 70–140 ms hit stop, knockback, flinch, trauma shake, slow motion on a perfect dodge and the last blow, a burst of fire and smoke where cinders land that thins near the camera and dims with flashes. `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, hand-built poses for hauling, skiing, rowing and sitting, knees and poles working on skis, hands held to the sledge bar and traces tied to the hips, lip sync driven by the voice, facial expressions and a gesture that opens with each line, heads turning to the speaker. `gfx/actors.js` |
| Camera | Present. Damped follow, auto-follow after 1.2 s, collision with walls and boulders, rocks and foliage dissolving between lens and player, wider lens at speed. Dialogue shots look for a clear line, avoid lamps behind heads and slide aside for panels. Depth of field is kept to dialogue (`dofClose`, `dofGroup`) so play stays sharp. `view.js` `frame`, `talkShot` |
| Sound | Present. A cue per verb with pitch variation, warnings before gusts and falling fire, weather beds, ten original music loops ducked under 848 voiced lines. `audio.js` |
| Fair fights | Present. 1.6 s warning before gusts, 1.5 s before cinders, 750 ms wind-ups with ground telegraphs, one attacker at a time, the first hazard misses, no one-hit loss from above 30%. `journey.js` `hurt`, `modes.js` `Duel` |
| Teaching | Present. Device-specific hint when each activity starts and again after 25 s without progress. Temperament and bearing are shown in parley. `hud.js` `hintFor` |
| Mastery | Partly. Rhythm chains, perfect timing, ski gate streaks, flawless bonuses, three difficulties, a named cause of failure and one-press retry from a checkpoint. Failure eases damage by up to 40% and any activity can be passed by. |
| Reward | Present. Rolling score, popups, insight for optional sights, field notes, chapter summaries, the shared hearth. |
| Interface | Present. One press to continue, lagging warmth bar, auto-pause when hidden, autosave every few seconds. All text is docked to the edges: titles and warnings on top, subtitles, hints and prompts below (above on an upright phone), answers along the lower edge with the question above them on an upright screen, trials in a corner and setbacks in a strip at the bottom. Only signs float in the world; their names and bearings sit in a list at the edge. Checked on phone, tablet and desktop sizes in `devices.mjs`. |
| Everyone can play | Present. Shake, flash and camera motion to zero, vibration toggle, rebinding, toggle for held actions, text size, subtitles, voice volume, touch and gamepad, Gentle difficulty where any press answers the web. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. Snappy acceleration while hauling, because the weight of the sledge is the point. |

**Try:** In "Across the Gobrin" (18.3), heave in rhythm and brace against a gust. `haulMps` sets the weight of the sledge, `heaveWindowS` the leniency and `coldPerS` the pressure. In "Over the abysses" (19.1), `crevGraceS` sets how kind the lip is.
