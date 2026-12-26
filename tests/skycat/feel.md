# Skycat feel review

**Feeling:** Skycat should feel like a plush daredevil who follows your thumb through a ring, chains a flip and a swat without missing a beat, then floats onto the bullseye.

Baseline: `f760e61`, Three.js, variable RAF step capped at 50 ms. References below are to the pre-change files in `games/skycat/` (`js/` omitted). **Present**, **partial**, **missing**, and **skip** group related patterns; skip means they fight a continuous, scored descent or need a different genre.

| Category | Findings |
| --- | --- |
| Response | **Present** immediate presses, few verbs, adaptive DPR (`main.js:327–355,1034–1042`). **Partial** input acknowledgement, late sampling: tricks read the last smoothed pose (`236–265`). **Missing** newest direction, round dead zone, fixed step (`357–380,690–704,1029–1059`). **Skip** enemy startup, menu repeat and aim smoothing. |
| Forgiveness | **Present** generous rings/loot, mercy invulnerability (`main.js:659–679,846–901`). **Partial** one shared wall-clock buffer checked before trick completion, thermal coyote time pays every step outside (`190–192,706–720,784–795,830–844`). **Skip** platform jumps, ledges, corners, wall reach, stored platform speed, motion sequences, grid turns and lock delay. |
| Movement | **Present** air control, momentum, chainable moves, chute cancels spin (`main.js:247–262,298–325,735–766`). **Partial** start/stop/reversal: two successive lags even under canopy (`700–704,745–748,762–765`). **Skip** jumping arcs, extra burst, slopes and surfaces. |
| Impact | **Present** hit marker, particles, sound and vibration (`main.js:207–218`, `world.js:421–438`). **Partial** slowdown rounded to display steps, additive random shake and full-screen flash (`main.js:201–205,1053–1055,1107–1111`). **Skip** recoil, muzzle flash, lasting debris, kill freezes. |
| Animation | **Present** spring follow-through, tilt, poses, wind idle and moving scenery (`cat.js:439–510`, `world.js:589–643`). **Partial** easing and frame-sampled ribbons (`cat.js:536–565`). **Skip** body scaling, gaze targeting and foot dust. |
| Camera | **Present** ramp and chase framing. **Partial** look ahead, smoothing and speed lens: chasing world position makes fast turns swing the entire view (`main.js:1083–1116`). **Skip** platform snap, dead zones, cutaways and enemy zoom. |
| Sound | **Present** verb cues, streak pitch, adaptive score, warning beeps and ducking (`audio.js:207–217,247–281,346–411,474–487`). **Partial** variation, refusal and haptic control (`main.js:218,264`). **Skip** rhythmic input delay and boss silence. |
| Fair fights | **Present** aim magnetism, protection, risk/reward and rubber banding (`main.js:274–294,659–679,851–880`, `world.js:614–630`). **Partial** hazard telegraphs, pity and pressure (`world.js:551–566`, `systems.js:70–98,182–210`). **Skip** invisible ranked help, attacking foes, offscreen fire, attack tokens, first misses and melee lunges. |
| Teaching | **Present** safe ramp, breadcrumbs, landmarks, consistent shapes (`index.html:60–76`, `world.js:191–238,463–482`). **Partial** difficulty staging and demonstration. **Missing** late hints. **Skip** locks, backtracking and shortcuts. |
| Mastery | **Present** retry, riskier paths, precision tiers, personal bests and cause of failure (`main.js:574–633`). **Partial** repeatability, rhythm and spacing (`main.js:515–558,769–795`, `world.js:454–480`); altitude bands give some release. **Skip** checkpoints or reclaiming a lost run. |
| Reward | **Present** nested goals, pickup pull, jackpots, short boosts, purchases, persistent progress and landing payout (`systems.js:14–23,69–98,137–140`, `main.js:585–621,853–901`). **Partial** proportional fanfare, visible upgrades. **Skip** hidden secrets or delaying the total. |
| Interface | **Present** quick start, collar, ribbons, silhouettes and contrast (`index.html:78–108`, `cat.js:510–565`, `world.js:152–157`). **Partial** menu response and safe pause (`main.js:502–513,1053–1067`). **Missing** explicit odds. **Skip** drain bars, undo, tactics previews and scene skipping. |
| Everyone can play | **Present** volume and visual alternatives (`index.html:26–60,95–98`). **Partial** redundant cues and text size. **Missing** remapping, hold alternatives, reduced motion and flash (`main.js:201–218`, `style.css:149–155`). **Skip** changing ranked speed/health. |
| Making it good | **Present** live diagnostics (`systems.js:229–260`). **Missing** central tuning, A/B switches and timing tests. **Skip** shipping debug stepping and a grey-box level. Watch a fresh player carve and chain before changing more. |

## Five hand checks, in priority order

1. Hold left, roll onto right and tap Trick immediately. Ease a thumb off centre without drifting. Adjust `input.deadZoneRatio` / `input.curvePower`.
2. Queue a directional flip and a swat just before recovery, then release both. Pause or deploy instead to cancel. Adjust `buffer.trickWindowSec` / `buffer.swatWindowSec`.
3. Reverse across a ring, then release over the bullseye. Adjust `handling.turnSec` and `handling.stopSec` before changing top speed.
4. Hold Grab through a thermal, skim its edge and leave. Check for one entry award and a short lift tail at 30/60/144 Hz. Adjust `timing.thermalGraceSec`.
5. Dive, reverse and deploy with and without **Reduce effects**. Check the cat stays in view; adjust `camera.followPerSec` if the rig swings too fast.
