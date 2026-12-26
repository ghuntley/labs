# Arch 600 · feel review and hand checks

Arch 600 should feel like a hand-over-hand rhythm you can trust, with enough weight in each swing to make the drop matter.

## Before tuning

Evidence is relative to `games/arch-600/` at `f760e61`. The repeat loop is reach + kick, catch, switch, recover. Three.js draws a 120 Hz articulated pendulum; the HUD, wrist sweep and remote pose share that simulation. The 600 bars and the rope boundary are fixed.

| Area | Present | Partial or missing | Evidence |
| --- | --- | --- | --- |
| Forgiveness | Swept fingertip, generous early catches, safety rope | No handoff grace or chalk buffer. Switching 25 ms early missed the opening catch. | `js/race.js:32,96,163,287` |
| Movement | Motor-driven limbs, carried angular speed, airborne wrist, chainable dynos | Slow reversals: a returning leg at −11 rad/s was still retreating after the +5 impulse. | `js/race.js:44,113,136,201,229` |
| Response | Immediate pad state, distinct press edges, capped fixed step, few verbs | Two-arm overlap blocked the sweep immediately; in-flight C disappeared. Resolution adjusted by frame count. | `js/input.js:9,34`, `js/main.js:287`, `js/race.js:34,211,287`, `js/view.js:73` |
| Impact | Local chalk spray, grip kick, distinct rope arrest and wipeout, layered audio | Full-screen white impact flash; no player override. Hit stop would interrupt the swing. | `js/view.js:23,123,176,183`, `style.css:57` |
| Animation | Articulated poses, lean, flailing, follow-through, idle climber, moving sky | A pose must not get ahead of a physical catch. No squash or foot dust on steel. | `js/climber.js:27,103,181`, `js/gorge.js:16` |
| Camera | Forward framing, eased look, drone follow, helmet view, speed lens | Fixed drone lag regardless of landing distance; helmet snapped a whole pivot. Fall spin ignored motion preferences. | `js/view.js:120,138,155`, `js/main.js:309` |
| Sound | Reach, kick, contact, rising streak pitch, varying noise, wind, low-grip pulse | No refusal for lost chalk. Music and rumble aren't needed to read the swing. | `js/audio.js:48,60,124` |
| Fair fights | Shared gust phase, wind direction, grip warning, non-contact riders | Wind indicators describe the current gust, not a forecast. No aim assist, rubber banding or hidden odds in a race. | `js/live.js:101`, `js/main.js:233`, `js/race.js:265` |
| Teaching | Lit pairs, gold target, safe practice then free solo, landmark at the crown | Late hint always said to kick, even with the leg still held. | `index.html:83`, `js/main.js:213,237`, `js/view.js:91` |
| Mastery | Repeatable strokes, instant retry, perfect band, rope checkpoint, bests, failure reason | Physical timing should remain learnable; don't award a bar on intent alone. | `js/race.js:52,128,294`, `js/main.js:71,91` |
| Reward | Streaks, grip bonus, milestones, riskier dyno route, finish celebration | No random rewards or upgrades: the same crossing must remain comparable. | `js/race.js:128,148`, `js/audio.js:109` |
| Interface | Quick start, progress, grip, visible target, pause and bank | No queued-action indication. Undo and lengthy reward counters would break live rhythm. | `index.html:43,55,67`, `js/main.js:177` |
| Everyone can play | Touch and keyboard, mute, grip numerals, visual danger cues | Partial reduced motion; no remapping or hold modes. Preserve simultaneous fingers and scrollable menus. | `js/input.js:1,34`, `js/main.js:31,260`, `style.css:85,106` |
| Making it good | Clockless trailer stepping, deterministic runs and real touch tests | No central feel values or A/B switches. A human comparison is still needed. | `js/trailer.js:48`, `tests/arch-600/{race.test,browser}.mjs` (repo root) |

Other patterns are not suitable here: there is no jumping from terrain, grid, enemy combat, loot economy or branching level map. In particular, don't widen the rung sweep, automate alternate arms or preserve a released dyno wrist.

## Compare by hand

In `games/arch-600/js/tuning.js`, flip one group's `enabled` flag at a time and reload. Try the same sequence with keys and with two sliding thumbs.

1. Lift P halfway through a missed reach and kick again. Lower `reversal.minForwardRadPerSec` if the reversal feels too sharp.
2. Roll Q+P into W+O a little before contact. Shorten `handoff.graceSec` if the outgoing arm feels sticky. Hold all four to verify that a genuine tangle still costs the streak.
3. Hold Q+O+P and tap C near the end of flight. Check the queued label, then the free hand. Shorten `chalkBuffer.windowSec` if an old tap surprises you.
4. Hang on one pair after catching. Follow the switch or release cue. Raise `recoveryCue.stallSec` if it interrupts deliberate rests.
5. Compare normal and multi-bar catches in both cameras. Shorten `catchCamera.settleSec` if the camera trails the hands. Compare Pause → Motion low with the system preference, including during a rope arrest and a free-solo fall.
