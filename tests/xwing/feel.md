# X-Wing Squadron · feel review

**Feeling:** Throw a heavy starfighter through a chaotic fleet battle, line up the shot and watch the target burst apart as you fly through the debris.

Priorities: steering that answers at once but keeps weight, shots that connect, threats you can read and escape, kills that land hard, and one press back into the fight. Numbers live in `games/xwing/core/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Evade and torpedo presses are buffered for 200 ms. A torpedo lock survives a 400 ms slip. Player hurtbox is 4.5 m on an 11 m wingspan; enemy hit areas get 4 m of padding. 3 s spawn protection, 1.2 s mercy after a collision. `js/sim.js` `fly`, `hurt`, `moveBolts` |
| Movement | Present. Separate rates for turning in and releasing, exponential throttle, slow decay of excess boost, braking tightens turns, velocity lags the nose slightly. Evade is an eased burst roll. `js/sim.js` `fly` |
| Response | Present. Cannons and steering act on the first fixed 60 Hz step, with capped catch-up. Shaped sticks, newest key wins, refusal sounds and gauge nudges. Dynamic resolution protects frame rate. `js/input.js`, `js/main.js` `frame`, `adapt` |
| Impact | Present. Trauma shake, 70 ms hit flash, muzzle flashes that light the hull, oversized bolts, layered volumetric explosions with sparks, debris and shock rings. Some kills spiral away burning. Destroyed subsystems leave scorch marks and fires. Brief slow motion on major kills in solo play. Hit stop is skipped because it fights continuous flight. `js/view.js` `handle`, `js/gfx/fx.js` `explode` |
| Animation | Present. S-foils open at launch, ships bank into turns, turrets track, wingtip vapour and sea spray in atmosphere. `js/view.js` `render` |
| Camera | Present. Frame-rate-safe chase camera with partial roll, wider lens and pull-back on boost, a short opening sweep. `js/view.js` `updateCamera` |
| Sound | Present. A cue for every verb, three rotating laser and explosion variants with pitch jitter, rising kill and lock tones, panned fly-bys, charge-up warning before enemy bursts, ducking, and a two-layer orchestral score that changes on bar lines. `js/cues.js`, `js/audio.js`, `js/synth.js` |
| Fair fights | Present. 500 ms wind-up glow before bursts, the first two shots miss, at most two attackers (one when hurt), missile warnings, aim assist and friction, one lethal hit can't kill a healthy ship. Fighters, interceptors, bombers, aces and turrets each ask something different. `core/battle.js` `chooseTarget`, `js/sim.js` `enemyFire` |
| Teaching | Present. The opening flight crosses ahead without attacking. Device-specific prompts appear when each verb first matters. `core/battle.js` `director`, `js/main.js` `hints` |
| Mastery | Present. Deterministic simulation, one-press retry, perfect dodges, streaks, harder loops after the third battle, and the cause of every death. `js/main.js` `finish` |
| Reward | Present. Rolling score, streak multiplier, kill popups, shared overcharge, reserve fighters and repairs between objectives, three tiers of musical sting. `js/hud.js`, `core/battle.js` `charge` |
| Interface | Present. One press to fly, lagging hull bar, heat arc on the reticle, smoke from a damaged ship, off-screen and threat arrows, auto-pause when hidden. `js/hud.js` |
| Everyone can play | Present. Key remapping, toggle boost, invert, sensitivity, touch auto-fire and pursuit assist, Story difficulty, sliders to zero for shake, flash and motion with reduced-motion defaults, subtitles, HUD scale, and distinct marker shapes. `js/main.js` `buildOptions` |
| Making it good | Present. Timing edges tested, 30 and 144 Hz compared, every battle won by an autopilot, live tuning through `?debug`. `tests/xwing/sim.test.mjs` |

## Try by hand

- Flick the mouse or stick. Raise `turnResponsePerS` for a snappier ship; lower `mouseRangeFrac` for less travel.
- Chase a fighter. `aimAssistDeg` and `enemyHitPadM` set how forgiving the guns are; `heatPerShot` sets burst length.
- If fights feel unfair, change `attackTokens`, `enemySpreadDeg` or `enemyBoltDamage`.
- If the camera feels loose, raise `camFollowPerS`.
