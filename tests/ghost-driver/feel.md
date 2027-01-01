# Ghost Driver · feel review

**Feeling:** An untouchable apparition in a red supercar, toying with the highway patrol at impossible speed on a moonlit coast.

Priorities: steering that answers at once, a vanish that forgives late presses, attacks you can read, a surge that feels like breaking physics, and a quick retry. Numbers live in `games/ghost-driver/js/tuning.js` (`T`) with switches in `F`. Paths are relative to `games/ghost-driver/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Vanish is buffered 200 ms and still counts 110 ms after impact. The hurtbox is 72% of the car's width, glancing corner hits slide off, wisps have a wide pickup radius. 1.3 s mercy, 350 ms grace on reappearing, and no single hit ends a run from above 30 presence. `sim.js` `stepPlayer`, `stepTraffic`, `hurt` |
| Movement | Present. 110 ms to full steer, 90 ms to stop, 1.9× on reversal. Surge kicks instantly and excess speed bleeds off. A feint chains into a burst. Jump patterns don't apply. `sim.js` `stepPlayer`, `feint` |
| Response | Present. Velocity changes on the first step, fixed 120 Hz steps, newest key wins, shaped stick, a tap gives a 450 ms surge. Dynamic resolution. `input.js`, `main.js` `stepFixed`, `govern` |
| Impact | Present. Hit stop, trauma shake, hit flash, knockback, sparks, tumbling burning wrecks, slow motion on perfect vanishes and heavy takedowns in solo. `view.js` `handle`, `boom` |
| Animation | Present. Body roll, yaw and pitch, counter-steer in drifts, stretch on surge, tyre smoke, afterimages. `view.js` `drawHero` |
| Camera | Present. Frame-rate-safe follow, look into bends, wider lens and pull-back with speed, extra room when a cruiser winds up alongside, dashcam opening. `view.js` `updateCamera` |
| Sound | Present. A cue per verb, varied pitch and variants, wisps climb a C minor scale, a distinct warning per attack, ducking, five music layers, drums drop out before the last fence, vibration. `cues.js`, `audio.js`, `synth.js` |
| Fair fights | Present. 0.8–0.9 s telegraphs with ground markings, attack tokens, the first attack misses, off-screen markers, adaptive pressure, less damage early. Each pursuer asks a different question. `sim.js` `windup`, `pressure`, `hud.js` `draw` |
| Teaching | Present. Only cruisers in Malibu; interceptors, roadblocks, the helicopter and armored trucks arrive one chapter at a time. Wisp trails mark the open lane. Device-aware prompts. `road.js`, `main.js` `teach` |
| Mastery | Present. Deterministic traffic, retry from the current chapter, perfect vanishes, untouched bonus, ranks, endless nights, named cause of loss. `main.js` `finish` |
| Reward | Present. Chain multiplier, magnetised wisps, rolling score, rifts, possession, unlockable finishes and start points. `sim.js`, `main.js` `buildGarage` |
| Interface | Present. One press to drive, skippable intro, lagging presence bar, feint ring beside the car, auto-pause. `hud.js`, `main.js` |
| Everyone can play | Present. Remappable keys, toggle or automatic surge, sliders for shake, flash and motion down to zero, half damage, slower speed, captions, shapes and text beside every colour. `main.js` `buildSettings` |

Try by hand: weave through traffic, vanish just as a cruiser lunges, and hold brake for a feint. If steering feels loose change `steerMps` or `steerAccelSec`; if perfect vanishes feel strict change `perfectVanishSec`; if surges are too rare change `surgeDrainPerSec`.
