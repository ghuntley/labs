# Event Horizon Golf · hand checks

**Feeling:** You read the curve of space, commit to a bold line past a black hole, and watch physics carry it home.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present: generous cup with a gentle pull (`SIM.cupPullU`), wide shard pickups, void grace (`SIM.voidGraceSec`), buffered early drop (`HolePlay.pressDrop`), touch release steadied (`FEEL.releaseSteadySec`). |
| Movement | Present: fixed 120 Hz orbital step; sand, turf, green and ice roll differently (`SIM.surfaces`). |
| Response | Present: the ball leaves on release with no wind-up; an eager press cuts the settle pause short; refused actions buzz. |
| Impact | Present: hit stop, trauma shake, squash and stretch, spaghettification, confetti scaled to the score (`stage.js`). Shake and flash sliders reach zero. |
| Animation | Present: golfer backswing follows power, follow-through, cheer and slump; flag on a spring (`view.js`). |
| Camera | Present: fitted framing, look-ahead in flight, close-in for putts, overview toggle, edge marker for an off-screen pin. |
| Sound | Present: synthesized cues with pitch variation, rising shard ladder, wind and well drone, adaptive score (`synth.js`). |
| Fair play | Present: deterministic shots, preview uses the same step, grip ring and orbit tracks drawn, beams always visible. |
| Teaching | Present: first-tee prompt, one-time tips for drop, putting and anchoring, per-hole tips, caddie glows after misses. |
| Mastery | Present: slingshot routes, mid-flight drop, short guide option, per-hole bests. |
| Reward | Present: style awards, shards, golden star, graded celebrations, counted-up points. |
| Interface | Present: one tap to play, 44 px targets, portrait layout turns the course upright. |
| Everyone can play | Mostly present: mouse, touch and keyboard; confirm-to-shoot; reduced motion; no-penalty and slow-speed assists. No key rebinding. |
| Making it good | Present: `tuning.js` with units; timing and course tests in `sim.test.mjs`. |

Try a full drive under the black hole on First Light. If aiming feels twitchy, raise `FEEL.dragFullFrac`. If putts feel sticky, lower `SIM.surfaces.green.decelU`. If the camera lags the ball, raise `FEEL.camFollowPerSec`.
