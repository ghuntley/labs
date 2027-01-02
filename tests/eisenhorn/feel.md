# Eisenhorn · feel review

**Feeling:** A grave, unhurried investigator who, when the case turns violent, strikes hard and at once, with forbidden power always one press away.

Numbers live in `games/eisenhorn/core/tuning.js` (`T`), comparison switches in `T.on`. `tests/eisenhorn/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 220 ms action buffer, cleared on pause and between scenes. 0.3 m hurt radius inside a 0.38 m body, 2.4 m reach for evidence, 500 ms mercy after a hit, 230 ms rite window. `core/sim.js` `press`, `hurt`; `core/mind.js` |
| Movement | Present. 90 ms to full speed, 70 ms to stop, doubled turning, a 300 ms dodge with 280 ms of invulnerability. Strikes cancel into dodges and the next strike. `core/sim.js` |
| Response | Present. Fixed 60 Hz step with capped catch-up, presses act in the same event, 80–130 ms strike leads, shaped stick, newest direction wins, hold to repeat in combat. A governor lowers resolution and then quality, and leaves a display capped at 30 fps alone. `js/input.js`, `js/gfx/quality.js` |
| Impact | Present. 45–95 ms hit stop, 90 ms on kills, knockback, 120 ms hit flash, sparks and scorch marks, trauma shake, slow motion on a perfect dodge. `core/sim.js`, `js/view.js` `handle`, `js/gfx/fx.js` |
| Animation | Present. Motion capture blended by speed, strikes retimed to the hit frame, cloth sway, head turns toward the speaker, gestures while a line is spoken and mouths that follow the voice. `js/gfx/actor.js` |
| Camera | Present. Damped follow with look-ahead, pulls back in combat and stands well back to keep a Titan in frame, wider lens at speed in vehicles, framed close-ups for dialogue with bystanders hidden. `js/view.js` |
| Sound | Present. A cue per verb with pitch jitter, ambience per place, an orchestral score whose battle layer follows intensity, ducking under speech and big hits, vibration on hits and kills. `js/cues.js`, `js/audio.js` |
| Fair fights | Present. Wind-ups of at least 450 ms with ground markings, three melee and three ranged attackers at most, 1.2 s grace before the first shot, distant foes hold fire, no one-hit kill from above a quarter health. Aim help and attack magnetism. `core/sim.js` |
| Teaching | Present. Device-specific hints the first time each kind of scene or danger appears, and a nudge after 25 s without finding evidence. `js/main.js` `teachStart` |
| Mastery | Present. Perfect dodges open a 1.5 s riposte, deflected bolts, perfect timing in interrogation and rites, three difficulties, a named cause of defeat and one-press retry. Repeated defeats ease the scene and offer a skip. |
| Reward | Present. Rolling score, a running tally of each chain of blows, hidden evidence worth double, doctrines after chapters, powers granted by the story, codex entries. `core/data.js`, `js/hud.js` |
| Interface | Present. All text stays in bands along the screen edges and the overlay draws only shapes; panels dock to an edge and the camera frames subjects in the space left over. One press to continue, lagging health bar, boss bar, edge markers, auto-pause when hidden, progress saved automatically at every step, line and clue, skippable dialogue and scenes. `js/hud.js`, `js/main.js` |
| Everyone can play | Present. Shake, flash and camera motion down to zero, vibration toggle, rebinding, toggle instead of hold, text size and speed, subtitles, sound captions, separate voice volume, touch and gamepad on phones, tablets and desktop, Story difficulty, symbols beside colours in interrogation. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. |

**Try:** In `?ch=x08` chain three strikes and dodge through a red marking. If combos drop, raise `bufferMs`; if blows feel light, raise `stopMs` in `T.combo`. If crowds overwhelm, lower `meleeTokens` or `foeDmg`. If spoken scenes drag, lower `voiceAdvanceMs`.
