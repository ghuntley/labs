# Box the Roo — second-nature review

Roo should feel like a scrappy backyard bout where your gloves move the instant you commit, a last-second slip saves you, and a well-timed counter lands with weight.

Baseline: `f760e61`, under `games/roo/`. First-person Three.js boxing, variable rAF delta capped at 50 ms. References below are to the **pre-change** code: M = `js/main.js`, R = `js/roo.js`, A = `js/audio.js`, L = `js/lines.js`, H = `index.html`, C = `style.css`. The repeated loop is strike, evade/guard, counter, not traversal.

| Category | Present | Partial | Missing | Not suitable here |
|---|---|---|---|---|
| Forgiveness | — | Swipe tolerance (M1022–32) | Action buffer: busy strikes simply return (M375) | Coyote/jump buffer, corners, ledges, walls, platform carry, pickup boxes, mercy i-frames, grid turns, lock delay |
| Movement | Burst slips; defence independent of attack (M359–85) | Start/stop, chaining and exits: sine plus lag, no queued follow-up (M885–901) | — | Jump height/cut, fall, hang, air control, speed carry, slopes, surfaces |
| Response | Pad/mouse press, enemy wind-ups, small move set (M586–600,1017–43) | Next-frame response, steady rendering (M13–25,922–29,1025) | Fixed step, acknowledgement of busy presses (M375,1076–1105) | Analog stick, continuous direction arbitration, auto-repeat punches, mouse aim |
| Impact | Hit stop, recoil, particles, slow KO, last-hit layers (M454–73,509–53) | Shake decays but is random; full-screen hurt flash (M230–33,902–08) | — | Muzzle flash, persistent debris |
| Animation | Follow-through, key poses, idle, landing dust, ambient motion (R99–158,443–79; M618; `js/arena.js:402`) | Easing/lean: glove trails impact (M887–93,918–30) | — | Rubber squash on realistic fur, eye targeting in a fixed duel |
| Camera | Frames opponent (M905–07) | Time-scaled but linear capped blends (M900–01) | — | Look ahead, dead zone, platform snap, zones, reveals, speed lens |
| Sound | Verb sounds, variations, adaptive music (A301–25,364–435) | Ducking and warnings (A146,327–32; M586–95) | — | Pickup scales, beat snapping, forced silence, vibration |
| Fair fights | Different move mixes and counter reward (M438–50,568–99; L2–32) | Telegraphs: kicks clearer than grabs (M588–95,670–83) | — | First miss, hidden health/odds/pressure changes, attack slots, off-screen fire, aim/magnetism, rubber banding |
| Teaching | Looping preview and landmarks (M969–81; `js/arena.js:181–201`) | Safe start, placement, escalating mix, consistent tells (M290–301,586–95; H79–85) | Late hints, practice | Breadcrumbs, locks, shortcuts |
| Mastery | Counters, round breaks, unlocks (M303–53,438–50) | Same input, rhythm, timing reward, retries, cause of defeat (M375–84,436,509–54,1076) | — | Checkpoints inside a bout, jump metrics, optional route, loss recovery |
| Reward | Combo → bout → roster, gifts, powers, rush, KO fanfare (M334–53,388–416,469–78,775–802) | Visible growth, strong ending (M344–53,951–65) | — | Item attraction, counting up mid-fight, secrets, builds |
| Interface | Quick start, silhouettes, contrast, progress (H25–67; M260–300,1113–27) | Character state, intent, menus, safe pause (M914–32,1062–72) | Delayed damage bar, skippable intro | Undo |
| Everyone can play | Text callouts and captions (M199–218) | Key alternatives, readability on narrow screens (M1000–15; C130–52) | Remapping, hold options, motion/flash control, assists | — |
| Making it good | Core loop identifiable (M359–85) | Tuning scattered through M358–85,875–930 | Switch comparisons, slow inspection, observation and frequency data | Rebuilding as grey boxes; no reported happy accident to preserve |

## Hands-on checks

Compare each `enabled` switch in `games/roo/js/tuning.js` independently. Swipe and hold before lifting (`swipe.thresholdPx`); tap hook just before a jab returns (`buffer.windowSec`); compare jab and hook extension against contact (`punch.jab.contactSec`, `punch.hook.contactSec`); slip on the kick itself (`evade.outSec`, `evade.dodgeRecoverySec`). Compare that sequence at 30/60/144 Hz (`clock.stepSec`). No jump/level changes, automatic counters, bonus damage or changes to score units.
