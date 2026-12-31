# Sunset Keys · hands-on checks

**Feeling:** a small, very quick animal causing completely disproportionate trouble.
The five repeated actions to check first are turn/stop, hop, grab, steal/dismount and escape under pressure. Start outside Moon Donuts, try them first with camera movement, bloom, shake and flash off, then compare with them on. Retune in `games/grand-theft-raccoon/tuning.js`; change one value per pass. Paths below are relative to that game unless marked as tests.

| Second Nature pass | Evidence and what to check |
| --- | --- |
| Forgiveness | `game.js:45,159,273,315,378`, `town.test.mjs:69` (tests). Walk off a picnic bench and tap just late, then tap just before landing. `coyoteTimeMs` and `jumpBufferMs` are independent; holding must not double-jump. Check newest-action buffering, large pickup radius, mercy and pause/bust clearing. |
| Movement | `game.js:45–132,409–478`. Compare tap vs hold, apex hang, quicker fall, air steering, stop and reverse. Curb snap should not reset a jump. On wet streets compare trolley drift with the board's grip, then handbrake the truck. Change `startSec` and `stopSec` separately. |
| Response | `input.js:19–183`, `main.js:233`, `render.js:196`, `town.test.mjs:100` (tests). Check radial precision, direction priority, refusal cues and simultaneous stick/action/drag. Replay the fixed-step route at 30/60/144 Hz. Check actual display latency separately from simulation timing. |
| Impact | `main.js:49`, `render.js:213`, `game.js:304,376`. Tip a bin and listen for the clatter, catch the arcing food, compare with landing dust, hit recoil and the bigger payout. Shake and vibration are optional. No hit stop or slow motion: the live crew keeps moving. |
| Animation | `cast.js:15,180,253`, `game.js:453`. Look for blinking, breathing, nearby glances, changing poses, leaning, squash and delayed tail on a snap turn. Hold the board jump across a bin for a flip. |
| Camera | `render.js:289–366`. Reverse near a house and drag around a corner. Check boom shortening, vertical damping, reveal, look-ahead, automatic steering follow and speed FOV. Try `cameraFollowLagSec` before increasing the lens kick. |
| Sound | `sound.js:83,139`, `hud.js:175`. Compare repeated footsteps, escalating pickup pitch, horn, warning sounds and music ducking at a vault. Mute, then repeat relying only on captions, radar and attack rings. |
| Fair fights | `game.js:332–408`. A neighbour, dog, van and net should ask for different evasions. Check `alarmSec`, one attack token, locked aim point, grace, recovery, warning direction and hiding. No aim assistance, projectiles or race rubber bands. |
| Teaching | `rules.js:14`, `hud.js:230`. From spawn, find the bin, board and gold diamond without opening the guide. Follow the task through all three stages. Check a new block for the same visual language. |
| Mastery | `game.js:315,445,469`, `rules.js:145`. Compare a safe food grab with a chain and an ollie. Try solo and split-role deliveries. After a bust find the bag from the nearest alley, with no loading screen. |
| Reward | `rules.js:145–226`, `hud.js:175–265`. Compare small pickups, hidden coolers, combo cash, hot cash and a heist payout. Verify that count-up never delays spending the next input. The bonus requires a separate lookout. |
| Interface | `main.js:87–144`, `hud.js:126`. Check one-action start, readable loadout, pause summary, instant resume and return. Pause releases the live seat; progress is session-only, not a cloud save. |
| Everyone can play | `main.js:154–204`, `input.js:24`, `style.css`, `browser.mjs` (tests). Try rebind, auto sprint, audio/captions, system reduced motion and zero shake/flash. Check safe areas, simultaneous touches, cancellation and scrolling on the target device. |
| Making it good | `town.test.mjs:35,69,100,123`, `room.test.mjs:47,117`, `flow.spec.ts` (tests). Regression routes cover pool turnover, timing, an entire heist, competing claims and late joins. Frame pacing, thermal load, legibility and first-time player comprehension still require hands-on review. |

No ceiling, wall jump, moving platform, grid lock, gunplay, purchases or ranked race is involved; their correction, timing and economy patterns don't apply. Keep physical-device checks distinct from emulated touch events.
