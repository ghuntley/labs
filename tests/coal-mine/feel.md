# Hard Graft · hand checks

**Feeling:** Every lump costs real effort, and getting one awkward load up the hill intact feels absurdly, genuinely earned.

The slowness is the point, so the work is heavy while the controls stay prompt. Patterns that would remove the weight (dashes, snappy loaded movement, loot magnets, fast travel, skipping the haul) are left out on purpose. There is no combat. The most repeated actions are swinging the pick, fitting lumps and walking under load. Paths are under `games/coal-mine/js/`; numbers live in `tuning.js`.

| Area | Status and evidence |
| --- | --- |
| Response | Present: actions fire on press, taps between frames still count, newest key wins, radial dead zone, fixed 60 Hz steps, own pick work predicted online, refusals sound and explain, dynamic resolution. `input.js:30–70`, `main.js:425–485`, `live.js:104` |
| Forgiveness | Present: 260 ms swing buffer cleared on pause, padded aim on lumps, a walk key held on arrival is ignored, taps stand in for holds, drops snap to the nearest gap, undo, confirmation before abandoning a lump, 3 s of mercy after a fall, gentler balance on the first load. `sim.js:174,328,594,615`, `pack.js:101`, `ui/packui.js:161–255` |
| Movement | Present: 160 ms start and 140 ms stop when empty, stretching with load; pace, turn rate, stride and stamina follow weight, slope, mud, water, rubble and low roofs. `sim.js:830–960` |
| Impact | Present: 55–120 ms hit stop by strike quality, trauma shake, chips, dust, sparks, falling lumps that bounce, the weighbridge needle on a spring. `sim.js:687`, `gfx/view.js:125–180,335–360,609`, `gfx/fx.js:151` |
| Animation | Present: anticipation on the lift, trembling on overhold, two-bone IK keeping both hands on the haft, planted feet, stooping, leaning, breathing, idle glances, a load that rides loose. `gfx/miner.js:80`, `gfx/view.js:194–299,383` |
| Camera | Present: frame-rate-safe damping, a boom that ducks under roofs and the duct and follows inclines, optional auto-follow, a framed view for hewing in both orientations. `gfx/view.js:506–608` |
| Sound | Present: layered strikes, pitch variation without repeats, rising cleat notes on streaks, footsteps per surface and load, positional sound, breath and heartbeat, ducking, convolution reverb, a score with long silences. `audio/sound.js:73–277` |
| Fair play | Present: tipping is warned before a fall, every fall names its cause, spilled coal stays claimed, the hub referees shared cutting and pays helpers. `sim.js:1024–1060`, `pit.js` |
| Teaching | Present: one objective at a time, a marker that follows the road, modest first lumps, context prompts, advice after repeated weak swings or a first fall, locked districts visible early. `ui/hud.js:209–242,370`, `pit.js:52` |
| Mastery | Present: a narrow perfect band, a moving cleat, streaks, deliberate overloading, splitting big lumps, full courses and full frames, a heaviest-load record. `sim.js:648–705`, `pack.js:150` |
| Reward | Present: nested goals from one lump to one tonne, an itemised docket that counts up, promotions, visible kit upgrades, crew works that change the mine. `ui/hud.js:108`, `career.js`, `pit.js:73` |
| Interface | Present: one click to play, live preview of weight, balance, pay and pace, lagging damage bars, autosave on pay, a quick restart from the tally. `ui/packui.js:310–340`, `ui/hud.js:313` |
| Everyone can play | Present: key rebinding, gamepad, touch, keyboard packing, drag or tap-tap, shake, flash, sway and vibration to zero, reduced motion, sound captions with direction, separate volumes, interface size, brightness, assists for swinging, holding and balance, crosses on invalid cells. `ui/menu.js:18–44` |
| Making it good | Present: switches in `F`, timing tests, a bot that plays every district, fixed-step capture. `tests/coal-mine/sim.test.mjs`, `trailer.js` |

## What to try

- Swing ten times at the first face. `liftSec` sets the rhythm; `cleanFrom` and `cleanTo` set how forgiving it is. `lumpWork` in `coal.js` sets how many swings a lump takes.
- Carry about 25 kg home. `speedLossAtComfort` and `haulDrainPerSec` decide how punishing that is.
- Cross the rubble west of the first junction under load. Tune `kickRubble`, `leanInstability` and `braceAccel`.
- Drop a lump slightly off a gap. The reach in `snap` (`pack.js`) controls the forgiveness.
- On a phone, walk and look together. Adjust `stickDeadRatio`, `stickRadiusPx` and `touchLookRadPerPx`.
- Turn on Steady swing and Press once for held jobs, and play a load with shake and sway at zero.
- With a second player, cut the same lump, then lend them a shoulder on the way up.
