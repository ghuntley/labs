# Aeon Requiem · hand checks

**Feeling:** A 16-bit adventure that remembers you: unhurried wandering between ages, then battles where every blow lands with weight and every choice has time to breathe.

Priorities: walking that never snags, menus that answer at once, readable telegraphs, blows that land on the frame the number appears, and no grinding. Jumping, coyote time and aim assist do not apply. Numbers and per-pattern switches live in `games/chrono-fantasy/js/tuning.js`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present: corner slip (`nav.js` `move`), 180 ms interact buffer (`game.js` `key`), generous pick radius (`field.js` `pick`), queued battle commands and retargeting (`battle.js` `command`, `targetsFor`), one last stand per hero per battle (`hurt`). |
| Movement | Present: 60 ms start, 50 ms stop, faster reversal, facing hysteresis, stick dead zone and curve, followers on the leader's trail (`nav.js`, `field.js` `follow`). |
| Response | Present: seconds-based steps with capped catch-up (`main.js`), immediate menu response and a pending state for hub commands (`arena.js` `issue`), remembered cursor. |
| Impact | Present: tiered hit stop, flash, knockback, trauma shake, slow motion on the last kill, lagging health bars, numbers timed to the effect's own impact (`arena.js` `impact`, `fell`). |
| Animation | Present: walk cycles, wind-up, dash, strike, cast, hurt, weak and cheer poses, idle breathing, weather and wandering townsfolk (`sprites.js`, `arena.js` `actors`, `render.js`). |
| Camera | Present: damped follow with look-ahead, glide into battle framing, tall props fade over the arena, dialogue moves off the actors (`field.js` `camera`, `arena.js` `layout`, `game.js` `director`). |
| Sound | Present: 22 original streamed tracks with crossfades, pitch variation, voice caps, panning and ducking under heavy hits (`audio.js`, `songs.js`, `sfx.js`). |
| Fair fights | Present: visible roaming foes with an alert and a leash, grace after battles, 3+ second telegraphs naming the counter, area previews that use the real geometry (`field.js` `live`, `arena.js` `under`, `battle.js` `enemyThink`). |
| Teaching | Present: one tip per new idea, a forgiving mech prologue, damage estimates on targets, an objective guide and an idle hint (`game.js` `TIPS`, `hud`). |
| Mastery | Present: timed strikes and guards, weaknesses, charge breaks, held turns for combos, relics, New Game+ and the early bell (`battle.js`). |
| Reward | Present: count-up results, level and spell unlocks, chests, catch-up experience, deeds that change later ages and the epilogue (`menus.js` `showResults`, `battle.js` `rewards`, `story.js` `epilogue`). |
| Interface | Present: skippable scenes, instant retry, auto-battle and speed, autosave, cursor memory (`ui.js`, `game.js` `defeat`). |
| Everyone can play | Partial: keyboard, mouse, touch and gamepad; Wait mode by default; story assist; optional timed strikes; text speed; separate volumes; shake and flash down to zero, lowered for reduced motion; elements carry shapes. No custom rebinding (`menus.js` `settingsBody`). |
| Making it good | Present: cached procedural art, adaptive quality, frame-rate and balance tests, real touch and two-profile browser tests (`tests/chrono-fantasy/`). |

Walk diagonally into a fence post and along a doorway; raise `cornerSlipPx` if you snag. Press E just before reaching someone (`interactBufferMs`). In battle, strike as the ring closes and adjust `timingWindowMs` and `timingPerfectMs`. If turns drag, raise `atbFillPerSec`; if telegraphs feel rushed in Active mode, lengthen `chargeSec`. Compare the same fight with shake and flash at zero. Check latency and safe areas on real iPhone hardware as well as emulation.
