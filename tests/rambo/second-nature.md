# Blood Yard controller review

**Feeling:** Rambo should feel like a heavy gun in quick hands: every strafe, turn and trigger pull lands when you mean it.

Baseline `f760e61`, paths relative to `games/rambo/`. Three.js, over-the-shoulder wave survival with live rivals. `js/main.js:104` caps variable simulation steps at 85 ms; shields use elapsed playing time. The repeated loop is strafe → aim → fire → recover or switch. No changes to the arena, damage, spread, assist, score or live format.

| Category | Before the pass |
| --- | --- |
| Forgiveness | **Partial.** A quick tap survives one input sample (`js/input.js:231`), not a busy gun (`js/engine.js:522`). Spawn mercy exists (`js/engine.js:318`); platform, jump and grid grace are unsuitable in this flat yard. |
| Movement | **Partial.** Immediate starts, stops, wall slides and saw retreats (`js/engine.js:477`, `js/rules.js:169`). Even a thumb resting just off centre moves at linear speed (`js/input.js:162`). No need to add inertia or a dash. |
| Response | **Missing** opposite-key priority and repeat timing that retains fractional seconds (`js/input.js:226`, `js/engine.js:222,492`). Hit stop skips all input (`js/engine.js:547`). Pointer deltas already apply without smoothing. |
| Impact | **Present.** Recoil, ejecta, sound, hit marks, persistent stains and a close-kill freeze (`js/engine.js:217,290`, `js/gore.js:247`). More hit stop on an automatic weapon is unsuitable. |
| Animation | **Present.** Movement, breathing, ribbon follow-through, recoil, pump, rev, warning and fall poses (`js/rambo.js:344`). |
| Camera | **Partial.** Collision-tested shoulder boom with exponential return, but random kick alters the actual shot ray (`js/engine.js:188,237`). Automatic framing would fight manual aim. |
| Sound | **Present.** Gun, rack, boost and hit layers, variable noise and continuous saw load (`js/audio.js:89,137,170`). Music belongs to the player. |
| Fair fights | **Present.** 740 ms warning, flank text, safe spawns, shield reflection, cover and muzzle checks (`js/npcs.js:173`, `js/hud.js:100`, `js/rules.js:47,220`). No hidden PvP help. |
| Teaching | **Partial.** Loadout guide, HUD hints, early shield and staggered first attacks (`index.html:159,183`, `js/npcs.js:68`); no separate practice room. |
| Mastery | **Partial.** Personal records and automatic respawns (`index.html:153`, `js/engine.js:334`); repeat cadence varies by display. |
| Reward | **Present.** Range, headshot and streak bonuses, wave healing, timed Swagger (`js/rules.js:150`, `js/engine.js:278,504`, `js/npcs.js:219`). |
| Interface | **Present.** One-tap start, optional online features, visible ammo, shield and cooldown, pause and rejoin (`js/main.js:66,145`, `js/hud.js:66`). |
| Everyone can play | **Partial.** Simultaneous touch, hold-to-fire and visual warnings; reduced motion only hides menu embers (`style.css:201`, `js/input.js:182`, `js/shaders.js:200`). No device vibration. |
| Making it good | **Partial.** Existing simulation, touch and browser tests (`tests/rambo/combat.test.mjs:19`, `tests/rambo/touch.mjs:8`); no shared A/B tuning or cross-refresh timing tests. |

## Try by hand

Change one switch in `games/rambo/js/tuning.js` at a time and reload. Compare with **Controls → Reduce effects** on and off.

1. Hold A, roll onto D and release D. Repeat with the arrow keys (`newestDirectionEnabled`).
2. Hold the M60 or saw through a long strafe. Listen for uneven repeats, especially at 30 Hz (`steadyCadenceEnabled`, `maxCadenceStepSec`).
3. Tap and release Fire just before the pump or reload finishes. Shorten `fireBufferSec` if the single queued shot feels late (`fireBufferEnabled`).
4. Rest a thumb, creep diagonally out of cover, then push to the rim. Adjust `stickDeadZoneRatio` for drift and `stickCurveExponent` for fine control (`precisionStickEnabled`).
5. Drag through a close kill toward the next target. Aim should keep moving while combat pauses for `killStopSec` (`liveAimEnabled`).
