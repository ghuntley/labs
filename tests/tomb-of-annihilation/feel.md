# Tomb of Annihilation · feel review

**Feeling:** Lead a close-knit company through a dangerous jungle, where every roll matters and nobody is locked out of the story.

Numbers live in `games/tomb-of-annihilation/js/tuning.js` (`T`), switches in `FEEL`. `tests/tomb-of-annihilation/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for interacting, 0.5 m of slack before a prompt drops, generous tap areas on people and foes. In lane runs: 130 ms jump buffer, 110 ms grace for a late jump, 1.2 s mercy after a hit, 150% pickups and narrower hazards. 170 ms rhythm window. `game.js` `stepWalk`, `trials.js` `Run`, `view.js` `cellAt` |
| Movement | Present. 120 ms to full speed, 90 ms to stop, jump built from height and time with a 1.5× faster fall, speed boosts, eased steering in flight. Checked at several frame rates. `game.js` `stepWalk`, `trials.js` |
| Response | Present. Fixed 60 Hz step, one press to attack walks into reach and strikes, refusals say why, shaped sticks, hold to repeat lane changes, dynamic resolution. `input.js`, `game.js` `plan`, `main.js` `adapt` |
| Impact | Present. 70 ms hit stop (130 ms on a critical), trauma shake, hit flash, knockback, directional sparks, scorch marks, slow motion on the last blow, vibration. `game.js` `play`, `view.js` `blow` |
| Animation | Present. Motion capture blended by speed, procedural creatures, lip sync from the recorded voice, expressions that follow each line's mood, heads that turn to the speaker, leaning in runs and flight, dust on landing. `gfx/actors.js`, `view.js` `place` |
| Camera | Present. Damped follow with look-ahead, a settling shot on first arrival, wider lens at speed, the whole battlefield framed in either orientation, dialogue shots chosen for a clear line of sight. `view.js` `camera`, `talkShot` |
| Sound | Present. Every line voiced, music ducked under speech, a cue per verb and spell, varied pitch, rising pitch for streaks, a warning before heavy blows, ambience and footsteps per place, 13 music loops that follow battle, camp and romance. `audio.js` |
| Fair fights | Present. Heavy blows mark the ground a turn ahead, one killing blow per hero leaves 1 health, misses earn a small bonus, each defeat weakens foes 12%, foes are budgeted to the party, rivals in the race stay near. `battle.js`, `trials.js` |
| Teaching | Present. Device-specific hints, a briefing before each challenge, a harmless first encounter, a named next goal that can be tapped, a nudge after 25 s idle, a puzzle hint after 20 s. `hud.js` `hintFor`, `game.js` `objective` |
| Mastery | Partly. Flanking and combos, an optional harder race, three difficulties, named cause of failure, retry in place. Each retry of a challenge is 15% gentler and any can be skipped. |
| Reward | Present. Levels unlock abilities, trust unlocks perks and a rally, treasures and gods grant powers, errands are tracked, earlier discoveries give an edge in later battles, shared hunt rewards. `rules.js`, `data.js` `LEADS`, `FOREWARNED` |
| Interface | Present. Odds on every check and attack, turn order, lagging health bars, undo for moves and puzzle steps, autosave, auto-pause when hidden, skippable dialogue, faster and automatic battles. All text is docked at the edges. `hud.js`, `main.js` |
| Everyone can play | Present. Subtitles, separate voice volume, shake, flash, camera motion and depth of field to zero, vibration toggle, toggle run, rebinding, text size, slower challenges, Story difficulty, shapes alongside colour, touch and gamepad. |
| Skipped | Floating damage numbers and name tags (the project asks for edge-docked text). Wall jumps, combos on the stick and attack tokens, since combat is turn-based. |

**Try:** In the first battle, click a foe and adjust `windupS` or `hitStopMs`. In the dinosaur race, `coyoteMs` and `laneRatePerS` set how forgiving jumps and lane changes feel. If lines follow each other too closely, raise `lineGapS`. If battles drag, lower `enemyHpScale`.
