# Golem Duel · feel checks

**Feeling:** a small, nimble knight reading a colossal, slow opponent and punishing every opening.

Priorities: an instant roll, telegraphs that can be read at a glance, strikes that land with weight, and a camera that keeps both fighters in view. Paths starting `game/` are in `source/`; `js/` is in `games/golem-duel/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 220 ms action buffer, hurtbox smaller than the body, 1.4 s mercy after a hit, a roll that clears one part of a blow clears the rest. `game/duel.blood` `knight`, `harm` |
| Movement | Present. 90 ms to full speed, 60 ms to stop, eased roll that carries speed, strike cancels the end of a roll, roll cancels a strike. `game/duel.blood` |
| Response | Present. Fixed 60 Hz with interpolation, first-step response, newest direction wins, taps shorter than a step are kept, shaped stick. `js/input.js` `sample`, `js/main.js` `frame` |
| Impact | Present. Hit stop by weight, trauma shake, flash, recoil, directional sparks, lingering scorch, slow motion on perfect dodges and the kill. `game/flow.blood` `react`, `game/fx.blood` |
| Animation | Present. Key poses per attack, IK legs, banking, spring-driven cloak, breathing, head tracking. `game/golem_rig.blood`, `game/knight_rig.blood` |
| Camera | Frames knight and warden together, anticipates raised fists and leaps, soft lock that yields to manual look. `game/flow.blood` `framing` |
| Sound | Present. A cue per verb, pitch variation, rising combo pitch, a warning tone that peaks as the blow lands, phase music, ducking, silence before phase two. `game/listen.blood`, `js/audio.js` |
| Fair fights | Present. Every mark is fixed for exactly 0.7 s, longer first wind-up, attack magnetism, no hidden adaptive difficulty. `game/duel.blood` `lock` |
| Teaching | Present. The first three attacks come in a fixed order; contextual hints fade once learned. `game/duel.blood` `choose`, `game/flow.blood` `teach` |
| Mastery | Present. Deterministic, instant retry, perfect dodges earn a double-damage riposte, cause of death shown, phase two practice. `js/main.js` `showResult` |
| Reward | Present. Rank, count-up, best time, opt-in fastest-kill board. `js/wire.js` |
| Interface | Present. One press to fight, trailing boss bar, riposte shown on the blade. `js/hud.js` |
| Everyone can play | Present. Remapping, hold to strike, shake and flash to zero, reduced-motion defaults, captions, larger text, vibration, unranked gentler warden and slower speed. `js/main.js` `buildSettings` |

## Try by hand

- Roll just as a slam lands. `ROLL_SAFE_S` and `PERFECT_S` in `game/tuning.blood` set forgiveness and the perfect window.
- Mash strike during an opening. `STRIKE_CHAIN_S` and `BUFFER_S` set the rhythm.
- If the camera feels far or cramped, change `CAM_BACK_M`, `CAM_HEIGHT_M` and `CAM_LENS_DEG`.
- Mouse and touch look speed: `mouseRadPerPx`, `touchRadPerPx` in `js/tuning.js`.
