# Cryptonomicon · feel review

**Feeling:** Live inside the whole novel, moving between the quiet click of a cipher coming apart and the noise of a firefight, without ever getting stuck.

Priorities: always knowing where to go next, puzzles that give way to persistence, readable fights, and one press to retry or skip. Numbers live in `games/cryptonomicon/core/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Roll, attack and special presses are buffered for 200 ms. Interaction reach has 0.6 m of grace, notes fly to the player, blasts hurt only inside 85% of the drawn ring, driving pickups are wider than obstacles. 600 ms mercy after a hit. Rhythm notes accept about 220 ms either side. Coyote time and jump patterns do not apply. `core/games/arena.js` `tick`, `js/explore.js` `inReach`, `core/games/drive.js` |
| Movement | Present. 100 ms to full speed, 80 ms to stop, doubled rate on reversal, eased turning, a fixed-length dodge roll, eased steering on courses. `core/games/arena.js` `walk`, `core/games/drive.js` `tick` |
| Response | Present. Fixed 60 Hz simulation with capped catch-up; presses on frames without a step are kept. Shaped sticks, newest key wins, a refusal sound for every rejected action. Dynamic resolution and automatic quality. `js/input.js`, `js/main.js` `step`, `js/gfx/quality.js` |
| Impact | Present. Trauma shake, hit flash and flinch, knockback, hit marker, 50–100 ms hit stop in melee, slow motion on the last kill, explosions with debris and smoke, a shake of the panel on a wrong answer. `js/arenaview.js` `event`, `js/desk.js` `event` |
| Animation | Present. Motion-captured locomotion blended by speed, upper-body aiming over running legs, cross-fades between states, heads and eyes that follow whoever is speaking, lips synced to each recorded line and faces that carry its mood, hair that trails movement, hands and feet placed on shovels, gold bars and handlebars, vehicles that lean. `js/gfx/actors.js`, `js/gfx/cast/face.js`, `js/driveview.js` |
| Camera | Present. Frame-rate-safe follow camera pulled in by walls and solid scenery, foliage thinned between camera and player, eased conversation framing that cuts to whoever is speaking and moves closer on charged lines, wider lens when sprinting or boosting, a skippable opening sweep. Depth of field stays faint in play, fainter in fights, and deepens for conversations. `js/world.js` `follow`, `js/gfx/render.js` `render`, `js/explore.js` `speak`, `js/gfx/materials.js` `CUT` |
| Sound | Present. A cue for every verb with pitch jitter, rising tones for streaks, panning by position, a detector tone that quickens near the target, ducking, ambience per place and eleven generated moods. A recorded cast voices every passage, each line directed for its feeling; music and ambience duck under speech and barks keep a nine-second gap. `js/synth.js`, `js/audio.js`, `js/voice.js`, `tests/cryptonomicon/voice/moods.py` |
| Fair fights | Present. 500–650 ms wind-up with a glow and a marker, also for threats off screen. At most two attackers, one when hurt. First shots miss. No single blow kills from above 30 health. Riflemen, rushers and heavies. Stealth shows sight cones and allows three mistakes. `core/games/arena.js` `tickFoes`, `hurt` |
| Teaching | Present. Each operation opens with a one-line brief and device-specific controls. The first operation is a forgiving drive. `js/main.js` `brief`, `controlsFor` |
| Mastery | Present. Seeded, deterministic operations, one-press retry, the cause of every loss, bonuses for near misses, dodges, perfect beats and spare budget. Every operation can be replayed from Operations. `core/mission.js`, `js/main.js` `endMission` |
| Reward | Present. Rolling score, up to three stars, collectible notes, intel charges, a sting for each win. `core/mission.js`, `js/main.js` |
| Interface | Present. One press to continue, waypoint and guide, lagging health bar, progress on every operation, auto-pause when hidden, progress saved at every step and the moment an operation is won, with a bookmark per chapter. Every title, prompt, tip, subtitle, page and card docks at an edge of the screen; markers in the world are shapes, and crate numbers are stencilled on the crates. `js/main.js` `hud`, `keepPlace`, `tests/cryptonomicon/devices.mjs` |
| Everyone can play | Present. Key remapping, keyboard look, toggle sprint and sneak, invert, sensitivity, Story difficulty, slower action, automatic walking, text size, optional typewriter, sliders to zero for shake, flash and motion with reduced-motion defaults, and for depth of field. Decoys differ in shape as well as colour. Any operation can be skipped. Voice volume, subtitles, replay of any line and a hands-free listening mode. Every action has a touch control, including reload, second wind and signalling. Voices decode through a bundled Opus decoder so Safari plays them too. `js/main.js` `buildOptions`, `tests/cryptonomicon/devices.mjs` |
| Making it good | Present. Timing edges and frame rates tested, every operation won by an autopilot on both difficulties, live tuning through `?debug`. `tests/cryptonomicon/games.test.mjs` |

## Try by hand

- Walk and stop. `accelS` and `stopS` set the weight; `camFollowPerS` sets how tightly the camera follows.
- Fight a wave. `aimAssistDeg` widens the aim cone; `attackTokens`, `foeWindupS` and `foeDamage` set the pressure.
- Sneak past a guard. `alertPerS` and `sightM` set how quickly you are seen.
- Steer a course with `steerMps` and `steerAccelPerS`.
- Listen to a scene. `voiceTurnS` sets the beat between speakers; `voiceDuck` sets how far the music drops.
- Look along a brick wall or a cobbled street. `reliefScale` sets the depth of surface relief; `dofPlayK` and `dofTalkK` set background blur; `volK` sets the haze in light beams.
- Watch a conversation. `talkMidM` and `talkCloseM` set how tightly speakers are framed; `lipGain` and `exprGain` set how much faces move.
