# Blindsight · feel review

**Feeling:** Watch the world through the cold, observant eyes of Siri Keeton, where every challenge is a tense piece of perception or survival that anyone can get through.

Numbers live in `games/blindsight/js/tuning.js` (`T`), switches in `FEEL`. `tests/blindsight/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for interacting, catching tells and firing, cleared on pause. Presses during hit stop are kept. 350 ms mercy outside the band, 130% gates, 70% hazards, 1.6 s mercy after a hit, wider reach for taps on touch. Bodies slide off the lips of passages. `sim.js` `stepWalk`, `engines.js`, `gut.js` `slide` |
| Movement | Present. 100 ms to full speed, 80 ms to stop, doubled turning. Weightless drift eases in and coasts out, with a limited boost. Checked at 30, 60 and 144 Hz. `sim.js` `drive`, `engines.js` `Dive` |
| Response | Present. Fixed 60 Hz step, one main action in every activity, refusal sound, shaped sticks, mouse aim read every step, dynamic resolution. `input.js`, `main.js` `adapt` |
| Impact | Present. 35–70 ms hit stop, trauma shake, muzzle glow, beams, bursts, vibration, larger blasts for story beats. `view.js` `handle`, `shot` |
| Animation | Present. Motion capture blended by speed, procedural scrambler arms, lip sync from the recorded voice, expressions that follow each line's mood, heads that turn to the speaker, banking in flight. `gfx/actors.js`, `view.js` `place` |
| Camera | Present. First person. The eye turns to whoever speaks, frames each challenge, shifts aside for docked panels, widens at speed and eases along the route on touch. `view.js` `camera` |
| Sound | Present. Every line voiced, music ducked under speech and listening games, a cue per verb, rising pitch for streaks, a tone that follows signal strength, Geiger clicks and heartbeat for danger, ambience per place, 12 loops. `audio.js` |
| Fair fights | Present. 7 s surge warnings, 0.7 s shove warnings, 4 s grace before hunters appear, a hold challenge waits for the first press, steering and aim help on touch and gamepad. `engines.js` |
| Teaching | Present. A tip or device-specific hint before each challenge, shorter on repeats. The first read and the first descent are gentle. A route marker, a chart and a nudge after 30 s idle. `hud.js` `hintFor`, `main.js` `stepGuide` |
| Mastery | Partly. Perfect windows inside generous ones, flawless bonus, three difficulties, named cause of failure, retry in place. Each retry is 15% gentler and any challenge can be skipped. |
| Reward | Present. Rolling score, optional observations, archive files, crew composure and gear that carry between scenes, chapter results, shared consensus. `hud.js`, `main.js` |
| Interface | Present. One press to continue, all text docked at the edges, arrows toward off-screen goals, auto-pause when hidden, an archive that replays any line. `hud.js`, `main.js` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, shake, flash and camera motion to zero, vibration toggle, toggle instead of hold, rebinding, text size, shapes as well as colours, touch and gamepad, Observer difficulty. |
| Skipped | Keeping text away from the edges (the project asks for edge-docked text). Jumping, coyote time, combos, random loot and rubber banding. There is no platforming and the story sets the pace. |

**Try:** In the playground, catch Pag's tells and adjust `tellShowS`. In the first descent, `driftAccelPerS` sets how heavy the drift feels and `surgeWarnS` how much notice a surge gives. Hunting the comet's signal, `tuneRadius` sets how forgiving the lock is. At the emplacements, `guardRadius` and `guardCooldownS` shape the gunnery.
