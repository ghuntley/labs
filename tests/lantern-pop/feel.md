# Lantern Pop · hand checks

**Feeling:** Take your time lining up a shot at the inn, then watch the entire branch come loose together.

The five priorities are immediate launch, a truthful bank preview, an easy way to change your mind, readable cascades and a friendly handoff. No camera chase, combat, time pressure in solo, or hidden aim correction. Evidence relative to `games/lantern-pop/js/`:

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present: approach-side tie break, slightly forgiving sweep, visible pocket, limited late input, drag-back cancel. `rules.js:77–126`, `play.js:157–191`, `main.js:92–144` |
| Movement | Present: continuous reflection, interpolation along the shot, immediate point, adjustable keyboard speed. Walking/jump patterns not applicable. `rules.js:77–138`, `main.js:148–193` |
| Response | Present: local prediction before the network round trip, 120 Hz steps and capped catch-up. `play.js:157–246` |
| Impact | Present: local compression and hit stop, burst, floating name and bonus, heavier drops. Totals and reserve wait for contact, not release. `view.js:66–84,243–319,388–415`, `play.js:207–235` |
| Animation | Present: eye tracking, ears, head lean, breathing, arm recoil, tail follow-through, celebration, drifting petals and wisps. `raccoon.js:90–119`, `paint.js:216–275` |
| Camera | Present: fixed safe-area composition, small decaying board-only kick. `view.js:16–40,320–367` |
| Sound | Present: action chimes and ducking, circular sample-accurate music with no timer-based restarts. `audio.js:10–153`, `song.js:92–220` |
| Fair play | Present: same collision solver on hub and clients, turn nonce, shared hearts, disconnect/idle pass without loss. `rules.js:77–205`, `services/realtime/lantern-pop.mjs:1–74` |
| Teaching | Present: opening flower shot lights two lanterns, second shot can drop a pendant. Context hints and help. `rules.js:22–52`, `view.js:54–109`, `../index.html` |
| Mastery | Present: same results on replay, deep banks, swappable reserve and instant in-place retry. `play.js:140–191`, `rules.js:144–205` |
| Reward | Present: consecutive pop bonus, heart recovery, higher-value detached branches, clear bonus and endless deals. `rules.js:144–205` |
| Interface | Present: no menu gate, active rack, individual ledger, visible next shot and trail. `main.js:195–232`, `view.js:42–242` |
| Everyone can play | Partial: alternate keys, tap or drag, shape-coded orbs, separate music, effects and zeroable motion controls. No custom rebinding. `main.js:22–65,92–174`, `paint.js:49–106` |
| Making it good | Present: cached art, independent background cadence, automated 30/60/144 Hz comparisons and real touch events under Chromium. `paint.js:77–106,216–275`, `tests/lantern-pop/{rules.test,browser}.mjs` |

Try a shot straight up and then a bank against the far wall. The dashed pocket should never lie. Compare `contactRatio` and `snapBiasPx` in `tuning.js` if grazing a corner feels too strict. Drag down past the held orb, lift, then tap the raccoon: only the swap should register. Tap swap just as a shot lands (`bufferSec`). Open a second profile after the first hit: the first guest retains the points and the guest watching should see the angle change before release. Close the active page; the remaining player should have no countdown. Compare the same clear with shake and glow at zero. Check latency and safe areas on actual iPhone hardware separately from emulation.
