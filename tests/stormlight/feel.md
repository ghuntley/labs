# Stormlight · feel checks

**Feeling:** walking beside the people of Roshar through their whole story, where each oath sworn makes you visibly, tangibly more than you were.

Priorities, in order of how often they happen: moving between scenes, reading and answering, fighting, casting. Paths are relative to `games/stormlight/`. Numbers live in `core/tuning.js` (`T`) and single patterns switch off in `F`; both are editable live under Settings → Tuning.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. One buffered action (`bufferSec`), smaller hurtbox than body, generous pickup and interact radii, mercy time, wide magnet cone. Stealth grants a moment of grace and forgives one slip; guides wait for stragglers. Jumping patterns do not apply. `core/sim.js` `queue`, `hurt`, `aim`; `core/mission.js` `lead` |
| Movement | Present. Quick start and quicker stop, faster reversals, dodge with carried speed, movement and dodge cancel recovery, circular obstacles slide. Longer roads sweep round the ground in gentle turns, companions keep pace beside you and helping the wounded slows the step. `core/sim.js` `move`, `dodge`, `stepPlayer`; `core/route.js` `route`; `core/mission.js` `escort` |
| Response | Present. Fixed 60 Hz step, 80 ms light windup with the clip trimmed to match, named refusals, shaped stick, newest direction wins, optional hold to attack, adaptive resolution. `js/input.js`, `js/view.js` `animate`, `js/main.js` `tick` |
| Impact | Present. Hit stop by weight, trauma shake, flash, knockback, directional sparks, slow motion on the last blow and perfect dodges, scorch marks that linger. `core/sim.js` `freeze`, `kill`; `js/view.js` `event` |
| Animation | Present. Blended motion clips timed to the hit, lean and bank, flight pitch, head tracking, varied idles, dust, blinking, faces that carry each line's directed mood and lips that follow the voice, and a pose and effect for each kind of craft. No squash and stretch on realistic bodies. `js/view.js` `animate`, `emote`, `crafted`; `core/craft.js`; `core/mood.js` |
| Camera | Present. Frame-rate-safe follow, lookahead, framing of the nearest threat and giants, obstacle pull-in, speed lens, dialogue shots that find a clear angle on the speaker and frame around the docked text. Depth of field softens the background in dialogue and leaves the fighting floor sharp. `js/view.js` `updateCam`, `frameShot`, `clip`, `focusPull`; `core/stage.js` |
| Sound | Present. A cue for every verb, pitch jitter, rising pitch for pickups in the score's key, ducking, six adaptive tracks, haptics. Dialogue and narration are voiced with directed emotion; music and effects dip under speech, and the speaker's gestures follow the line. Speech begun on the road carries on without a break into the conversation that follows. `js/audio.js`, `js/voice.js`, `js/hud.js` `owed` |
| Fair fights | Present. Telegraphs of at least 0.45 s with ground shapes and symbols, attack tokens, off-screen grace, tougher last sliver, no one-hit kills, easing after failure, distinct foe roles, readable patterns from enraged champions, marked lunges in escapes and sight cones cut by cover. `core/sim.js` `stepAI`, `windup`, `pattern`; `core/mission.js` `hunt`, `enrage` |
| Teaching | Present. Contextual hints for each objective type, repeated after failure or idling, and a reminder that any objective can be skipped. There is no fixed tutorial because any chapter may come first. `js/hud.js` `HINTS` |
| Mastery | Present. Parries and perfect dodges that open a counter, clean passes through rings in flight, shelter found in storms, distractions in stealth, perfect crafts, first-try debates, retry from the same objective, three difficulties, named cause of failure. `core/mission.js` `retry`, `miniDone` |
| Reward | Present. Experience, levels, gear, virtues, hidden lore, oaths that change abilities and appearance, the shared Unity surge. `core/rpg.js`, `core/looks.js` |
| Interface | Present. Lagging health bars, glow on the body for buffs and shields, off-screen arrows, auto-pause, mid-chapter resume, skippable dialogue and objectives. All text in play is docked to an edge; markers over the world are shapes and damage is totalled beside the vitals and abilities. `js/hud.js`, `js/main.js` |
| Everyone can play | Present. Remapping, toggles, tap instead of hold, automatic crafts, symbols beside colour, shake, flash and depth of field to zero, reduced-motion defaults, game speed, invulnerability, captions, subtitles, separate voice volume, interface scale. Gamepad buttons are fixed. `js/panels.js` `settings` |
| Making it good | Present. Live tuning, headless autoplay of every chapter, deterministic capture. No human playtest yet. `core/bot.js`, `tests/stormlight/core.test.mjs` |

## Try by hand

- If fights drag or end too soon, change `foeHp`, `duelHp` and `bossHp`. `foeDmg` sets how hard foes hit.
- If parries feel strict, widen `parrySec`; if dodges feel floaty, shorten `dodgeSec`.
- If the camera swims, raise `camFollow`. Turn off auto-follow in Settings to compare.
- If counters come too late, lengthen `riposteSec`. `furyAt` sets when a champion enrages; `F.riposte` and `F.fury` switch either off.
- If stealth frustrates, lower `stealthSight`, raise `stealthNoticeSec` or lengthen `lureSec`.
- If escapes feel harsh, raise `lungeEverySec` or lower `lungeDamage`.
- If travel between scenes feels long, lower `routeMinSec` and `routeMaxSec`. `F.routes` returns to the older, shorter staging.
- If conversations feel too close, raise `talkDistM`; if faces overact, lower `faceGain` or `lipGain`.
- If backgrounds in dialogue look too soft, lower `dofTalk`; if distant foes blur in play, raise `dofPlayRangeM`.
- If spoken scenes drag, shorten `voiceGapSec`; if voices get lost in the score, lower `voiceDuckMusic`.
