# Snow Crash · feel review

**Feeling:** Race through the whole novel as its sharpest operator, weaving through traffic, pooning rides and winning sword fights with well-timed parries.

Priorities: steering and strikes that answer at once, attacks you can read, forgiving timing so the story keeps moving, and one press to retry. Numbers live in `games/snow-crash/core/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time and a 130 ms jump buffer on the plank, one queued action kept for 220 ms, vehicle hurtbox at 78% and pickups at 180%, 900 ms mercy after a hit, strikes that pull toward the nearest foe. `core/ride.js` `jump`, `core/sim.js` `queue`, `hurt`, `core/duel.js` `strike` |
| Movement | Present. Separate steering response and release, jump built from height and time to apex with a short hop, faster fall and a little hang. Overspeed from a slingshot decays slowly. On foot, 90 ms to full speed and 70 ms to stop. `core/ride.js` `drive`, `skate`, `core/walk.js` `step` |
| Response | Present. Fixed 60 Hz step with capped catch-up, shaped sticks, newest key wins, refusal sounds, dynamic resolution. `js/input.js`, `js/main.js` `frame`, `adapt` |
| Impact | Present. Hit stop from 55 ms on a light hit to 180 ms on a takedown, trauma shake, sparks, sword trails that trace the arc of each cut and stay on the blade, knockback, explosions and brief slow motion on the last blow. `core/duel.js` `damage`, `js/view/duelview.js`, `js/gfx/fx.js` |
| Animation | Present. Retargeted motion capture blended per action, upper-body overlays, head turns toward speakers, mouths that follow the recorded voice, leaning vehicles and skaters, a procedurally galloping Rat Thing. `js/gfx/actors.js`, `js/world/cast.js` |
| Camera | Present. Frame-rate-safe chase camera that looks into bends, widens and pulls back on boost, and rolls slightly. Conversations cut between wide, over-the-shoulder and close shots with shallow focus on the speaker. In play the focus stays deep past the farthest threat. `js/view/rideview.js` `camera`, `js/view/sceneview.js` `camera`, `js/gfx/lens.js` |
| Sound | Present. A synthesized cue for every verb with pitch variation, rising combo tones, engine and wind beds, and a procedural score per mood. Every line is voiced; music drops about 7 dB and effects about 5 dB under speech and recover slowly. `js/cues.js`, `js/synth.js`, `js/audio.js`, `js/voice.js` |
| Fair fights | Present. 620 ms or longer wind-ups, gold for parryable and red for unblockable attacks, one attacker at a time in duels, 900 ms warning before a ram, 1.3 s before a hazard lands, the first shot misses, aim assist, gentler damage at low health and no one-hit kill from above 35%. `core/duel.js` `think`, `core/ride.js` `chase`, `hazards`, `core/shoot.js` |
| Teaching | Present. Device-specific hints the first time each kind of play appears, and key labels for the three verbs on screen. `js/main.js` `teach`, `js/hud.js` |
| Mastery | Present. Deterministic scenes, one-press retry, perfect parries and dodges, near-miss and trick streaks, three stars per chapter, and the cause of every failure. `core/sim.js` `streak`, `core/campaign.js` `stars` |
| Reward | Present. Rolling score, popups, a focus meter in duels, the shared uplink surge, stars and a results tally per chapter, and intel cards kept in the Library. `js/hud.js`, `js/main.js` `advance`, `buildLibrary` |
| Interface | Present. One press to continue, lagging health bars, objective markers, markers pinned to the screen edge, auto-pause when hidden, all text docked along the screen edges with shape-only markers in the world, progress saved automatically at every scene and every line of conversation, with the goal shown again on return. Voiced lines can be cut short with one press or skipped with a 0.5 s hold, and a 0.9 s grace period stops mashing from skipping lines after a fight. `js/hud.js`, `js/main.js`, `core/voice.js` |
| Everyone can play | Present. Remapping, toggle holds, sensitivity, touch auto-fire and auto-throttle, three difficulties, game speed down to 50%, sliders to zero for shake, flash, motion and depth of field with reduced-motion defaults, subtitles, separate voice volume, interface scale, automatic dialogue, gentler retries and a skip after two failures. `js/main.js` `buildOptions`, `core/sim.js` |
| Making it good | Present. Timing edges tested, 30 and 144 Hz compared, every scene won by a scripted player, live tuning through `?debug`. `tests/snow-crash/sim.test.mjs`, `voice.test.mjs`, `render.test.mjs` |

## Try by hand

- Weave through traffic. Lower `carSteerRespS` for a sharper car; raise `nearMissGapM` to reward more passes.
- Poon and jump as Y.T. `poonRangeM` and `poonConeM` set how easily the poon finds a car; `jumpHeightM` and `jumpApexS` shape the hop.
- Fight the duel in chapter 11. `parryWindowMs` and `foeTelegraphS` set how forgiving it is; `chainCancelFrac` sets how fast strikes chain. `trailLifeMs` and `trailGain` set how long and how bright sword trails are.
- Listen through chapter 1. `voiceGapS` and `voiceTalkPadS` set the rhythm between lines; `voiceDuckMusic` sets how far music drops.
- Watch a conversation. `lensTalkGain` sets how soft the background goes; `lensWalkReachM` and `lensRideReachM` set how far ahead play stays sharp.
- If rides feel too easy, lower `regenPerS` or raise `crashDamage`.
