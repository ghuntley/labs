# Eureka Rush · feel review

**Feeling:** Zip around a toy-box battlefield and feel brilliant: the right number, the right physics or the right line of code blows the problem apart.

Priorities, in order: instant movement and dash, answers that are quick to fire and never hit the wrong core, science powers with obvious cause and effect, readable threats that leave room to think, and mistakes that teach. Numbers live in `games/stem-action/js/tuning.js` (`T`) with switches in `F`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Dash, answer and power presses are buffered (180–220 ms) and cleared on pause and knockout. Hurtbox 0.42 m against a 0.6 m body; 1 s mercy; 100 ms grace after a dash; one hit can't drop a healthy rover. `game.js` `stepPlayer`, `stepActions`, `hurt` |
| Movement | Present. 70 ms to full speed, 60 ms to stop, doubled on reversal, a 170 ms dash that carries speed out. Ice and water change handling. `game.js` `stepPlayer` |
| Response | Present. Fixed 60 Hz step, newest key wins, round stick dead zone, a refusal sound for every rejected press, sticky targeting, dynamic resolution. `input.js`, `game.js` `stepLock`, `main.js` `govern` |
| Impact | Present. Hit stop scaled by event, trauma shake, hit flash, recoil, debris, shockwaves, slow motion on close dodges and finishes. `main.js` `onEvent`, `view.js` `handle` |
| Animation | Present. Lean, squash spring, hover bob, recoil, hopping mites, heavy footfalls, wind-up and stun poses. `view.js` `drawPlayer`, `drawFoes` |
| Camera | Present. Exponential follow, look-ahead, threat and boss framing, portrait framing, small FOV kick. `view.js` `drawCamera` |
| Sound | Present. A cue per verb, pitch variants, rising pickup notes, cues in the music's key, ducking, layered music that changes on the half bar, a boss theme. `synth.js`, `audio.js` |
| Fair fights | Present. Every attack is telegraphed (380 ms to 1.35 s), attack tokens, delayed first attacks, off-screen arrows, spawn markers. `world.js` `wind`, `stepFoe` |
| Teaching | Present. One idea per prompt, calm first waves, late hints, a field guide, and an explanation for each wrong answer. `main.js` `teach`, `math.js` `explainMiss` |
| Mastery | Present. Instant retry, the cause of each loss, three stars per stage, close-call dodges, limited charges per core. `main.js` `finish` |
| Reward | Present. Streak multiplier, magnetised pickups, rolling score, a choice of three upgrades between waves, ten seconds of Eureka, paint unlocks. `game.js`, `world.js` `charge` |
| Interface | Present. Two presses to play, lagging health bar, health under the rover, cooldowns on buttons, progress saved each stage. `hud.js`, `overlay.js` |
| Everyone can play | Present. Full remapping, letters and shapes beside every colour, sliders to zero, reduced-motion defaults, captions, larger text, optional manual fire, assists that keep stars. `main.js` `buildSettings` |
| Making it good | Present. Timing windows tested at their edges; every stage cleared by an autopilot. `tests/stem-action/sim.test.mjs` |

Skipped: jumping and platforming rules, hidden shortcuts, and random bonus loot, which the guide advises against for children.

## Try by hand

- Flick the stick or tap A and D. Change `accelSec` and `brakeSec` if the rover feels heavy or twitchy.
- Dash through a volley. `dashCooldownSec` and `dashGraceSec` set how often and how safely.
- Answer quickly across several cores. Raise `lockStickM` if the target switches too eagerly; lower `missLockSec` if mistakes sting.
- If waves crowd out thinking time, lower `fodderScale` or `attackTokens`.
- If Bit steals the show or feels useless, adjust `droneRegen`.
