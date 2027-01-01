# World of Bloodcraft feel review

World of Bloodcraft should feel like a classic tab-target MMO squeezed into one evening: pick a foe, spend blood with intent, and walk out of the red with friends beside you.

Three.js r170 over plain ES modules. The hero steps at 60 Hz or finer; the shared realm steps at 10 Hz. The repeated sequence is target → build essence → spend essence or health → leave the telegraph → loot. Paths are under `games/bloodcraft/src/`.

| Area | Present | Partial or missing | Not a fit |
| --- | --- | --- | --- |
| Response | Fixed substeps (`main.js:266`), buttons fire on press (`input.js:83`), newest key wins (`input.js:117`), radial dead zone (`input.js:16`), refusals shake and sound (`game.js:328`), adaptive resolution (`gfx/view.js:88`) | Online damage is predicted on the bar but the kill waits for the hub | Aim sampling, held menu repeats |
| Forgiveness | 350 ms action queue (`game.js:328,824`), coyote time and jump buffer (`game.js:909`), range slack, melee lunge and auto-approach (`game.js:328`), telegraphs shrink 0.35 m for players and the soak grows 0.6 m (`realm.js:544`), loot magnet (`game.js:957`), padded screen picking (`gfx/view.js:539`) | Auto-approach walks in a straight line and can snag on a trunk | Wall jumps, ledge catches, corner correction |
| Movement | 90 ms start, 60 ms stop, doubled reversal (`game.js:855`), faster fall, sidestep with carry (`game.js:471`), out-of-combat stride, casting while moving | No variable jump height | Wall running, momentum platforming |
| Impact | Hit stop on bodies only (`gfx/view.js:151`), flash, knockback, trauma shake, blood decals, slow motion on an offline victory (`gfx/view.js:154`) | Ranged hits land before the bolt arrives | Recoil, muzzle effects |
| Animation | Poses reach full extension in 60 ms, squash springs (`gfx/actor.js:48`), idle glances (`gfx/actor.js:87`), spring capes (`gfx/actor.js:149`), wind and drifting embers | No foot placement on slopes | Frame-by-frame sprite work |
| Camera | Exponential follow, softer vertical follow, wall pull-in, boss pull-back, speed lens (`gfx/view.js:488`), dithered occluders and faded companions | No lock-on framing | Dead zones, room cuts |
| Sound | Layered score per area and danger (`audio.js:139`), ducking (`audio.js:61`), pitch jitter, voice cap, rising pickup chimes, warning cues (`audio.js:186`) | No ambient beds per area | Beat-matched actions |
| Fair fights | Ground telegraphs of 1.3–4.5 s with text warnings (`hud.js:381`), interruptible chants, threat rules (`realm.js:585`), distinct roles, one-hit protection above 35% (`game.js:227`), mild easing after deaths outside the ranked fight | Packs can overlap two telegraphs | Rubber banding, aim assist |
| Teaching | Training effigy in town, one-time contextual tips (`hud.js:476`), quests introduce each mechanic in turn, late hints, objective marker, companions demonstrate soaks (`realm.js:825`) | Tips repeat on each page load | Keys and locks |
| Mastery | Death names its cause and the counter (`game.js:247`), respawn at the nearest waystone, recoverable ichor, three boss phases (`realm.js:733`), fastest-kill board | One difficulty outside assist mode | Permadeath |
| Reward | Five rarities with matching sound and light, drop and crit pity (`game.js:444,551`), visible gear growth, infusions, a hidden hollow, level-up ceremony | No count-up on results | Daily streaks |
| Interface | One press to play, lagging health bars (`hud.js:22`), cooldown sweeps, proc glows, pause recap, autosave | No undo for salvage | Cutscene skipping |
| Everyone can play | Rebinding, sliders to zero for shake and flash, vibration toggle, interface size, captions, inversion, assist mode (`main.js:216`), reduced-motion defaults, pips and text beside colour | No gamepad support | Slowing time in a shared world |
| Making it good | `tuning.js` with switches, deterministic realm, autopilot campaigns for all four classes (`tests/bloodcraft/game.test.mjs`) | Automated runs are not a feel verdict | Shipping debug overlays |

## Try by hand

1. Tap 1 slightly before the global cooldown ends. Change `queueWindowMs` if presses vanish or feel stale.
2. Start, stop and reverse with A and D. Change `accelSec` and `stopSec`.
3. Press a melee ability from just outside reach. Change `lungeM`, or switch off auto-approach in Settings.
4. Sidestep through a husk's slam at the last moment. Change `dodgeIFrameSec`.
5. Fight Gnarlhorn and judge the weight of finishers with `hitStopHeavyMs`.
