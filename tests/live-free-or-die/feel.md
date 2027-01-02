# Live Free or Die · feel review

**Feeling:** Build an empire out of nothing inside a full-cast telling of the story, where deals, industry and battles all reward paying attention and anyone can reach the end.

Numbers live in `games/live-free-or-die/js/tuning.js` (`T`, `DIFFICULTY`). `tests/live-free-or-die/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for dodges and axe swings, cleared on pause and between missions. 350 ms grace off a seam, 160 ms timing window, 65% hurtbox, 180% pickups with tractor pull, 125% gates, 1 s mercy after a hit, one last stand at 5% hull. Spare beams and tugs are borrowed automatically. `sim/fly.js`, `sim/forge.js`, `sim/industry.js` `steal` |
| Movement | Present. Steering reaches 90% in about 230 ms, thrust eases in, a 450 ms dodge with safety, automatic levelling. Checked at 30 and 144 Hz. `sim/fly.js` `tick` |
| Response | Present. Fixed 60 Hz step, refusal sound and reason for every denied order, shaped sticks, hold-to-repeat when routing, dynamic resolution. `input.js`, `main.js` `adapt` |
| Impact | Present. 60–140 ms hit stop, slow motion on capital kills, recoil, trauma shake, vibration, chained explosions and debris, wood chips, rising streaks in negotiation. `story.js`, `scenes/*.js` `handle` |
| Camera | Present. Damped chase camera, wider lens and roll under boost, slow orbits behind dialogue, framing that keeps the subject in the part of the screen the panels leave free. `scenes/flight.js`, `view.js` `setFree` |
| Sound | Present. Every line voiced, music ducked under speech, a cue per verb, rising pitch for streaks, continuous engine and beam tones, signal beeps while searching, ambience per place, 11 orchestral loops. `audio.js` |
| Fair fights | Present. 900 ms charge before enemy fire, a first shot that misses, drones fire only from view, 1 s warning before gusts, 4 s before strikes, 6 s before raids. Odds of bluffs are shown. `sim/fly.js`, `sim/ops.js`, `sim/deal.js` |
| Teaching | Present. A briefing card with the goal, a tip and device-specific controls, hints that shorten on repeats, a nudge after 12 s idle, green marks for moves that suit the moment. The first mission is a gentle sorting task. `hud.js` `controlsFor`, `TIPS` |
| Mastery | Present. Perfect windows inside generous ones, near misses, momentum in deals, pushing past acceptable terms for a third star, three difficulties, a named cause for every failure, retry in place. Each retry is 12% gentler and any mission can be skipped. |
| Reward | Present. Stars per mission, rolling score, contracts, great works that change the system, a shared great work, personal best in the Open Frontier. |
| Interface | Present. One press to continue, all text docked at the edges, icons only in the world, arrows toward off-screen goals, trailing damage bars, undo and hints in puzzles, auto-pause when hidden, a log that replays any line, autosave to the line. `hud.js`, `main.js` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, shake, flash and camera motion to zero, vibration toggle, toggle instead of hold, rebinding, inverted flight, text size, touch and gamepad, Story difficulty, five quality levels. |
| Skipped | Keeping text away from the edges (the project asks for edge-docked text). Jumping, coyote time, combos, random loot and rubber banding. There is no platforming or melee, and the story sets the pace. |

**Try:** In chapter 11, fly up through the debris. If the tug feels sluggish, raise `flyTurnRespPerS`. Chopping firewood, adjust `chopWindowS`. Tracing a seam, `forgeTraceRadius` and `forgeGraceS` set the tolerance. If deals drag, raise `dealPushGain`. If lines follow each other too closely, raise `lineGapS`.
