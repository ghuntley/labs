# Jumper · feel review

**Feeling:** Be anywhere you can see or remember in an instant, inside a fully voiced telling of the story.

Numbers live in `games/jumper/js/tuning.js` (`T`), switches in `FEEL`. Open `?debug` and change `JUMPER.T` or `JUMPER.FEEL` while playing. `tests/jumper/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for jumps and for Act, cleared on pause, failure and between tasks. Aim snaps to the nearest ledge within 2.6 m and is pulled to goals within 2.2 m. Pickups and grabs reach 1.7–1.9 m. Teleporting works in midair, so there is no coyote timer to miss. A goal with no other way in can be reached without seeing it. `sim.js` `control`, `target`, `opens` |
| Movement | Present. 90 ms to full speed, 60 ms to stop, doubled turning, steps up to 0.45 m, half control in the air. Quick jumps chain. Checked at 30, 60 and 144 Hz. `sim.js` `move`, `blink` |
| Response | Present. Fixed 60 Hz step. A jump happens on the press itself. One button jumps toward the goal, clicks and taps aim exactly. Refusals say why. Shaped sticks, newest direction wins, dynamic resolution. `input.js`, `sim.js` `smart`, `main.js` `adapt` |
| Impact | Present. A body-shaped doorway, ripple, dust and a small lens kick on every jump. 70 ms hit stop, trauma shake, slow motion on escapes and the final catch, vibration. `view.js` `handle`, `gfx/door.js` |
| Animation | Present. Motion capture blended by speed, lip sync from the recorded voice, expressions that follow each line's mood, heads that turn to the speaker, poses for recall, grabbing, ducking and freefall. `gfx/actors.js`, `view.js` `animate` |
| Camera | Present. Damped follow with look-ahead, a quicker chase after a jump, framing of the next watcher or distant goal, two-shots in dialogue, wider framing on tall screens. `view.js` `camera` |
| Sound | Present. Every line voiced, music ducked under speech, a cue per verb, rising pitch on chains, warnings before attacks, ambience per place, 13 score loops. `audio.js` |
| Fair fights | Present. 1 s wind-ups, 0.8 s warning before a watcher turns, 2.5 s grace, at least 2.6 s to escape, two attackers at most, and jumping away breaks a chase. `tasks.js` `Escape`, `Sneak`, `Drop` |
| Teaching | Present. The first escapes cannot fail, the first recall is to a safe bed, and aiming is learned in Chapter 3. Device-specific hints shorten on repeats and return after 25 s idle. `sim.js` `canHop`, `hud.js` `hintFor` |
| Mastery | Partly. Perfect windows for escapes, reflexes, falls and unseen takedowns, reaction times shown in milliseconds, four difficulties, named cause of failure, retry in place after 1 s. Pressure eases 12% per failure after the second, and any task can be skipped. |
| Reward | Present. Rolling score, chain bonuses, journal notes, chapter tallies, shared focus surges. `hud.js`, `main.js` `showResult` |
| Interface | Present. One press to continue, progress saved at every turn, all text docked at the edges, arrows toward off-screen goals, visible sight cones, auto-pause when hidden. `hud.js`, `main.js` `keep` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, shake, flash and camera motion to zero, vibration toggle, toggle instead of hold, rebinding, text size, game speed, touch and gamepad, Story difficulty with no failing. Every task can be finished without a pointer. |
| Skipped | Keeping text away from the edges (the project asks for edge-docked text). Platforming jumps, variable jump height, wall jumps, squash and stretch, random loot and rubber banding. Davy teleports, and the story sets the pace. |

**Try:** In Chapter 12, climb the ridge. If one-button jumps go too far, lower `hopM`; if clicks miss ledges, raise `snapM`. Sneak past a watcher in Chapter 10 and adjust `sweepS` or `noticeS`. If recalling drags, lower `recallS`. If lines follow each other too closely, raise `lineGapS`.
