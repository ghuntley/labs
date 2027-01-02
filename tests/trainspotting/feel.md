# Trainspotting · feel review

**Feeling:** fast, funny and then suddenly devastating. Kinetic handheld energy, freeze frames, and silence when it hurts.

Numbers live in `games/trainspotting/js/core/tuning.js` (`T`), `js/play/tuning.js` (`P`) and `js/play/fives-rules.js` (`F`). Try any single game with `?game=<name>`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 220 ms action buffer in every game, presses kept through hit stop, 110 ms grace on a late vault, narrower hurtbox in the chase, 1 s mercy. `director.js` `update`, `play/base.js`, `play/run.js` |
| Movement | Present. 100 ms to full speed, 80 ms to stop, doubled on reversal; vault height and time set directly; short bursts in dash, brawl and crossing. `core/body.js`, `play/run.js` |
| Response | Present. Fixed 60 Hz step, newest key wins, shaped stick, refusal sound, dynamic resolution. `app/input.js`, `app/main.js` `adapt` |
| Impact | Present. Hit stop scaled by blow, trauma shake, knockback, debris, slow motion on goals, perfect dodges and the last knockout. `play/brawl.js`, `play/football.js` |
| Animation | Present. Lean into turns, lip sync read from the recordings, moods on faces, eyes that follow speakers. `app/stage.js` `animate` |
| Camera | Present. Damped follow, look-ahead, wider lens at speed, raised arena framing indoors, automatic coverage in dialogue. `app/stage.js` `camera`, `play/base.js` `arena` |
| Sound | Present. A cue per verb, pitch jitter, rising streaks, ducking under voices, music that follows `g.intensity`. `audio/sound.js` |
| Fair fights | Present. 650 ms telegraphs with a filling ring, one or two attack tokens, delayed first attacks, a gentler last sliver of health, aim and pool assist. `play/brawl.js`, `play/aim.js` |
| Teaching | Present. One hint per game, the first chase obstacles introduce vaulting then dodging, late hints when idle. |
| Mastery | Present. Retry in under a second, a stated reason for each failure, perfect windows, near misses that pay. Brawlers raise their guard against mashing, an empty sprint winds you, and the pace of juggling follows the player. |
| Reward | Present. Chapter scores and bests. Moments about giving in to the habit score nothing and play no fanfare (`weight: 0`). |
| Interface | Present. One press to play, lagging meters, autosave each scene, all text at the edges. |
| Everyone can play | Present. Remapping, toggle run, sliders to zero for shake, flash and motion, assist, challenge speed, captions, patterns as well as colour on meters and beats. |

## What to try
- Chase: weave and vault for a full run. If vaults feel late, raise `chaseVaultWindowM`; if trips hurt too much, lower `chaseTripM`.
- Football: dribble and shoot. `F.keeperSave` and `fivesChargeSec` set how hard goals come.
- Brawl: dodge on the red ring. `brawlWindSec` is the warning; `brawlMagnetM` the lunge.
- Pool: `poolAssistRad` sets how forgiving the aim is.
- Sneak: `sneakSpotSec` is how long you can be seen.
