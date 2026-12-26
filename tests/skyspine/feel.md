# Skyspine feel review

Skyspine should feel like carving a narrow ridge at speed, popping off the lip on cue, and landing a combo you chose.

Baseline: `af461ea`, Three.js/WebGL2, 120 Hz fixed steps. References below are to that revision under `games/skyspine/` (`js/` for modules). The repeated sequence is steer → preload → release → layer moves → land. Keep the seeded line, jump sizes, risky late taps and live pose format. No stops for effects or hidden assists against other riders.

| Area | Present | Partial or missing | Not a fit |
| --- | --- | --- | --- |
| Response | Fixed steps and immediate tap edges (`main.js:302–308`, `input.js:48–72`), adaptive pixels (`view.js:86–96`), four verbs, radial stick (`input.js:30–39`), held repeats (`race.js:89–116`) | Opposite keys cancel (`input.js:22–29`); pre-lip taps get no answer (`race.js:211–212`) | Enemy startup, aim sampling, menu key repeats |
| Forgiveness | Dominant-axis moves, forgiving upright angle and reset immunity (`race.js:21–41,185–192`) | Pump only before lip, no late release (`race.js:146–164`); action queue only in flight (`race.js:89–103`); rock box is wider than the rock (`race.js:71`, `terrain.js:182`) | Platform, wall, corner, dash, pickup, grid and lock rules; a landing jump buffer would turn releasing aerial tuck into another hop |
| Movement | Variable preload, ballistic arc, airborne corrections, slopes, speed carry, boost, distinct rough/deck grip, overlapping moves (`race.js:123–177,194–212`) | Two smoothing stages delay countersteering. At 26 m, steer right 0.25 s then coast 0.25 s: x goes from 0.42 to 0.96 m **after** release (`race.js:197–206`) | Jump redesign, faster falls, extra hang, dash and early rotation cancels would change clearances or remove commitment |
| Impact | Contact dust, bank and fall cues across motion, text and sound (`valley.js:178–219`, `main.js:271–289,309–313`) | Ground shake is unconditional (`view.js:183`) | Combat flashes, recoil, hit stop, slow motion, gun effects and persistent debris |
| Animation | Eased poses, lean, landing compression and articulated contact (`bike.js:109–122,204–232`), active scenery (`valley.js:56–86`) | No secondary body follow-through | Idle/eye loops and cartoon stretch on a moving bike |
| Camera | Look ahead, exponential pitch follow, aerial framing, speed lens and rear view (`view.js:150–212`) | POV inherits full rotations; no steady option | Platform snapping, dead zone, room zones, reveal cuts |
| Sound | Variable surface noise, jump/spin/catch, bank and crash cues (`audio.js:39–82`) | Sheep warning comes at the crossing; no refusal or streak audio (`main.js:309–315`) | Music layering, ducking, musical sync, dramatic silence and rumble |
| Fair fights | Visible hazards, risk pays on clean touchdown, AI-only pack spacing (`race.js:65–73,123–142,230–243`) | No advance flock telegraph beyond the herd itself (`valley.js:70–86`) | Damage, attacks, aim help, luck, enemy roles, adaptive pressure and live rubber banding |
| Teaching | Pacers demonstrate launches; ramp chevrons, striped gates, landmarks and consistent sectors (`terrain.js:57–88`, `course.js:25–42`) | Intro and contextual prompts, but no practice area, graduated lessons or late hints (`index.html:83–95`, `main.js:272–279`) | Keys, locks, backtracking and shortcuts |
| Mastery | Repeatable layout and arcs, jumps spaced in sectors, optional combos, exact fall reason and in-place retry (`course.js:27–42`, `race.js:123–166,184–190,213–223`) | Retry takes 1.12 s; best distance only at splits/end (`main.js:110–113,315–320`). No longer intensity phrases | Resource recovery or level checkpoints on an endless run |
| Reward | Air, combo, split and best goals; proportional feedback and a brief speed reward (`race.js:123–142`, `main.js:185–204,271–289`) | No special ending beyond banking a run | Count-up delaying telemetry, pickups, surprise drops, secrets, builds or permanent power differences |
| Interface | One press, charge on bike and HUD, contrast, risk text, pause, instant restart (`index.html:30–83`, `main.js:219–240,262–289`) | Small labels, limited menu feedback and only split saves | Health bars, undo, cutscene skips |
| Everyone can play | Aliases, held repeats and written cues beyond colour (`input.js:1–12`, `main.js:272–289`) | No reduction for shake, speed lines, zoom or inversion (`view.js:183–212`, `style.css:103–121`); no rebind, text scale or alternative hold | Speech captions and time scaling a live race |
| Making it good | Isolated simulation and deterministic stepping (`race.js:180`, `tests/skyspine/touch.mjs:125–149`) | No shared tuning switches. Use the hand checks below with new riders; automated timing isn't a feel verdict | Shipping debug overlays |

## Compare one switch at a time

Use `games/skyspine/js/tuning.js`. Reload between trials, leaving the course and launch constants unchanged.

1. Hold A, press D, tap Flip, release D. Look for immediate right selection and a return to left.
2. Tap and release both aerials a little before the first lip. Change `aerialBufferSec` if taps vanish or old orders fire.
3. Keep Tuck down through the lip, then release just after it. Change `pumpGraceSec` if the catch feels too broad or too narrow.
4. Make small corrections on the timber deck and reverse before the edge. Adjust `carveStopSec` first for overshoot. The 26 m test above now peaks about 0.08 m beyond the release point; total travel at 0.5 s is still about 0.96 m.
5. Compare a backflip in both camera modes with Reduce motion on and off. The horizon can stay level without changing the stunt, score or wire pose.
