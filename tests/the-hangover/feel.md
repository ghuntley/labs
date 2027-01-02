# The Hangover · hand checks

**Feeling:** waking up inside a disaster you caused, and laughing your way back through the evidence with friends who are no help at all.

Paths are relative to `games/the-hangover/js/`. Numbers live in `core/tuning.js` (`TUNE`) and `play/tuning.js` (`P`); `TUNE.feel` and `FEEL` switch the main patterns.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | A use pressed 200 ms early is kept. Timing presses get 80 ms of grace and each miss widens the next window. Generous reach for clues and photos, a second of grace after a bump, 0.8 s of mercy after a hit. `pressed`, `react` in `core/game.js`; `ease` in `play/kit.js` |
| Movement | Quick start and quicker stop on foot, stick dead zone and curve. Cars have weight, grip, a handbrake slide and gentle lane keeping. `steer` in `core/game.js`; `play/drive.js` |
| Response | Fixed 60 Hz step. Refusals buzz and say why. Using something meant for another friend hands control to them. Resolution adapts to frame time. |
| Impact | 90 ms hit stop, trauma shake, sparks, debris and broken glass, knockback. `impact` in `play/kit.js` |
| Animation | Faces follow each line's mood, mouths follow the recording, speakers look at each other and gesture. `say`, `talk` in `core/game.js`; `people/` |
| Camera | Frame-rate-safe follow that swings in behind the player, collision pull-in, wider lens at speed, framed coverage in conversation. `core/camera.js` |
| Sound | Positioned effects with variants and pitch jitter, footsteps by surface, engines by speed, reverb per place, a second score layer for intensity, ducking under dialogue. `sound/` |
| Fair fights | Attacks wind up for at least 0.55 s with a direction cue. One attacker at a time. Watchers take 1.3 s to notice you. Traffic always leaves a lane open. `play/action.js`, `play/drive.js` |
| Teaching | One-line hints at the start of each set piece, a late hint after 30 s, and a knack that points the way. |
| Mastery and reward | Perfect timing, near misses and combos score extra. Ranks and best scores per chapter, a case board, hidden photos from the lost night and three side modes. |
| Interface | One press to play or continue. Text stays at the edges, markers point off screen, the score rolls up, rhythm lanes differ by shape. `ui/hud.js`, `ui/overlay.js` |
| Everyone can play | Rebinding for keys and pad, hold instead of mash, toggle run, relaxed play, slower game speed, shake, flash and camera motion to zero, brightness, larger text, subtitles, sound captions, separate voice volume, and any scene can be skipped. |

Skipped on purpose: permadeath, harsh failure and realistic driving damage. Failure is a punchline, so most set pieces forgive and checkpoints sit at every scene.

**Try:** drive the cruiser down the Strip. If steering feels twitchy, lower `driveTurn`; if bumps pile up, raise `driveBumpGraceSec`. In the trunk ambush, raise `dodgeWindupSec` if dodges come too fast. If sneaking feels unfair, raise `sneakNoticeSec`. If walking indoors drags, raise `strollMps`.
