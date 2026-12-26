# Million Jump — feel review

Each ollie should pop when you let go, give you just enough control to trim your line, and carry you straight into the next landing.

Baseline references are to `games/million-jump/js/` before this pass. Each run asks for eight releases and landings, with repeated corrections on the alternating banks. Compare one `tuning.js` switch at a time on that line.

| Area | Present | Partial or missing | Not suited to this course |
| --- | --- | --- | --- |
| Response | Fixed 120 Hz physics, immediate pop, few verbs, adaptive resolution (`main.js:200–254`, `view.js:275`) | Catch-up reuses the last input; opposite keys cancel; stick dead zones are per-axis (`input.js:21–56`). No answer for an airborne release. | Firing, aim sampling, auto-repeat |
| Forgiveness | Front-lip grace, rim catches, swept wheel contacts (`course.js:262–295,349–383`) | Release buffer shares charge with the next hold; pause clears keys but not that buffer (`course.js:327–331`, `main.js:63–72`). | Walls, ceilings, moving platforms, grids, damage, special moves, lock delay |
| Movement | Charge-dependent range and air time, speed carry, downhill pull, airborne correction, chained pops (`course.js:206–218,292–295,333–371`) | Turning uses the same acceleration as starting, even when trying to stop a fast slide. | Apex hang, faster fall, dash, recovery cancels or slope snapping would change the measured gaps or arc. |
| Impact | Wheel sparks, spray, layered land/wipeout responses (`view.js:105–195`, `audio.js:93–135`) | Motion suppression is incomplete. | Hit stop, camera shake, flashes, recoil, projectiles, slow motion or debris would obscure the next lip. |
| Animation | Crouch, compression, lean, airborne and landing poses, breathing, eased victory and moving scenery (`skater.js:377–462`, `venue.js:512–530`) | No gaze targeting or trailing rig; low priority beside control. | Stretching the deck would misrepresent wheel contact. |
| Camera | Velocity look-ahead, exponential smoothing, gentle speed FOV, victory cut (`view.js:290–346`) | Still dips and rolls under reduced motion. | Room zones, reveal shots, dead zones, platform snap and threat framing in a continuous forward run |
| Sound | Distinct actions, streak pitch, layered water noise, haptics (`audio.js:43–52,88–137`) | No separate haptic suppression. | Music sync, ducking, dramatic silence or enemy warnings |
| Fair fights | Non-contact players, no lane spring; perfect landings reward risk (`view.js:358–362`, `course.js:282–294,343–348`) | No need for hidden help. | Enemy telegraphs, attacks, aim assist, health, luck, adaptive pressure and rubber banding in a timed run |
| Teaching | Wide ramp, narrowing pads, arrows and matching corner marks (`course.js:64–78`, `venue.js:132–195`) | Meter says to charge even after queuing a release (`main.js:174–184`); no demonstration or late hints. | Locks, shortcuts and detours |
| Mastery | Deterministic arcs, fast retries, learnable spacing, perfects, personal bests and specific failure advice (`main.js:20–26,82–108`, `course.js:185–218,280–295`) | Input timing varies with draw cadence. | Checkpoints, alternate paths, long intensity cycles and loss recovery in a ten-second race |
| Reward | Landing, streak, finish and best goals, proportional boosts and celebrations (`main.js:145–172`, `course.js:282–301`) | No delayed count-up; immediate progress matters more. | Pickup magnets, loot, secret rewards, power-ups and build choices |
| Interface | Direct start, charge pose, high-contrast silhouettes, live meter, pause, saved best and skippable retry (`../index.html:37–79`, `main.js:82–109,152–199`) | No queued state in the HUD or guide. | Health bar and undo |
| Everyone can play | Labels reinforce colour and sound; keyboard and touch equivalents (`../index.html:56–89`) | Reduced motion covers CSS and lens kicks only (`../style.css:79`, `view.js:332`); no manual override, remapping or text scaling. | Auto-release, speed assists or hold toggles would change the timing challenge. |
| Making it good | Automated input lines and real touch replay (`tests/million-jump/course.test.mjs:109–224`, `browser.mjs:36–85`) | Missing central comparison switches, cadence and interruption checks. Hand feel still needs players. | Shipping debug stepping or a separate test level |

## Hand checks

1. At a low draw rate, flick right then let go between draws. Compare `timedInput.enabled`; the flick should count only for the time it was held.
2. Hold A, roll onto Right, release Right. Check the immediate return to A with `newestDirection.enabled`.
3. Nudge the stick on the purple pads, then throw it fully sideways. Tune `stick.deadZoneRatio` for drift and `stick.curveExponent` for fine movement.
4. Release just before touching a purple pad, then start another hold. The queued ollie should keep its original power. Pause instead and it should disappear. Tune `landingBuffer.windowSec`.
5. After a hard flick, countersteer before touchdown. Adjust `counterCarve.brakeGainRatio` if it feels too sharp; letting go should still coast.
