# Surf · Second Nature review

A thumb flick should send the board carving cleanly between lanes, catching pulses on the beat and slipping past shards by a whisker.

Pre-change evidence at `128e418` (paths relative to `games/surf/`, JS relative to `js/`). Three.js rhythm racer; a variable render loop reads a song clock, not a physics clock. The ribbon is sampled at 30 Hz and interpolated. Steer, collect and dodge are the repeated actions. **+** present, **~** partial, **−** missing, **—** unsuitable here. Numbers in bold are the five changes to try.

| Category | Evidence and decision |
| --- | --- |
| Forgiveness | **−** Separate pickup and hurt regions **(4)**: both use 0.55 lanes, so adjacent shards overlap (`game/play.js:46–69`, `track/generate.js:98–114`). **+** Steering always interruptible; **—** queued actions, jumps, platforms, ledges, corners, grid turns, specials and lock delay. Shards already have >0.9 s spacing; don't add invincibility. |
| Movement | **~** Constant 9 lanes/s, instant stop and reversal, moves chain but there is no settling **(3)** (`game/play.js:10,32–44`). **+** Speed carried along the ribbon (`track/generate.js:58–85`). **—** Changing song speed, jumps, air control, burst, slopes and surface handling. |
| Response | **+** One verb, press not repeat. **~** Swipes wait for lift **(1)**; even vertical mouse jitter steals a key press **(2)** (`input.js:8–45`). **−** Stable beat sampling **(3)**: one end-of-render position and surge flag for every intervening onset (`main.js:335–355`, `game/play.js:39–56`). Use exact song times, not a second ticking clock. **~** Pooled rendering, no measured budget (`render/scene.js:144–169`); **−** edge refusal cue. **—** Stick curves, aim, enemy wind-up and auto-repeat for discrete steps. |
| Impact | **+** Bursts, stronger layered shard response. **~** Isotropic particles, random camera kick and full-screen flash **(5)** (`main.js:346–353,375–380`, `render/scene.js:202–214,375–379`). **—** Hit stop, slow motion, recoil, marks, shots or kills; don't interrupt the music or move the board for the player. |
| Animation | **+** Idle board, rotating items, living track; **~** lean, easing and follow-through (`render/scene.js:292–301,321–333`). **—** Character poses, squash, gaze and landing effects on a rigid hoverboard. |
| Camera | **+** Look ahead and exponential chase; **~** speed lens and threat framing: FOV and background ease per draw **(5)** (`render/scene.js:366–394`). **—** Platform snap, room zones, reveal or strong dead zone on a narrow curving ribbon. |
| Sound | **+** Song is the action, with output latency compensation (`main.js:76–95,205–225`); **−** verb, refusal and warning sounds, vibration. **—** Added score, pitch variation, streak notes, ducking or silence over the player's song. |
| Fair fights | **+** Shards visible seconds ahead, never all lanes blocked (`main.js:88,212`, `track/generate.js:98–116`). **~** Geometry must agree with the silhouettes **(4)** (`render/scene.js:103,136–160`). **—** Combat assists, tokens, luck, health, adaptive pressure or rubber banding. Use one public contact rule for everyone. |
| Teaching | **+** Safe countdown, pulse trail and consistent shapes (`index.html:53–56`, `track/generate.js:13,93–127`). **~** Placement/complexity depend on the song. **−** Demonstration and late hints. **—** Map landmarks, locks, shortcuts. |
| Mastery | **+** Seeded layout, onset rhythm, bests and flow (`track/generate.js:20–35,91–130`, `main.js:420–446`). **~** Same input/result and spacing in moves **(3)**; tension follows the song. **−** Instant retry, perfect tier, explanation of a broken flow. **—** Mid-song checkpoints, alternate routes and loss recovery. |
| Reward | **+** Score, flow, surge and bests; **~** proportionate fanfare and ending (`game/play.js:51–69`, `main.js:363–373,438–446`). **—** Pickup attraction, count-up lag, random extras, secrets, powers, builds and world progression. Keep judgement on the beat. |
| Interface | **+** One-click demo, readable shapes, contrast, immediate totals, pause and local bests (`index.html:31,61–77,93–110`, `main.js:382–446`). **~** State on the board, menu feedback. **—** Health bar, odds, undo or skippable scenes. |
| Everyone can play | **+** Multiple control paths, shape plus colour, silent play possible; **~** phone HUD, motion reduction shortens flash but leaves shake and zoom **(5)** (`style.css:112–144,181–184`). **−** Rebinding. **—** Holds, assists changing track speed, speech captions. |
| Making it good | **+** Deterministic tests (`tests/surf/logic.test.mjs:55–99`). **−** Central tuning, comparison switches, slow inspection, human observation. Use song-time tests and compare one switch at a time; keep the ability to reverse mid-slide. **—** New greybox level; the demo already isolates this loop. |

## Hand checks · `games/surf/js/tuning.js`

1. Swipe from the opposite half and hold, then lift. One move should start before lift. Lower `swipe.triggerPx` for smaller flicks.
2. Press A, brush the mouse, then deliberately steer across a third. Shorten `handoff.guardSec` if the mouse feels locked out.
3. Double-step across the board, reverse halfway, then try it on a fast passage. Raise `carve.travelSecPerLane` if it snaps too hard.
4. Skim the side of a pulse and cut between shards. Compare `contact.pulseRadiusLanes` and `contact.shardRadiusLanes`; keep shard reach below half a lane.
5. Clip a shard during a surge, then repeat with Reduce motion in Pause. Lower `motion.kickUnits` or `motion.lensDeg` for a quieter default.
