# The Forever War · feel review

**Feeling:** One ordinary soldier, heavier in powered armor than on foot, fighting through a war that outlasts everyone at home while the cast tells the story around you.

Priorities: movement and fire that answer at once, threats you can read and dodge, blows and blasts that land, dialogue that flows like an audiobook, and a quick way back after failure. Numbers live in `games/forever-war/js/tuning.js` (`T`) with switches in `T.on`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 130 ms jump buffer, 200 ms buffer for dodges and strikes, and a guard can cut a strike short after 100 ms. The player's hurt radius is 0.32 m, enemies get 0.35 m of padding and pickups reach 2.6 m. Mercy after a hit, and one blow cannot kill from above 35 health. `js/sim.js` `move`, `hurt`, `pick` |
| Movement | Present. 90 ms to full speed, 70 ms to stop, faster turns. Jumps are set by height and time, cut short on release and fall faster than they rise. Suits stride and leap further. Dodge is a 240 ms burst. Ice slides, mud drags, swimming follows the view. `js/sim.js` `move` |
| Response | Present. Fixed 60 Hz steps with capped catch-up. Taps shorter than a frame register, the newest direction wins, sticks are shaped, refusals make a sound. Dynamic resolution protects frame rate and recognises a 30 fps battery-saver cap. `js/input.js`, `js/main.js` `frame`, `adapt` |
| Impact | Present. Trauma shake, hit flash and flinch, hit markers, 60–100 ms hit stop on blade hits, brief slow motion on the last or largest kill, explosions with sparks, smoke and light, knockback on finishers. `js/view.js` `handle`, `js/gfx/fx.js`, `js/main.js` `event` |
| Animation | Present. Blended motion capture for people and suits, procedural gaits for creatures, recoil, talking gestures and mouths that follow the loudness of the spoken line, banking craft. `js/gfx/actors.js`, `js/stage.js` |
| Camera | Present. Frame-rate-safe over-the-shoulder camera that pulls in to aim, widens when sprinting and avoids walls. Dialogue cuts between speakers and keeps faces above the subtitles. Tall screens get a wider view. `js/view.js` `updateCamera`, `js/present.js` `frameLine` |
| Sound | Present. A cue for every verb with pitch jitter and panning, rising tones for streaks, warning tones before attacks, ambience per world, nine score cues, and music and effects ducking under voiced lines. `js/audio.js`, `js/synth.js`, `js/voice.js` |
| Fair fights | Present. 550–650 ms wind-up glows, longer for marksmen, ground rings under shells, the first two shots miss, at most three shooters and two brawlers at once and fewer when hurt, shooters out of view hold off for 2.5 s, waves pause 1.2 s and each fight starts with at least 85 health. Lancers, marksmen, heavies, drones and armored structures each ask something different. Duelists guard, counter repeated blows and leave an opening after attacking; the shark can only be hurt properly once it commits. `js/sim.js` `updateEnts`, `enemyFire`, `js/defs.js` |
| Teaching | Present. Device-specific hints appear when each verb first matters and again after 40 s without progress. Early fights use practice targets. `js/main.js` `teach` |
| Mastery | Present. Deterministic simulation, one-press retry, perfect dodges, parries, combos, gate streaks, three difficulties and the cause of every death. `js/sim.js`, `js/modes.js` |
| Reward | Present. Rolling debrief score, bonuses for clean play, pickups, choices that shift standing and bend later fights, defenses that pay off chapters later, shared resupply. `js/main.js` `debrief`, `chose` |
| Interface | Present. One press to continue, lagging health bar, heat arc on the reticle, off-screen and damage arrows, auto-pause when hidden and autosave down to the line. All text sits in docks along the edges; the world carries shapes only. `js/ui.js` |
| Everyone can play | Present. Key remapping, invert, sensitivity, tap instead of hold, aim assist, gentle aim tracking and auto-repeat on touch, gamepad, Story difficulty, any objective skippable, lighter resistance after each failure, sliders to zero for shake, flash and motion with reduced-motion defaults, subtitles, separate voice volume, text size and distinct marker shapes. `js/main.js` `buildOptions` |
| Making it good | Present. Timing edges tested, the whole campaign played by an autopilot, live tuning through `?debug`. `tests/forever-war/sim.test.mjs`, `story.test.mjs` |

Skipped: hang time, ledge catches and movement chains, which fight grounded infantry. Some fights cannot be won differently because the novel's outcome stands.

## Try by hand

- Start and stop walking. `accelS` and `stopS` set the weight; `suitSprintMps` sets how fast armor feels.
- Aim with the mouse or keys. `aimAssistDeg` and `hitPadM` set forgiveness; `laserHeatPerS` sets burst length.
- Duel Graubard. `parryS`, `duelRecoverS` and `riposteHits` set the rhythm of a blade fight. On a phone, `touchAssistDeg` and `touchTrackPerS` set how much aiming helps.
- If fights feel unfair, change `attackTokens`, `windupS` or `enemySpreadDeg`.
- If dialogue drags or rushes, change `voiceGapS`. If voices get buried, raise `voiceDuckMusic`.
- If the camera feels loose, raise `camFollowPerS`.
