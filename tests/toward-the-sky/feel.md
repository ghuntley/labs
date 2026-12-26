# Toward the Sky — feel review

Each pump and fingertip correction should feel like it matters as your homemade rocket climbs, arcs over the rooftops and comes home.

Baseline: `2f40db2`, `games/toward-the-sky/` (JS references are in `js/`). Three.js, DOM controls, Web Audio, 120 Hz flight simulation with a capped render delta. The starter bottle spends about 0.26 s on the rail at 77 PSI. The first seven pump strokes and small corrections during the 1.5 s burn matter more than another landing effect.

| Second Nature category | Present | Partial / missing | Not suited to this loop |
| --- | --- | --- | --- |
| Forgiveness | Immediate manual abort (`flight.js:20–37`) | No action buffer: rail ignores steering, including a tap ending just before release (`flight.js:44–45,126`) | Coyote/jump, corners, ledges, walls, platforms, pickup/hurt boxes, invincibility, combos, grid turns, lock delay |
| Movement | Air control, retained velocity, chainable stages and chute (`flight.js:27–37,44–61,81–107`) | Starts immediately but release and reversal rely solely on aerodynamic damping (`flight.js:55–59`) | Designed jumps, gravity changes, dashes, cancel animations, slopes, surfaces |
| Response | Fixed steps, few flight verbs (`main.js:364–372,652–678`); static scene caching (`scene3d.js:318–336`) | Click waits for release, no repeat, opposite inputs cancel, short taps between updates disappear, warp multiplies manual corrections (`main.js:596–638,697–705`); frame budget not measured | Enemy anticipation, stick curves, mouse aim |
| Impact | Layered sound, spray, crash burst (`main.js:337–341,390–403`, `plume.js:123–169`) | Launch shake isn't scaled by preference; flashes cover the screen (`scene3d.js:399`, `main.js:59–66`) | Hit stop, recoil, gunfire, slow-mo, lasting damage marks, kills |
| Animation | Tilt, separating booster, canopy follow-through, swaying yard (`scene3d.js:336–382`) | Some easing; spray count tied to rendering (`plume.js:152–155`) | Character squash, contact poses, idle gestures, eyes, footsteps |
| Camera | Velocity lead, view-specific framing, speed pullback (`scene3d.js:127–175,383–407`) | Analytic following, no smoothing needed for input; no comfort option | Dead zone, platform snap, combat framing, scripted reveals |
| Sound | Verb cues, rising pump pitch, flight/space mix, compressor (`audio.js:86–93,155–178,258–290`) | Little variation beyond pressure, no explicit ducking; no haptics | Enemy cues, dramatic silence, beat-quantized actions |
| Fair fights | Pressure warning before cork pop (`main.js:292–319`) | Short time to react in 25× (`main.js:364–375,607–611`) | Combat assists, health tricks, tokens, off-screen fire, luck, adaptive difficulty, attack rewards, rival catch-up |
| Teaching | Safe workshop, landmarks, repeatable forecasts (`index.html:51–110,136–205`, `data.js:88–96`) | Hints and guidance mostly in guide; no demonstration of pumping or steering | Lock/key layouts, shortcuts, breadcrumb trails |
| Mastery | Same input/state → same arc, pad retry, best, replays and crash advice (`flight.js:64–137`, `main.js:425–469,648`, `minigames.js:365–410`) | Pressure band gives broad target, no need for a perfect stroke; warp breaks control rhythm | Checkpoints mid-flight, obstacle spacing, side paths, scripted pacing, loss retrieval |
| Reward | Nested goals, perks, visible builds, tradeoffs, record and payout (`data.js:74–108`, `main.js:206–224,430–463`) | Fanfare partly differentiated; instant totals appropriate here | Loot magnets, count-up delays, random bonuses, secrets, invulnerability |
| Interface | Direct entry, legible ship, contrast, preview, undo, saved workshop (`main.js:98–121,409–423,506–512`, `instruments.js:45–91`) | State mostly in HUD; menus have feedback but no repeat for pumping; flight pauses when hidden only (`main.js:697–720`) | Health bars, cutscene skipping |
| Everyone can play | Keyboard and touch, non-colour pressure text, status messages, responsive gauges (`index.html:214–227,264–283`, `style.css:1907–2110`) | No hold alternative to repeated taps, remapping or motion setting. No speech; no text scaling option | Hidden ranked assists |
| Making it good | Plain physics model, switchable flight modules, trajectory tests (`flight.js:63–64`, `minigames.js:488–520`, `tests/toward-the-sky-trajectory.mjs:14–145`) | No common feel switches, live tuning or input inspection. Hand testing and watching new players remain human checks | Adding public debug controls or treating unintended input loss as a feature |

## Five comparisons

Switch one `enabled` flag at a time in `js/tuning.js`. Try (1) tapping then holding Pump to green, (2) rolling from left to right and back without lifting the first thumb, (3) flicking pitch as the bottle clears the rail, (4) letting go and reversing during boost, and (5) taking the controls at 25×. Compare short taps with held turns. Check that disabling motion leaves the pressure, trajectory, launch and impact cues readable.
