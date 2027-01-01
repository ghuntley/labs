# Tusk & Chain · feel review

**Feeling:** A chained brute with an MMO veteran's hands: pick a target, land the rotation, step out of the red and hear ten thousand voices roar.

Priorities: abilities that answer the key press, targeting that picks what was meant, readable ground attacks, heavy contact, and a short road back after a wipe. Numbers live in `games/orc-gladiators/js/tuning.js` (`T`), switches in `F`. Paths are relative to `games/orc-gladiators/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. One queued ability in the last 400 ms of the global cooldown or a cast (`queueMs`), cleared on pause and death. 120 ms jump buffer. 1.5 m range slack, 0.35 m grace at telegraph edges, invulnerability while evading and after reviving. `game.js` `use`, `move`; `sim.js` `use`, `stepTeles` |
| Movement | Present. 70 ms to speed, 60 ms to stop, doubled on reversal. Jump derived from height and apex time, faster fall, 70% air control. A 6 m evade that carries speed out and breaks roots. `game.js` `move`, `JUMP` |
| Response | Present. Commands run inside the input event and are drawn the same frame; wind-ups are skipped for the player. Fixed 20 Hz rules with interpolated drawing and per-frame player movement. Newest key wins, shaped stick, optional hold to repeat, rate-limited refusals with a reason. Online, animation, cooldowns and cast bars are predicted. Adaptive resolution. `game.js`, `input.js`, `main.js` `act`, `perf` |
| Impact | Present. 35/75/110 ms hit stop on attacker and victim, hit flash, trauma shake, knockback, directional sparks and blood, oversized projectiles, lingering corpses and stains, slow motion on a champion's death. `view.js` `onHit`, `onDie`, `applyShake` |
| Animation | Present. Keyframed two-bone IK poses per weapon and per enemy attack, cross-fades, spring-driven hair and cloth, verlet capes, lean, head tracking, idle glances, landing dip and dust. `anim.js`, `actor.js` |
| Camera | Present. Frame-rate-safe follow, slight weight toward the target, wider framing for champions, kept inside the walls, occluding allies dithered out, optional lens kick. `view.js` `updateCam` |
| Sound | Present. A cue per verb with variants and pitch jitter, panning, separate warnings for danger and interruptible casts, three scores by situation, ducking under stingers and voices, crowd bed that follows excitement, heartbeat at low health, vibration. `cues.js`, `audio.js` |
| Fair fights | Present. Every special attack is telegraphed 0.7 s or more. At most two ordinary wind-ups on one hero. Spawn grace. Auto-targeting (switchable) and automatic pick of an interruptible caster. Off-screen threat markers. Ten foe types with distinct jobs. `sim.js` `crowded`, `foeStart`; `game.js` `aim` |
| Teaching | Partly present. Abilities unlock one at a time; the first wave comes through one gate with one foe type. One-shot contextual hints in the device's own terms, and a late nudge when idle. No separate tutorial. `hud.js` `hint` |
| Mastery | Present. Deterministic rules, perfect evades, interrupts on half cooldown, speed grades, checkpoints after each champion, cause of death named, instant retry. `sim.js` `dodged`, `endWave`; `main.js` `finish` |
| Reward | Present. One of three boons per wave, talents that change abilities, visible gear tiers, rolling gold, level-up pillars, coin showers, the Crowd's Roar as a burst of excess power. `view.js`, `looks.js`, `hud.js` |
| Interface | Present. One press to play or continue, lagging health bars, proc glows on the bar, buffs shown on the body, autosave each wave, auto-pause when hidden. `hud.js`, `main.js` |
| Everyone can play | Present. Full key remapping, gamepad and touch, sliders to zero for shake and flashes, reduced-motion defaults, captions, interface size, hatched telegraphs and marked cast bars, blood toggle, three difficulties and unranked assists. `ui.js` |
| Making it good | Present. Timing edges, 30/60/144 fps and whole autopiloted runs in `tests/orc-gladiators/sim.test.mjs`; live tuning through `?debug` (`OG.T`, `OG.F`). |

Skipped: coyote time and ledge patterns (flat floor), variable jump height (cosmetic MMO hop), hidden adaptive difficulty.

## Try by hand

- Tap W and release. Adjust `accelS` and `stopS`.
- Mash 1 through a fight. `queueMs` and `gcdS` set the rhythm.
- Evade a slam at the last moment: `rollDistM`, `rollS`, `perfectDodgeMs`.
- Tab through a pack: `tabConeDeg`, `tabRangeM`.
- If blows feel light or sluggish, change `hitStopHeavyMs` and `shakeMaxM`.
- If the party carries you or folds, change `allyPower`, `foeHp` and `bossDmg`.
- Check touch layout and frame rate on a real phone.
