# Ready Player One · feel review

**Feeling:** Live inside the novel: listen to its cast, wander its worlds and win the Hunt with brisk, readable action combat.

Numbers live in `games/ready-player-one/core/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 130 ms jump buffer, 220 ms action buffer, 70% hurtbox, generous pickup and interaction reach, mercy window after hits. `core/sim.js` `hero`, `hurt` |
| Movement | Present. Jump derived from height and time, variable height, faster fall, apex hang, quick start and quicker stop, step-up and ground snap, dodge burst, recovery cancelling. `core/sim.js` `hero`, `act` |
| Response | Present. Fixed 60 Hz step with capped catch-up, shaped sticks, newest key wins, refusal sound and icon shake, dynamic resolution. `js/input.js`, `js/main.js` `frame`, `adapt` |
| Impact | Present. Hit stop scaled by weight, hit flash, knockback, directional sparks, trauma shake, slow motion on boss kills and perfect dodges. A shared light budget keeps barrages readable. `js/view.js` `handle`, `js/gfx/fx.js` `Pool.update` |
| Animation | Present. Blended motion capture, articulated creatures and machines, hands that meet in hugs and handshakes, flinches, blinking, glances, per-line expressions and lip sync driven by the recording. `js/gfx/rig.js` `face`, `js/voice.js` `mouth` |
| Camera | Present. Frame-rate-safe follow, collision pull-in, wider, offset framing for bosses that follows them unless the player steers, bodies between camera and hero fade, speed FOV, two-shots and close-ups in conversation that keep faces clear of the dialogue box. `js/view.js` `camera`, `frameTalk` |
| Sound | Present. A cue per verb, variants and pitch jitter, rising pickup pitch, panning, score that follows combat, ducking under voices. `js/cues.js`, `js/audio.js` |
| Fair fights | Present. 600 ms wind-ups, 1.2–1.5 s ground telegraphs, attack tokens, a missed first shot, aim assist, melee magnetism, softer last sliver of health, gentler foes after a death, foe health that keeps pace with new abilities. `core/sim.js` `think`, `tokens` |
| Teaching | Present. Gold marker and beam, device-specific hints when each verb first matters, a late hint after 60 s. `js/main.js` `hints` |
| Mastery | Present. Checkpoint before every fight, instant arcade retry, perfect dodges, three difficulties, the cause of each defeat. `core/game.js` `drain` |
| Reward | Present. Magnetised coins, rolling counters, tiered fanfares, pick-one-of-three perks, hidden pages, visible armour, a burst of giant power. `core/game.js`, `js/hud.js` |
| Interface | Present. One press to continue, lagging health bars, off-screen threat arrows, distinct marker shapes, all text docked at the edges, autosave on every step and every 15 s, skippable dialogue with a recap in the journal. `js/hud.js`, `js/ui.js` |
| Everyone can play | Present. Remapping, toggle sprint, subtitles with size control, game speed down to 50%, auto-walk, skippable objectives and arcade games, sliders to zero for shake, flash and motion. `js/main.js` `buildOptions` |
| Making it good | Present. Timing edges and step rates tested; an autopilot finishes all forty chapters and every arcade game. `tests/ready-player-one/*.test.mjs` |

## Try by hand

- Chain strikes. `strikeWindupS`, `strikeCancelS` and `magnetRangeM` set the rhythm and stickiness.
- If fights feel unfair, change `enemyWindupS`, `meleeTokens` or `enemyDamageFrac`.
- If conversations drag or rush, change `lineGapS`; `voiceDuckDb` sets how far music drops under speech.
- If the camera feels loose, raise `camFollowPerS`. `camFrameBossMul` and `camBossFollowPerS` shape boss framing.
- If late fights end too fast, raise `foeHpPerAbility`. `fxLightBudget` caps how bright effects may get.
