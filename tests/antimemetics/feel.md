# Antimemetics · feel review

**Feeling:** Hold on to what you know while the world quietly takes it away, and answer before the moment passes.

Numbers live in `games/antimemetics/js/tuning.js` (`T`), switches in `FEEL`. `tests/antimemetics/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer on quick actions and shots, 220 ms on strikes, cleared on pause and between beats. Presses during hit stop are kept. 350 ms grace before a choice registers. 1.2 s mercy after a hit, 400 ms grace outside the balance band, 250 ms before being seen, 200 ms rhythm window, generous reach and click radius. `beats.js` |
| Movement | Present. 120 ms to walking pace, 90 ms to stop, checked at 30, 60 and 144 Hz. Click-to-move follows a path and hurries over long distances. `sim.js` `steer` |
| Response | Present. Fixed 60 Hz step, 120 ms strike lead, refusal sound with a reason, shaped sticks, dynamic resolution that recognises a 30 fps cap. `main.js` `frame`, `governor.js` |
| Impact | Present. 70–140 ms hit stop, trauma shake, flinch and flash, sparks, slow motion on a perfect action or a finishing blow. `view.js` `handle`, `doAct` |
| Animation | Present. Cross-faded clips, body language per emotion, heads turn to the speaker, jaws follow the voice, both hands close on a held gun, procedural creatures. `view.js` `updateActor`, `cast.js` `EMO` |
| Camera | Present. Establishing shots, over-the-shoulder, two-shot and close coverage that keeps to one side of the line and avoids walls, insert shots on clues, follow camera that frames foes and pulls in past furniture, wider lens at speed. `view.js` `direct`, `coverage`, `followCam` |
| Sound | Present. A cue for every verb with pitch jitter, rising tones for caught memories, warnings before strikes, footsteps per surface, ambience beds, twelve score loops that duck under voices. `audio.js` |
| Fair fights | Present. 850 ms wind-ups with a filling circle, one foe at a time, half damage on the first hit, strike magnetism, aim assist on touch and gamepad, gentle rubber banding in chases. `beats.js` `fight`, `flee` |
| Teaching | Present. A device-specific hint for each kind of play, shorter on repeats. A nudge after 25 s idle, and the keypad code after two misses. `hud.js` `hintFor` |
| Mastery | Partly. Perfect timing and dodges, first-try deductions, close calls, three difficulties, a named cause of failure and an automatic retry at the same moment. Failure eases pressure by up to 45%. |
| Reward | Present. Corner notices after choices, echoes in later chapters, earned answers, standing and particular decisions that change play, archive cards, a counted-up chapter summary. `campaign.js` `PERKS` and `FATES`, `hud.js` `toastFor` |
| Interface | Present. Words stay on the edges, crowded corners shed their least urgent items, marks in the world carry no text. Lagging health bar, rim arrows, autosave at every beat and on pause, auto-pause when hidden, skip for any conversation, moment or scene. `hud.js` |
| Everyone can play | Present. Choice clock doubled or off, quick actions performed automatically, one-button balance, Space for any string, subtitles and text size, shake, flash and camera motion to zero, vibration toggle, rebinding, touch and gamepad. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. Instant restarts and combo depth: this is a story first. |

**Try:** In Mahlo's office, let a choice run down. `choiceGraceS` guards against stray presses and each choice's seconds live in the script. On the hospital stairs, `foeWindS` sets how much warning a blow gives and `strikeBufferS` how forgiving chains are. In the archive, `factLifeS` sets how long a fact lasts unwritten.
