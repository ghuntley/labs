# Hands On · feel checks

**Feeling:** your own hands, unhurried and believable, handling familiar things on a quiet evening with friends.

Priorities, in the order players meet them: a reach that starts the moment you ask, fingers that close convincingly on each object, a controller whose sticks and triggers answer under your thumbs, and a catch that feels fair. Paths are relative to `games/hands-on/js/`. Numbers live in `tuning.js`; `FX` there (and **Settings → Animation layers**) switches individual layers.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Presses during a pickup or recovery are buffered, a catch counts 200 ms early or 100 ms late, rings have grace, the beam cone is wide, small objects get a minimum pick radius. `actor.js` `judgeCatch`, `holdLoop`; `drone.js`; `main.js` `pickAt` |
| Movement | Present. Minimum-jerk reaches, toss defined by height and time to apex, drone starts quickly and stops quicker, chained tosses, early exit from recovery. `motion.js` `minJerk`; `actor.js` `toss`, `goHome` |
| Response | Present. 120 Hz fixed step, a sound and motion on the same step as input, refusal cue and shake, newest key wins, shaped sticks, touch acts on press. Anticipation on the player's own reach is kept on purpose, at 12 mm, because believable hands are the point. `main.js` `use`, `refuse`; `input.js` |
| Impact | Present. Light trauma shake, trigger kick, spring dip on lift and catch, particles and shock rings, brief slow motion on the last goal. Hit stop skipped: it fights the calm. `camera.js` `kick`; `main.js` `onMine` |
| Animation | Present. Pre-shaping, staggered finger closing, grips solved against each surface, follow-through, drone lean, breathing, sway, fidgets, companions who look at what they hold, steam. `hands.js`; `grip.js`; `actor.js` `fidget`; `avatar.js` |
| Camera | Present. A framing per activity, gentle look-ahead toward the drone and ball, frame-rate-safe damping, drag to look. `camera.js` |
| Sound | Present. A cue per verb, pitch variation, rising notes for streaks and sparks, chimes in the key of the score, a livelier layer while flying, ducking, vibration. `synth.js`; `audio.js` |
| Fair fights | Mostly not applicable. Companions give an 8 s head start on the golden star; perfect catches pay double. No hidden adaptive difficulty. `table.js` `update` |
| Teaching | Present. The first evening introduces one verb at a time, the first ring sits straight ahead, later rings alternate height, contextual hints return after 10 s, free play is the sandbox. `goals.js`; `hud.js` `hintFor` |
| Mastery | Present. Deterministic handling, perfect-catch window, streak bonus, "Too early" and "Too late" feedback, personal best. `actor.js`; `main.js` `finish` |
| Reward | Present. Rolling score, sparks fly to the drone, three sizes of celebration, shared glow as a burst of power, a keepsake in the drawer. `hud.js` `score`; `main.js` `award`, `onTable` |
| Interface | Present. One press to play, state shown on the objects (coffee level, controller light, lamp), others' targets kept faint, auto-pause on tab loss. `station.js`; `main.js` `onHide` |
| Everyone can play | Present. Remapping, shake and flash to zero, reduced-motion defaults, captions, larger text, automatic catching, catch window shown by shape and width as well as colour. `main.js` settings |
| Making it good | Present. Autopilot runs, continuity checks on every hand motion, layer switches, slow motion, adaptive resolution. `tests/hands-on/hands.test.mjs`, `rules.test.mjs` |

## Try by hand

- Pick up the controller and put it down. If it drags, lower `reachSecPerM` and `padLiftSec`; if it feels weightless, raise `liftDipMps`.
- Toss and catch ten times. Widen `catchWindowSec` or `catchLateSec` if misses feel unfair; raise `tossApexSec` for a floatier arc.
- Fly through five rings. Tune `droneSpeedMps`, `droneAccel` and `ringGraceM`.
- Beam in sparks. `beamRangeM` and `beamConeRad` set how forgiving the aim is.
- Switch layers off under **Settings → Animation layers** and watch the same reach in slow motion.
