# Three Levels Down · feel review

**Feeling:** Bend the dream to your will, flip the room in the middle of a brawl, and trust the crew one level up to catch you on the way out.

The five priorities are jumps that forgive, strikes that connect on the press, attacks that can be read and dodged, gravity turns that stay legible, and always knowing what to do next. Numbers live in `games/inception/js/tuning.js` (`T`), with on/off switches in `F`. Paths below are relative to `games/inception/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 130 ms jump buffer (a press just above the floor keeps the air jump), 200 ms action buffer cleared on pause, corner nudge 0.3 m, ledge catch 0.6 m, step-up 0.45 m, a hurtbox smaller than the body, 1 s mercy, generous use range. Channel progress survives interruption. `hero.js` `update`, `physics.js` `moveBody`, `sim.js` `stepMember` |
| Movement | Present. Jump set by height (2.7 m) and time to apex (0.36 s), variable height, 1.6× fall gravity, apex hang, 80 ms start, 60 ms stop, faster turnaround, 80% air control, an air jump, and a 170 ms dodge that carries speed and cancels strikes. `tuning.js` `gravity`, `physics.js` `walk`, `fall`, `hero.js` `startDash` |
| Response | Present. Movement and strikes answer on the step they are pressed. Fixed 60 Hz steps, newest direction wins, shaped stick with dead zone, optional hold to repeat, presses kept through hit stop. Hits are predicted locally online. Resolution, then the graphics tier, drops when frames run slow. `input.js`, `game.js` `update`, `wire.js` `Mirror.cmd`, `main.js` `govern`, `gfx/quality.js` `Governor` |
| Impact | Present. 45–110 ms hit stop, 70 ms flash, trauma shake, knockback, a flinch and spray off the coat, oversized bolts with muzzle flash, slow motion on perfect dodges and the Shade's fall, felled foes dropping and lifting away as ash. `game.js` `onHero`, `view.js` `handle`, `gfx/fx.js` |
| Animation | Present. Skinned 26-bone figures driven by motion capture: blended walk, jog and run, a distinct blow for each strike of the combo timed so contact lands within 90 ms of the press, held wind-ups, knockdowns and get-ups, crossfades, lean, heads turning to stare, spray and dust on landing, rain, snow and drifting motes. `gfx/actors.js`, `view.js` `drawActors`, `drawWeather` |
| Camera | Present. Frame-rate-safe follow, look-ahead, vertical follow on landing, weight toward foes, per-room framing, eased roll with gravity, a pull-back reveal when the city folds, a wider frame that keeps marksmen in view, and a faint handheld drift that the sway and shake settings remove. `view.js` `camera` |
| Sound | Present. A cue for every verb, varied pitch, rising ticks while channelling, panned warnings, a combat layer over each level's score, ducking, effects tuned to the score's key, the crew's cue slowed by depth, vibration. `cues.js`, `audio.js`, `synth.js`, `main.js` `score` |
| Fair fights | Present. Wind-ups of 400 ms or more with a floor marker and a sound; marksmen show their aim line and fire only from near the frame, with an edge warning otherwise. Two attackers at once, one when hurt. The first shot misses. One blow cannot fell a healthy thief. Strike magnetism. Six foes ask different questions. `sim.js` `stepFoes`, `shoot`, `view.js` `telegraph`, `hero.js` `hurt`, `startStrike` |
| Teaching | Present. The first bridge, false wall, gravity room and ice wall each come alone and unguarded before they are mixed with fights. Prompts match the device, the needed button glows, a waypoint leads on, light pillars mark goals, and a hint returns after 20 s stuck. `levels.js`, `guide.js`, `hud.js` `coach` |
| Mastery | Present. Deterministic simulation, close checkpoints, the cause of a fall named, perfect dodges, takedowns, perfect kicks, ranks, optional third whispers and hidden keepsakes. `game.js` `rescue`, `sim.js` `rankOf`, `pilot.js` |
| Reward | Present. Nested goals from a single hit to three contracts, rolling score, fanfare scaled to the event, four totems, role skills as moments of excess, and a choice between speed and rigging the level below. Ends on the synchronised kick. `hud.js`, `sim.js` `complete`, `main.js` `finish` |
| Interface | Present. One press to play, lagging health and boss bars, stun and held states drawn on foes, distinct silhouettes, auto-pause on tab loss, hints can be turned off. `hud.js`, `main.js` `bind` |
| Everyone can play | Present. Full remapping, hold to repeat, sliders to zero for shake and flashes, camera roll and distortion toggles, reduced-motion defaults, captions for key sounds, text size, hatched danger zones and labelled suspicion, unranked assists for damage and speed, five graphics tiers switchable in play. `ui.js` `buildSettings` |
| Making it good | Present. Timing rules tested at their edges, 30, 60 and 144 Hz compared, whole heists played by an autopilot, switches in `F`, live tuning through `?debug`. `tests/inception/feel.test.mjs`, `sim.test.mjs` |

Partly present: marks that stay (only folded and broken architecture persists), captions (key sounds only), pickups that fly to you. Skipped: wall jumps, grid and lock-delay patterns, moving platforms, rubber banding and hidden adaptive difficulty, which fight readable, repeatable ranked runs.

## Try by hand

- Run off a rooftop and jump late. `coyoteMs` and `jumpBufferMs` set how forgiving that is; `jumpHeightM` and `jumpApexS` shape the arc.
- Strike from a step too far away. `magnetRangeM` and `lungeMps` set the pull; `stopMs` in `strikes` sets the weight.
- Dodge through a red wind-up. `perfectDodgeS` and `dashIFramesS` set the window; `FOES.*.wind` sets the warning.
- Roll the atrium. `camRollS` sets how fast the view turns; `callDelayS` sets the wait before it does.
- Take the kick. `kickWindowS` and `kickPerfectS` set the timing.
