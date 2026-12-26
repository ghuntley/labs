# Arch 600 · feel review and hand checks

A catch should feel solid enough to rest on, with just enough weight in the next swing to make the drop matter.

## The climb

Reach and kick, catch, switch or rest. Three.js draws a 120 Hz articulated pendulum. The HUD, fingertip sweep and remote poses follow the same joints. The planted wrist is the pivot: the clock and wind keep running while the player rests, but only the streak expires.

Evidence is relative to `games/arch-600/`.

| Area | Present | Partial or not suitable | Evidence |
| --- | --- | --- | --- |
| Forgiveness | Swept fingertips, 80 ms handoff, wider early catches and rope saves | No automatic alternate strokes or mid-flight catch after a clear miss. | `js/race.js:44,121,189,303`, `js/tuning.js:10` |
| Movement | Independent spring-driven limbs, quick reversal, carried angular speed, two-leg dynos | Opposing pulls brace the pivot. A double kick against that brace can tip the torso over. | `js/race.js:58,138,153,232,255` |
| Response | Immediate pad edges, per-finger sliding, capped fixed step, adaptive resolution | Frame pacing and physical input latency still need hands-on checks. | `js/input.js:4,33`, `js/main.js:307`, `js/view.js:61` |
| Impact | Catch counter and lens kick, distinct rope arrest and ground or water impact | Hit stop would interrupt the next swing. | `js/main.js:274`, `js/view.js:9,168,180`, `style.css:85` |
| Animation | Planted and reaching wrists, torso lean, falls, idle movement and moving sky | Do not move the planted hand for a cosmetic pose. | `js/climber.js:27,138,179`, `js/gorge.js:49` |
| Camera | Drone by default, helmet view, eased Look, distance-aware catch settling | No forced camera change during a transfer. | `js/main.js:92,329`, `js/view.js:82,155` |
| Sound | Reach, kick, rising contact pitch, launch, gusts and impact | No music or vibration needed to time the next move. | `js/audio.js:60,73,90,119` |
| Fair fights | Non-contact peers, shared gust phase, visible direction, explicit rope boundary | Wind shows the current gust, not a forecast. No hidden catch bonuses. | `js/live.js:12,108`, `js/main.js:258`, `js/race.js:277` |
| Teaching | Lit pairs, gold target, stalled-stroke cues, safe practice through Bar 30 | No modal tutorial between attempts. | `index.html:82`, `js/main.js:29,242`, `js/view.js:91` |
| Mastery | Repeatable strokes, perfect band, instant retry, failure reason and bests | The hand still has to cross the target, even on a perfect swing. | `js/race.js:77,121,303`, `js/main.js:92,112` |
| Reward | Perfect extends the streak, dynos skip bars, milestones and finish celebration | Random rewards or upgrades would make runs incomparable. | `js/race.js:174,183`, `js/audio.js:107` |
| Interface | Four equal pads, Look above the right thumb, swing guide, progress, pause and bank | Keep instruments out of the touch path. | `index.html:57`, `style.css:110,116,173`, `js/main.js:208` |
| Everyone can play | Keyboard, independent touches, visible key labels, mute and reduced motion | No remapping. Verify simultaneous fingers, scrollable help and safe areas on a physical phone. | `js/input.js:4,33`, `js/main.js:138`, `style.css:85,110` |
| Making it good | Clockless trailer, switchable feel tuning, fixed-step and real touch tests | Automated checks do not measure thumb comfort. | `js/trailer.js:58`, `js/tuning.js:1`, `tests/arch-600/` (repo root) |

Terrain jumps, grid turns, combat, loot and branching routes don't fit this crossing.

## Compare by hand

Try the same sequence with keys and two sliding thumbs. Change one value or `enabled` flag in `games/arch-600/js/tuning.js` at a time and reload.

1. Catch with Q + P. Stay on the pair, then lift both thumbs and watch the wind swing the body around the same wrist. Try this on both sides of Bar 30. Raise `recoveryCue.stallSec` if the switch hint comes too soon.
2. Slide to W + O just before contact. Shorten `handoff.graceSec` if the outgoing arm feels sticky. A new touch on Look should never kick a leg, even if you slide back across P.
3. Lift P halfway through a missed reach and kick again. Lower `reversal.minForwardRadPerSec` if the reversal feels too sharp.
4. Launch with Q + O + P, keep Q extended, then rest on the landing. Try again with both arms locked: watch the knees rise and the torso fold. Compare `balance.foldRad` if the turn feels too abrupt.
5. Compare single and multi-bar catches in both cameras. Shorten `catchCamera.settleSec` if the camera trails the hands. Compare Pause → Motion low with the system preference during a rope arrest and a free-solo fall.
