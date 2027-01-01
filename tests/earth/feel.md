# Down to Earth · feel checks

**Feeling:** the whole planet in your hand, falling from orbit to a mountainside in one unbroken breath.

Priorities, in order of how often they happen: zoom and drag that answer at once and never jump, steering through rings that feels fair, and arrivals worth the fall. Paths are relative to `games/earth/js/`. Every number lives in `tuning.js`; keys ending in `On` switch individual patterns.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Rings count out to 130% of their drawn radius, steering assist, grace before framing decays, momentum carried out of a cancelled flight. `run.js` `pass`, `steer`, `updateScan`; `camera.js` `cancelFlight` |
| Movement | Present. Exponential zoom and range-scaled speed so every altitude feels alike, eased starts and stops, drag inertia, boost and steady. `camera.js` `update`, `run.js` `step` |
| Response | Present. Input moves the camera on the next frame, bounded simulation steps, refusal cue at zoom limits, newest key wins, shaped sticks, adaptive resolution. `input.js`, `main.js` `adapt` |
| Impact | Partly present. Ring bursts, sparks, light trauma shake, shutter flash. Hit stop and knockback skipped: stopping fights the unbroken fall. `scene.js` `burst`, `main.js` `onRunEvent` |
| Animation | Present. Banking gliders, eased flights, idle spin of the globe, drifting cloud and water. `scene.js`, `flight.js` |
| Camera | Present. Auto tilt toward the horizon, terrain avoidance, van Wijk flight arcs, blended hand-offs, speed widens the lens. `camera.js`, `main.js` `finishCam` |
| Sound | Present. A cue per verb, rising pitch along a chain, wind by altitude and speed, music that thickens in a descent, ducking. `audio.js` |
| Fair fights | Present. No combat. Breadcrumbs and edge arrows, optional assist, slipstream, catch-up for late joiners, gentle rubber banding of AI pilots. `run.js`, `expedition.js` |
| Teaching | Present. Wider first rings, shorter early hops, one-time hints, a hint after three misses. `course.js`, `main.js` |
| Mastery | Present. Deterministic courses, bullseyes, chains, time bonus against the risk of boosting, instant next descent, best score. `rules.js` |
| Reward | Present. Rolling score, medals, a growing atlas, the survey photograph. `main.js` `showResult` |
| Interface | Present. One press to fly, altitude tape with other pilots marked, edge arrows. `hud.js` |
| Everyone can play | Present. Remapping, toggle boost, invert, reduced motion, motion, shake and flash to zero, vibration switch, shape-coded pips and markers. `index.html` |
| Making it good | Present. Autopilot runs over every course, 30/60/144 Hz checks, continuity checks of the zoom. `tests/earth/*.test.mjs` |

## Try by hand

- Scroll from orbit to the ground. If it feels heavy raise `zoomGlidePerSec`; if each notch goes too far lower `wheelZoomPerNotch`.
- If the horizon arrives too early or late, move `tiltStartM` and `tiltEndM`.
- Flick the globe. `dragInertiaPerSec` sets how long it coasts.
- Fly a descent. `steerPerSec` sets agility, `gateSpreadRatio` how far apart rings sit, `gateGraceRatio` how forgiving they are.
- If the chase view hides the horizon, change `chaseRiseRatio` and `chaseLiftRatio`.
