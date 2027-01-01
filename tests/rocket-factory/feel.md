# Orbital Joyride · hand checks

**Feeling:** Snap one more machine into place, watch the whole valley start humming, and grin as a convertible leaves for orbit.

The most repeated actions are placing a machine, dragging a belt and moving the camera, so they get the most care. There is no combat, no fail state and no time pressure. Jumping, hit stop, attack tokens and other combat patterns do not apply. Evidence is relative to `games/rocket-factory/js/`; numbers live in `tuning.js`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present: drills snap to nearby deposits, ghosts snap to hinted spots, machines face somewhere useful, belts route themselves and refuse wrong ingredients, full refunds, undo, emergency plates. `app.js:417–468,511–528`, `route.js:194–345`, `sim.js:620–631`, `guide.js:79–103` |
| Movement | Present for the camera: quick start and quicker stop on keys, ground sticks to the finger, capped inertia, newest key wins. `app.js:630–666,900–915`, `input.js:93–106` |
| Response | Present: orders apply in the same event, co-op orders are predicted locally, fixed 10 Hz simulation with interpolated items, planning runs in a worker, dynamic resolution. `app.js:199–221,892–898`, `live.js:31–208`, `foreman.js`, `main.js:122–142` |
| Impact | Present: dust, sparks, flash and trauma shake layered on placement; staggered belt pops; heavier shake and fireworks per phase and at ignition. `view.js:363–411,594–600`, `app.js:240–302` |
| Animation | Present: squash on placement, shrink on removal, each machine animates only while working, cargo drones, rocket sections drop in. `view.js:632–774`, `complex.js:212–280` |
| Camera | Present: frame-rate-safe smoothing, zoom toward the cursor, edge pan while dragging a belt, interruptible opening reveal, hints frame their plan. `view.js:552–603`, `app.js:180–191`, `guidance.js:142–183` |
| Sound | Present: a sound per verb, pitch jitter, rising belt notes, ducking, music layers that follow factory size, silence before ignition, haptics. `audio.js:70–248`, `guide.js:117–120`, `app.js:231,320–349` |
| Fair play | Present: one deterministic simulation on hub and clients, fair merges, even splitters, throttled demolition in co-op. `sim.js:482–511,682–733`, `services/realtime/rocket-factory.mjs` |
| Teaching | Present: four-step opening derived from the factory state, one new idea per phase, late hints, per-goal hints, locked deposits visible early. `guide.js:8–23`, `guidance.js:55–220`, `planner.js` |
| Mastery | Present: deterministic output, direct machine-to-machine feeding, optional expansion, best launch time, explanations for every refusal and stall. `hud.js:289–372`, `app.js:305–319` |
| Reward | Present: nested goals, deliveries fly to the goal list, counters ease up, Overdrive burst, upgrades, visible rocket growth, launch finale and encore paints. `hud.js:119–160,407–417`, `complex.js:203–235`, `launch.js` |
| Interface | Present: one click to play, valid/invalid ghost with reason, live belt preview, badges only for sustained problems, autosave, skippable launch with replay. `app.js:439–570`, `view.js:712–723`, `hud.js:230–268` |
| Everyone can play | Partial: drag or click-click belts, keyboard build cursor, shape-coded items and badges, zeroable shake and flash, reduced motion, separate volumes, interface scale, "Build for me" assist, launch captions. No custom key rebinding. `app.js:697–848`, `panels.js:26–75` |
| Making it good | Present: on/off switches in `feel.on`, frame stepping through `?trailer=1`, automated full playthroughs and 30/60/144 Hz checks. `tests/rocket-factory/*.test.mjs`, `browser.mjs` |

## What to try

- Start fresh and follow the four lesson steps without reading the help. If drills jump to the wrong deposit, lower `snapRadiusCells` (or `touchSnapRadiusCells` on a phone).
- Drag from a machine to the hub past another belt. The preview should match what gets built. If taps turn into drags, raise `dragThresholdPx`.
- Flick the ground on a phone and pinch with a slight twist. Tune `camInertiaDecayK`, `camInertiaMax` and `twistDeadzoneDeg`.
- Hold D, then release. `camKeyAccelSec` and `camKeyStopSec` set the weight.
- Place several machines in a row. Adjust `placeSquash`, `placeDropSec` and `traumaPlace` if it feels rubbery or flat.
- Sit idle for a minute in phase 2. `hintAfterSec` decides when the foreman speaks up.
- For a longer or shorter campaign, change the goal counts in `data.js`. A scripted builder finishes in about seven minutes.
- Open a second profile in co-op and build at the same spot together. One order should win and both screens should agree.
- Watch the launch with shake and flash at zero, then with Reduce motion on.
