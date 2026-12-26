# Doof Screen feel review

The pole should feel top-heavy but catchable, and each meme tap should land on the beat you meant.

Baseline before polish, paths relative to `games/doof-screen/`. **+** present, **~** partial, **−** missing, **–** not suited to this loop. Priorities in bold. The two repeated actions are steering continuously against a falling pole and answering up to 30 calls per minute.

| Area | Evidence and decision |
| --- | --- |
| Forgiveness | `set.js:76–85,127–158` + bonk immunity and generous pack contact; − **one early tap for the next call** (presses after a hit only swap pixels). – Jumps, ledges, walls, platforms, motion combos, grids and piece locking. |
| Movement | `set.js:109–128` + impulse, sustained torque and carry; ~ one damping rate even during a reversal. **Brake faster only under opposing pressure**; keep drift, tape and crash risk. – Jump arcs, slopes, surfaces, bursts and move chains. |
| Response | `main.js:149–197,244–252` + pointer-down, few verbs, fixed 120 Hz physics; ~ samples the latest hold for the whole preceding render interval and grades taps on the previous tick. − **Newest direction wins** and **shaped drag**. `venue.js:327–333` + cached, slower scenery. – Repeat fire, stick aiming, delaying actions. |
| Impact | `set.js:128–139`, `rig.js:151`, `venue.js:200–231` + recoil, particles and layered feedback; ~ full-screen tint has no off setting. – Freeze, shake, projectiles, debris, kill effects and slow motion compete with the beat. |
| Animation | `rig.js:53–65,104–114`, `main.js:237–242`, `pixels.js:104–201` + lean, swaying cables, distinct poses, idle motion and eased verdict; – stretching the rigid panels, gaze and foot dust. |
| Camera | `rig.js:80–114` + composition keeps the rig inside the screen and below the cue. – Follow, zone, zoom, look-ahead, platform and reveal moves would destabilise a fixed gauge. |
| Sound | `effects.js:3–50`, `main.js:104–111` + varied one-shots and mute; ~ some verbs share a click. – Music layers, ducking, pitch chains, vibration or sound-only warnings; keep timing visual. |
| Fair fights | `set.js:116–122`, `main.js:225–231` − **readable warning before the shove**, not just after. – Combat rules, hidden help, random mercy and rubber-banding on shared scoreboards. |
| Teaching | `set.js:45–54`, `index.html:107–114` + gentle opening, lit targets and consistent calls; ~ instructions don't demonstrate timing. – World navigation, locks, checkpoints and failure hints during a one-minute set. |
| Mastery | `set.js:29–33,37–57,103–107`, `main.js:87–101,124` + seeded rules, beat subdivisions, wide Good/narrow Perfect, optional packs, bests, reasons and retry. – Traversal, recovery missions and mid-set restarts. |
| Reward | `set.js:13–27,86–106`, `venue.js:200–214` + streak, mates, upgrades, credit choices and sunrise bonus. – Random bonuses, secret paths, flying pickups, powers or delayed counters that obscure the real total. |
| Interface | `main.js:66–80,198–235`, `style.css:98–133` + instant play, named and pictorial cues, contrast, state on rig and gauge, pause; ~ intent of upcoming events missing. – Undo, cutscene skipping and delayed health drain. |
| Everyone can play | `index.html:46–86`, `style.css:14–24,111–137` + large dual inputs, tap or hold, visual equivalents; ~ colour-coded balance has text; − reduced motion/flash, rebinding and text scale. Prioritise zero flash and still scenery over more effects. |
| Making it good | `set.js:1–4,109–140`, `tests/doof-screen/set.test.mjs:31–139` + headless repeatable runs; − central tuning and comparison switches. Use timed replays instead of a public debug mode; watch new players before further tuning. |

## Hand checks

In `games/doof-screen/tuning.js`, compare one `Enabled` switch at a time. Roll A onto D, then release D without lifting A. Try the same with two thumbs and a third finger on the deck. Drag a few pixels, then to full travel (`dragDeadZoneRatio`, `dragExponentUnitless`). Hold against a fast lean and release before centre (`counterTorqueRatio`). Answer the first call, then tap and release the previewed meme just before the bar changes (`callBufferSec`). On the second bar, try bracing in the arrow direction before the gust (`warningLeadSec`). Repeat with motion off: the same timing and points should still be available.
