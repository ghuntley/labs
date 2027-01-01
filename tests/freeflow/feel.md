# Freeflow · feel checks

**Feeling:** an unstoppable martial artist flowing from foe to foe across the ground and the sky, where every blow lands hard enough to break mountains.

Priorities, in order of how often they happen: striking, countering and evading, energy attacks, flight. Paths are relative to `games/freeflow/`. All numbers live in `engine/js/tuning.js`. `RULE_SWITCHES` and `FEEL.on` turn single patterns off, and the pause menu's **Tuning bench** exposes both.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. One queued action (`bufferTimeSec`) survives the current move and is cleared on hit, death and pause. Wide target cone, generous contact slack for the player, smaller player hurtbox (`hurtScale`), mercy time after crowd hits, extra time to deflect bolts. Coyote time and jump buffering do not apply because flight replaces jumping. `engine/core/src/combat.rs` `control`, `select`, `contact`, `apply_hit` |
| Movement | Present. Quick start and quicker stop, faster reversals, carried momentum, boost and evade as burst moves, slope snapping, lighter gravity early in a launch, movement and defence cancel recovery. `engine/core/src/world.rs` `locomote`, `combat.rs` `control` |
| Response | Present. Actions fire on press in a fixed 60 Hz simulation with interpolation. Light strikes start in 0.07 s and lunges arrive mid-swing. Newest direction wins, shaped stick, refusals are named, online hits show their reaction at once, adaptive resolution. `js/input.js`, `engine/js/scene.js` `frame`, `combat.rs` `apply_hit` |
| Impact | Present. Per-move hit stop doubled on knockouts, trauma shake, hit flash, knockback, directional sparks, lens kick, slow motion on perfect defence and the last blow, craters, scorch and rubble that stay. `combat.rs` `apply_hit`, `engine/js/effects.js`, `engine/js/scene.js` `direct` |
| Animation | Present. Anticipation, contact and follow-through poses, lean and bank in flight, head tracking, facial expressions, breathing, simulated tails, capes and sashes, dust on landing. Squash and stretch is left out to suit realistic bodies. `engine/js/animator.js`, `engine/js/poses.js` |
| Camera | Present. Frame-rate-safe follow with lookahead, framing of the crowd and the locked rival, wider lens at speed, terrain and prop avoidance, staged shots. `engine/js/camera.js` |
| Sound | Present. A cue for every verb, variants and pitch jitter, rising pitch with the combo, ducking, voice limits, music that follows the fight and falls quiet before the transformation, haptics. `js/synth.js` `cueFor`, `js/audio.js` |
| Fair fights | Present. Shape-coded telegraphs of about 0.6 s, attack tokens, a delay for off-screen attackers, a warning first shot from each grunt, relief at low health, a tougher last sliver and no one-hit knockouts outside live duels, a cap on stunlocks, foes with different answers. `engine/core/src/ai.rs` `think`, `windup`, `energy.rs` `fire` |
| Teaching | Present. The first wave is gentle, each Ginyu member introduces one idea, hints appear in context and return after repeated failures, and Training is a safe room. `content/dbz/encounters.json`, `js/hints.js`, `js/hud.js` `teach` |
| Mastery | Present. Critical strikes for rhythm, perfect counters and evades, multi counters, variety bonus, checkpoints, quick retry, three difficulties, and a results screen that names what beat you. `combat.rs` `start_attack`, `do_counter`, `js/main.js` `finish` |
| Reward | Partly present. Rolling score, finishers, transformations, letter grades, ranks and a planet-splitting ending. Transformations mostly raise numbers. There are no secrets or unlocks. `js/records.js`, `engine/js/endings.js` |
| Interface | Present. One press to fight, lagging health bars, aura and rim light that show state on the body, a target preview, off-screen arrows, auto-pause, skippable stages and ending. `js/hud.js`, `js/main.js` |
| Everyone can play | Present. Rebinding with swaps, toggle charging, hold to strike, beam struggles won by holding, shape-coded warnings, shake, flash and vibration to zero, reduced-motion defaults, a cap of three flashes a second, assists, captions, interface scale, touch and gamepad. Gamepad buttons cannot be remapped. `js/panels.js` `settings` |
| Making it good | Present. Live tuning, slow motion and switches in the Tuning bench, headless autopilot runs, deterministic replays and frame stepping in `?trailer=1`. No human playtest yet. `js/panels.js` `tuning`, `tests/freeflow/core.test.mjs` |

## Try by hand

- Open Training and chain strikes. `reachOpenM`, `reachFlowM` and `coneDeg` set who gets picked. `lungeSpeedMps` sets how fast you arrive.
- If combos drop between foes, raise `comboTimeoutSec`. If criticals feel random, widen `critWindowSec`.
- If counters feel unfair, raise `telegraphScale` or lower `meleeTokens`.
- If hits feel soft or sluggish, change `hitstopScale` and `traumaHit`.
- If the camera swims, raise `camFollowK` and `camTurnK`.
- If crowds overwhelm you, lower `aggression` or raise `attackGapSec`. `DIFFICULTY` holds the three presets.
