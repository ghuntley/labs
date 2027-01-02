# Howling Dark · feel review

**Feeling:** Live inside a tragic, fully voiced memoir, where words carry weight and, when talk fails, the blade answers at once.

Numbers live in `games/howling-dark/js/tuning.js` (`T`, `FOES`), switches in `FEEL`. `tests/howling-dark/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 180 ms action buffer (480 ms for the stunner, arts and follow-ups to an art), cleared on pause, dialogue and death. Presses during hit stop are kept. 0.5 m reach padding, 280 ms parry window, 0.8 s mercy, hazards hit inside 85–92% of their marking, magnetic pickups. Guides wait for stragglers. `sim.js` `stepFight`, `collect`, `stepRun` |
| Movement | Present. 90 ms to full speed, 70 ms to stop, doubled turning, a dodge roll with invulnerability. Checked at 30, 60 and 144 Hz. `sim.js` `move`, `tryRoll` |
| Response | Present. Fixed 60 Hz step, 80 ms strike lead, cancels at 60% of a swing, dodge and parry interrupt strikes, refusal sound, dynamic resolution. Holding strike for 0.55 s gathers a heavy blow. `sim.js` `strike`, `main.js` `adapt` |
| Impact | Present. 55–120 ms hit stop, knockback, flinch and flash, directional sparks, blade trails, trauma shake, slow motion on the last kill, a finishing blow on weakened, open foes. `sim.js` `land`, `view.js` `handle` |
| Animation | Present. Motion capture blended by speed, cross-fades, strikes retimed to land on the hit frame, recovery clips, head look, jaw driven by the voice, body language chosen by each line's emotion, scripted stances and gestures, procedural legs on Calvert. `gfx/actors.js`, `gfx/rigs.js`, `cast.js` `BEARING`, `STANCE`, `GESTURE` |
| Camera | Present. Damped follow, auto-follow after 1.2 s, framing of the nearest foe, collision with walls, wider lens at speed, framed dialogue shots with a clear line of sight and shallow focus, easing to deep focus in play. `view.js` `camera`, `talkShot` |
| Sound | Present. Every line voiced and directed. A cue per verb with pitch jitter, rising pickup tones in the score's key, warnings before strikes, battle music on engagement, ducking under speech. `audio.js` |
| Fair fights | Present. 0.6–1.2 s wind-ups with ground telegraphs and edge markers, three melee and two ranged attackers at most (one when hurt), the first shots miss, a shield absorbs gunfire, no one-hit kills from health. Gunners, flankers, armoured brutes, swarming nahute and duellists each ask a different question. `sim.js` `stepFoe`, `hurt`, `tuning.js` `FOES` |
| Teaching | Present. The first fight has two foes. Device-specific hints, shorter on repeats, a hint the first time a guard holds, armour appears or resolve fills, and a nudge after 40 s idle. Puzzles offer help after three mistakes. `hud.js` `hintFor`, `trials.js` |
| Mastery | Present. Parries open ripostes, perfect dodges heal and slow foes, perfect focus (70 ms inside a 200 ms window), flawless bonus, three difficulties, named cause of death, one-press retry at the same objective. Failure eases damage by up to 30%. The endless Pit keeps a best score. `arena.js` |
| Reward | Present. Choices build Mercy, Guile and Valor, which change health, timing and damage and unlock further answers. Renown buys one of fifteen talents per rank. Resolve fuels one of three arts, including five seconds of slowed time. Rolling score, optional memories, shared resolve. `rpg.js`, `sheet.js`, `campaign.js` |
| Interface | Present. One press to continue, lagging health bar, edge markers, boss bar, auto-pause when hidden, skippable dialogue and objectives. All text keeps to the edges. Progress saves at every objective and down to the spoken line. `hud.js`, `main.js` `save` |
| Everyone can play | Present. Shake, flash and camera motion to zero, vibration toggle, rebinding, text size, subtitles, separate voice volume, manual or automatic dialogue, touch and gamepad. Telegraphs pair colour with **!**, **!!** and **✕**. Trials of the hand ease after a few seconds of struggle. |
| Skipped | Jumping, coyote time and ledge rules: there is no platforming. Hard failure in debates, puzzles and focus moments: the story should never bar the way. |

**Try:** In chapter 5, chain three strikes and parry an amber cut. If parries feel strict, raise `parryWindowS`; if hits feel light, raise `hitStopMs`. In chapter 17's duel, `parryStunS` sets how long a riposte stays open and `chargeS` how long a heavy blow gathers. In the Pit, `resolveHit` and `resolveParry` set how often an art comes round. `lineGapS` sets the breath between spoken lines.
