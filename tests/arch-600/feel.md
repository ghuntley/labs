# Arch 600 · feel review and hand checks

Start and every catch should give you a secure place to think; the next risk begins with your own stroke.

## The climb

Reach and kick, catch, switch or rest. Three.js draws a 120 Hz articulated pendulum. The HUD, fingertip sweep and remote poses follow the same joints. The planted wrist is the pivot. Start is still until the first limb press. After that, the clock and wind keep running but lifting all fingers damps the swing. Only the streak expires. A dyno already in flight still needs its reaching hand.

Evidence is relative to `games/arch-600/`.

| Area | Present | Partial or not suitable | Evidence |
| --- | --- | --- | --- |
| Forgiveness | Swept fingertips, 80 ms handoff, wider early catches and rope saves | No automatic alternate strokes or mid-flight catch after a clear miss. | `js/race.js:44,122,190,322`, `js/tuning.js:10` |
| Movement | Independent spring-driven limbs, quick reversal, carried angular speed, two-leg dynos | Opposing pulls brace the pivot. A double kick against that brace can tip the torso over. | `js/race.js:58,139,154,236,261,309` |
| Response | Start listener before first paint, native click with next-paint touch fallback, immediate per-finger pad edges, capped fixed step | Measure physical input latency on a phone. | `index.html:49,163`, `js/input.js:4,33`, `js/main.js:314`, `js/view.js:61` |
| Impact | Catch counter and lens kick, distinct rope arrest and ground or water impact | Hit stop would interrupt the next swing. | `js/main.js:281`, `js/race.js:190`, `js/view.js:9,168,180`, `style.css:85` |
| Animation | Planted and reaching wrists, torso lean, falls, idle movement and moving sky | Do not move the planted hand for a cosmetic pose. | `js/climber.js:27,138,179`, `js/gorge.js:49` |
| Camera | Drone by default, helmet view, eased Look, distance-aware catch settling | No forced camera change during a transfer. | `js/main.js:92,329`, `js/view.js:82,155` |
| Sound | Reach, kick, rising contact pitch, launch, gusts and impact | No music or vibration needed to time the next move. | `js/audio.js:60,73,90,119` |
| Fair fights | Non-contact peers, shared gust phase, visible direction, explicit rope boundary | Wind shows the current gust, not a forecast. No hidden catch bonuses. | `js/live.js:12,108`, `js/main.js:265`, `js/race.js:285` |
| Teaching | Lit pairs, gold target, stalled-stroke cues, safe practice through Bar 30 | No modal tutorial between attempts. | `index.html:143`, `js/main.js:29,246`, `js/view.js:91` |
| Mastery | Repeatable strokes, perfect band, instant retry, failure reason and bests | The hand still has to cross the target, even on a perfect swing. | `js/race.js:78,122,322`, `js/main.js:92,112` |
| Reward | Perfect extends the streak, dynos skip bars, milestones and finish celebration | Random rewards or upgrades would make runs incomparable. | `js/race.js:174,183`, `js/audio.js:107` |
| Interface | Four equal pads, Look above the right thumb, swing guide, progress, pause and bank | Keep instruments out of the touch path. | `index.html:118`, `style.css:114,120,177`, `js/main.js:213` |
| Everyone can play | Keyboard, independent touches, visible key labels, mute and reduced motion | No remapping. Verify simultaneous fingers, scrollable help and safe areas on a physical phone. | `js/input.js:4,33`, `js/main.js:138`, `style.css:85,110` |
| Making it good | Clockless trailer, switchable feel tuning, fixed-step and real touch tests | Automated checks do not measure thumb comfort. | `js/trailer.js:58`, `js/tuning.js:1`, `tests/arch-600/` (repo root) |

Terrain jumps, grid turns, combat, loot and branching routes don't fit this crossing.

## Compare by hand

Try the same sequence with keys and two sliding thumbs. Change one value or `enabled` flag in `games/arch-600/js/tuning.js` at a time and reload.

1. Tap Start once as soon as it appears. Wait, then hold Q + P. Lift both thumbs on contact. The same wrist should stay planted until your next reach. Try this on both sides of Bar 30. Increase `hang.settlePerSec` for a quicker stop.
2. Slide to W + O just before contact. Shorten `handoff.graceSec` if the outgoing arm feels sticky. A new touch on Look should never kick a leg, even if you slide back across P.
3. Lift P halfway through a missed reach and kick again. Lower `reversal.minForwardRadPerSec` if the reversal feels too sharp.
4. Launch with Q + O + P, keep Q extended, then rest on the landing. Try again with both arms locked: watch the knees rise and the torso fold. Compare `balance.foldRad` if the turn feels too abrupt.
5. Compare single and multi-bar catches in both cameras. Shorten `catchCamera.settleSec` if the camera trails the hands. Compare Pause → Motion low with the system preference during a rope arrest and a free-solo fall. Set `rope.arrestSec` to zero to compare the instant rebound without changing total recovery time.

Run `node tests/arch-600/hang.browser.mjs` against an empty `serve-realtime` with `playwright-core` on `NODE_PATH`, `CHROME` set and Playwright WebKit installed. Pass `chromium` or `webkit` for one engine. The two idle checks each wait for 15 seconds of both wall and simulation time, which can take longer with software rendering.
