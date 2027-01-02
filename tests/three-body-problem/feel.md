# The Three-Body Problem · feel review

**Feeling:** Work out an impossible sky with your own hands, while the scale of what you find keeps growing.

Numbers live in `games/three-body-problem/js/tuning.js` (`T`), switches in `FEEL`. `tests/three-body-problem/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer on quick actions and catches, 100 ms on the zither, presses kept through hit stop and cleared on pause. 350 ms grace before a choice registers. 400–500 ms grace outside the balance band or off a tracked target. 1.2 s mercy between knocks on the road. A tap is enough to begin a held press or a photograph. `beats.js` |
| Movement | Present. 120 ms to walking pace, 90 ms to stop, checked at 30, 60 and 144 Hz. Click-to-move follows a path and hurries over long distances. `sim.js` `steer` |
| Response | Present. Fixed 60 Hz step, dials and the cue slow down near the answer for fine control, refusal sound with a reason, shaped sticks, dynamic resolution that recognises a 30 fps cap. `main.js` `frame`, `governor.js` |
| Impact | Present. 70–140 ms hit stop, trauma shake, edge pulses, sparks and rings on every catch and link, vibrating strings, slow motion on a perfect action. `view.js` `handle` |
| Animation | Present. Cross-faded clips, body language per emotion, heads turn to the speaker, jaws follow the voice, soldiers raise flags, Einstein plays the violin. `view.js` `updateActor`, `updateExtras`, `cast.js` `EMO` |
| Camera | Present. Establishing shots, over-the-shoulder, two-shot and close coverage that keeps to one side of the line and avoids walls, dedicated shots when the sky changes or something is revealed, instruments framed square on for any aspect ratio. `view.js` `direct`, `skyShot`, `frameShot` |
| Sound | Present. A cue for every verb with pitch jitter, rising tones through a chain, receiver hiss that clears as the signal is found, Morse tones, plucked strings, footsteps per surface, ambience beds, fourteen score loops that duck under voices. `audio.js` |
| Fair fights | Present, adapted. There is no melee. Two seconds' warning before the sky turns, the last fifth of strength drains slower, lights in flight drift toward the flyer and missed ones return, tracked targets wait for a slipped sight, aim assist on touch and gamepad. `beats.js` `trek`, `fly`, `track` |
| Teaching | Present. A device-specific hint for each kind of play, shorter on repeats. The first receiver lock needs one dial. The Morse digit is shown after two misses, the pool line is guided and help grows with each miss, the zither band widens. `hud.js` `hintFor` |
| Mastery | Partly. Perfect timing and tension, first-try deductions and pots, fittest orbits, close calls, three difficulties, a named cause of failure and an automatic retry at the same moment. Failure eases pressure by up to 45%. |
| Reward | Present. Corner notices after choices, echoes in later chapters, standing and particular decisions that change play, archive cards, a counted-up chapter summary. `campaign.js` `PERKS` and `FATES`, `hud.js` `toastFor` |
| Interface | Present. Words stay on the edges, crowded corners shed their least urgent items, marks in the world carry no text. Rim arrows, autosave at every beat and on pause, auto-pause when hidden, skip for any conversation, moment or scene. `hud.js` |
| Everyone can play | Present. Choice clock doubled or off, actions and instruments performed automatically, one-button balance, subtitles and text size, shake, flash and camera motion to zero, vibration toggle, rebinding, touch and gamepad. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. Combo depth and ranked ladders: this is a story first. |

**Try:** Crossing the plain with King Wen, `trekColdPerS` and `trekHotPerS` set how hard the sky bites. At the Red Coast receiver, `tuneBand` and `tuneLockS` set how exact and how patient a lock is. On the zither, `zitherBand` and `zitherSweepPerS` set the timing.
