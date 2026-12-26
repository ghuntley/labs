# Midnight Raids · Second Nature review

Slip past a flashlight, pop a lid, and dart back to the den with a stolen snack before anyone notices.

Baseline: `8333c9c`, Canvas 2D top-down stealth, fixed 1/60 s simulation. References are to `games/trash-panda/js/*.js` at that revision. P = present, ~ = partial, − = missing, / = not a fit. The loop is steer → rummage → evade → bank; no jump, gunplay or race. Keep instant starts and stops, authored speeds, noise rules, reach, sight and scoring.

| Category | Evidence and assessment |
| --- | --- |
| Response | `input:14–58`, `main:216–232` P fixed step, immediate actions, few verbs; ~ steady frames, enemy anticipation, refusal, repeat (hold works only on a new target), round stick with hard cutoff; − newest direction (opposites cancel); / mouse aim. |
| Forgiveness | `world:71–81,111–126,157–187,307–342` P mercy, generous interaction footprint; ~ action buffering (only until next sample, even if locked out); − grace on approach or cover exit; / jumps, corners, ledges, wall jumps, platform speed, special sequences, grids, lock delay. |
| Movement | `world:156–205` P instant start/stop, burst, early pry exit; ~ chains (dash eats rummage), surfaces affect noise not friction; / jump arc, variable height, faster fall, hang, air control, carried speed, slopes. |
| Impact | `world:85–99,129–141,307–332`, `render:505,532–535` P hit stop, recoil, layered events; ~ shake, flash, particle direction, final hit; / guns, slow motion, persistent debris. |
| Animation | `render:263–310,329–375`, `world:192–202` P tail follow-through, poses, idle, ambient life; ~ ease, gaze, lean, dust via noise rings; − squash/stretch. |
| Camera | `render:484–507` P exponential follow; ~ framing; − dead zone, look ahead; / platform snap, zones, reveals, lens changes. |
| Sound | `audio:51–58,72–123` P adaptive music, verb cues, danger sounds; ~ variation, ducking, tonal cues; − streak pitch; / silence, vibration. |
| Fair fights | `world:236–305`, `render:413–418`, `levels:69–125` P varied threats; ~ warning, offscreen threats, risk/reward; / first miss, sliver, tokens, aim help, magnetism, odds, adaptive pressure, rubber banding. |
| Teaching | `levels:69–102`, `main:96–107`, `render:424–459` P bin placement, breadcrumbs, landmarks, consistency; ~ safe progression, demonstration, late hint, room to play; / keys, shortcuts. |
| Mastery | `world:142–154,307–321`, `main:74–84,128–133` P deterministic movement, riskier routes, personal best, recoverable loss; ~ retry, checkpoints, rhythm, tension, failure explanation; / move-sized gaps, perfect windows. |
| Reward | `levels:13–23`, `world:104–154` P nested goals, purchase tradeoffs; ~ fanfare, double haul, powers, growth, ending; − count-up; / magnets, secrets, overpower. |
| Interface | `main:63–107,173–200`, `render:424–459` P quick play, character cues, silhouettes, contrast; ~ previews, menu response, safe leave; / double drains, undo, skip scenes. |
| Everyone can play | `input:1–58`, `render:342,505,532–536`, `lighting:68` P redundant shapes/text; ~ hold, readability, visual sound cues; − remap, assist settings, motion/flash reduction. |
| Making it good | `main:203–231`, `world:156–205` ~ inspection, repeat-action priority, coherent feeling; − central tuning, comparison switches, slow inspection; / grey-box prototype, user observation and happy accidents require playtesting. |

## Five hand checks

Compare each switch in `games/trash-panda/js/tuning.js` separately:

1. Hold A, roll onto D, then lift D. Movement and can aim should return to the still-held key immediately.
2. Trace slow circles near the stick centre, then push to the rim. Raise `stickDeadZoneRatio` for drift; lower `stickPowerRatio` if running needs too much thumb travel.
3. On Night 1 run right, tap and release Rummage just before the first bin lights up. Adjust `rummageBufferSec` if it starts too late or accepts old taps.
4. Tap Dash or Toss just before it recharges. `actionBufferSec` controls how far ahead you can order the next action, not the recharge itself.
5. Run left into cover and hide without lifting the stick. Stay put until re-aiming or releasing and moving again. Adjust `coverTurnRad` if a thumb wobble lets you out.
