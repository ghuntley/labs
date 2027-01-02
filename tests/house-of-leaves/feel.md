# House of Leaves · feel review

**Feeling:** Walk deeper into a house that should not exist, with the story spoken around you, and hold your ground in the dark with a little light.

Priorities: movement that answers at once, strikes that connect, attacks that can be read and dodged, always knowing where to go, and voices that are never talked over. Numbers live in `games/house-of-leaves/js/tuning.js`. Paths below are relative to `games/house-of-leaves/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 220 ms action buffer cleared on falling, presses kept through hit stop, hurtbox 75% of the body, 800 ms mercy, 2.4 m use reach, pickups drawn in from 3 m, free flash and call near objectives that need them. Timed work accepts ±230 ms and misses still count. A direction held from the walk up never cancels work or a photograph. `sim.js` `tickPlayer`, `hurt`, `update`, `pieces.js` |
| Movement | Present. 90 ms to full speed, 60 ms to stop, twice as fast turning round. A 280 ms dodge carries speed out and cancels strikes. Riding, crawling, drifting, carrying and creeping each change the handling on purpose. `sim.js` `tickPlayer` |
| Response | Present. Actions start on the step they are pressed. Fixed 60 Hz steps, shaped stick with dead zone, newest of two opposite keys wins, hold to keep striking, a refusal when an action is unavailable. Hits apply locally online. Resolution and then the tier drop when frames run slow. `input.js`, `main.js` `frame`, `govern`, `gfx/quality.js` |
| Impact | Present. 50–130 ms hit stop, 80 ms flash, knockback, flinch, trauma shake, slow motion on perfect dodges and final blows, particles and light bursts. `sim.js` `doStrike`, `kill`, `view.js` `handle` |
| Animation | Present. Skinned figures on motion capture with blended gaits, a blow per combo step, wind-ups, knockdowns, get-ups, speakers gesturing and turning to each other, and a pose for each kind of work, for carrying and for creeping. Creatures move procedurally. `gfx/figure.js`, `view.js` `person` |
| Camera | Present. Over-the-shoulder follow with frame-rate-safe damping, wall collision, pull-back in combat, wider view at speed, optional auto-follow, bounds inside the great spaces, framing for staged conversations and photographs, and depth of field that stays deep in play, eases in fights and closes in for conversation. `view.js`, `stage.js`, `gfx/looks.js` `lensFor` |
| Sound | Present. A cue for every verb with varied pitch, a combat pulse over the score, ambience per place, an echo sized to the room, rising pitch on a streak of good beats, panned calls from hidden things. Spoken lines duck music and effects, characters pick up the reverb of the space, and radios, phones and tapes sound like it. `audio.js`, `synth.js`, `voice.js` |
| Fair fights | Present. Wind-ups of 500 ms or more with a floor marker and a sound, aim locked before release, two melee and two ranged attackers at once, a grace period on sighting, strike magnetism. Foes off screen wait longer. Ten foes ask different questions and seven great foes each have their own moves, last long enough to show them, leave relief along the way and take on part of the strength gifts give. The floor warns 1.3 s before giving way. `sim.js` `tickFoe`, `aimTele`, `seek`, `combat.js` |
| Teaching | Present. One-time hints in context, worded for the device in use. The needed button glows, a marker leads on, and a reminder comes after 40 s stuck. `hud.js` `handle`, `update` |
| Mastery | Present. Deterministic levels, checkpoints at every objective, the cause of a fall named, perfect dodges that open a counter, lunges out of a dodge, finishers on stunned foes, perfect beats, crossing unseen, a mark for chapters finished without falling, hidden pages. `sim.js`, `pieces.js`, `save.js` |
| Reward | Present. Goals nest from a blow to the whole book. A choice of three gifts after each chapter, 233 collectable pages, a score that counts up, a shared beacon online. `tuning.js` `PERKS`, `main.js` `chapterDone` |
| Interface | Present. One press to play, lagging health and boss bars, subtitles with speaker names, all text at the edges, markers told apart by shape. Progress saves at every objective and on leaving, and auto-pause covers tab loss. Lines can be skipped and reread in the journal; objectives wait when several lines are unheard. `hud.js`, `main.js`, `sim.js` `pace` |
| Everyone can play | Present. Full remapping, shake, flashes and depth of field down to zero, reduced-motion defaults, separate voice, music and effects volume, captions for key sounds, text size, brightness, reading time, unranked assists and slower play, automatic rhythm, sprint toggle, gamepad menus, any scene skippable, five graphics tiers. `ui.js` `buildSettings` |
| Making it good | Present. Timing rules tested at their edges and across step rates, every scene played through by an autopilot, live inspection and tuning through `?debug` (`HOL.T`). `tests/house-of-leaves/sim.test.mjs`, `pieces.test.mjs`, `voice.test.mjs` |

Partly present: captions cover key sounds only. Skipped: jumping, ledge, grid and platform patterns, which this ground-based game has no use for. Easing after falls applies only on the unranked Gentle setting, where it is stated.

## Try by hand

- Strike from a step too far. `magnetM` and `lungeM` set the pull; `stopMs` sets the weight.
- Dodge through a red marker. `perfectWindowMs` and `dodgeIFramesMs` set the window; `FOES.*.wind` sets the warning.
- Answer a perfect dodge. `riposteWindowMs` sets how long the counter stays open.
- Face a great foe late in the book. `bossGiftShare` and `foeGiftShare` set how far foes keep up with gifts; `bossReliefAt` sets when relief appears.
- Hammer in time. `beatPeriodSec` sets the pace; `beatGoodMs` and `beatPerfectMs` set the windows.
- Slip past the watcher. `watchSeeM`, `watchSeeDeg` and `watchFillPerSec` set how sharp it is.
- Listen through a fight. `voiceDuck` sets how far the score drops; `voiceGapSec` sets the pause between lines; `listenAhead` sets how many waiting lines hold the next objective.
- Turn the camera in a corridor. `camDistM`, `camFollow` and `camAutoTurn` shape it. `dofPlay`, `dofPlayDeepM` and `dofTalk` set how much falls out of focus.
