# Grand Redirect · feel review

**Feeling:** A brisk, dapper dash across a seaside plaza where every permission is earned, carried by hand and guarded until the job is done.

Priorities: movement that answers at once, a scope choice that takes seconds, threats you can read, a clear next step at all times, and payoffs that land. Numbers live in `games/oauth2/js/tuning.js` (`T`) with switches in `F`. Paths are relative to `games/oauth2/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Dash presses are buffered for 160 ms and cleared at the gate, at the door, on a hit and at the end. Dashes bend toward a foe within 40°. The dash still counts for 80 ms after it ends. Pickups reach 40 units and read items drift in from 70. A code that reaches the door in time never expires in the tube. Over 1.4 s of mercy after a stolen token is dealt with. `sim.js` `tryDash`, `dashing`, `callback`, `stepWork` |
| Movement | Present. 80 ms to full speed, 60 ms to stop, double rate on reversal. The dash is a 150 ms burst and spare speed bleeds off gradually. Jumping and slopes don't apply. `sim.js` `move` |
| Response | Present. Velocity changes on the first step of a fixed 60 Hz simulation. Newest key wins, sticks have a round dead zone, refused refresh and launch actions buzz, and resolution drops if frames run long. `input.js`, `main.js` `govern` |
| Impact | Present. Hit stop on bonks, thefts and PKCE rejections, trauma shake, hit flash, knockback, directional sparks, rubber stamps for protocol errors, brief slow motion on close shaves in solo shifts. `main.js` `onEvent`, `view.js` `on`, `fx.js` |
| Animation | Present. Spring squash and stretch, lean, walk cycles, blinking, worried and happy faces, idle glances, owners who wave and hop, dust, boats, gulls and bunting. `actors.js`, `view.js` `update` |
| Camera | Present. The whole plaza fits on desktop. Phones get a smoothed follow camera with look-ahead that eases back on long hauls, plus an edge arrow. `view.js` `updateCam`, `hud.js` `drawEdges` |
| Sound | Present. A cue for every verb, variants and pitch variation, pickups that climb a scale, separate warnings per threat, ducking, a lift layer entering on the half bar, vibration. `cues.js`, `audio.js`, `synth.js`, `music.js` |
| Fair fights | Present. Lunges are telegraphed for 550–600 ms with a lane on the floor. One attacker at a time, two if you carry several unneeded scopes. Each foe asks something different: bait snoopers with a sealed code, keep moving past forgers, bonk or dodge thieves, repel raiders. `sim.js` `windUp`, `lunge` |
| Teaching | Present. Six shifts add one idea each. Forgery, interception and theft each happen once, on purpose, before the defence is explained. Ground chevrons lead the way. `coach.js`, `content.js` `SHIFTS` |
| Mastery | Present. Timed exit boost, close shaves, streaks, three-star targets, one-press retry, and failures name their protocol error. `sim.js` `decide`, `main.js` `finish` |
| Reward | Present. Streak multiplier, rolling score, confetti, follow-up errands, VIP double pay, shared festivals, unlockable hats. Catching a thief ends the leak. `sim.js` `complete`, `records.js` |
| Interface | Present. One press to the live plaza, two to a shift. Token life is a ring above the valet as well as a bar in the dock. A five-step strip shows where you are in the flow. Auto-pause on tab loss. `hud.js`, `view.js` `drawOverhead` |
| Everyone can play | Present. Remapping, sliders to zero for shake and flashes, reduced-motion defaults, captions, larger text, marked scopes, game speed down to 50% and automatic refresh. Scopes carry icons and READ/WRITE tags; each valet has a shape as well as a colour. `main.js` `buildSettings` |
| Making it good | Present. Timing windows tested at both edges, 30, 60, 120 and 144 Hz compared, every shift completed by an unhurried autopilot on three seeds. `tests/oauth2/sim.test.mjs` |

Skipped: coyote time and other platforming rules, hidden comeback help for live players (only bots rubber-band), and mid-shift checkpoints, since shifts last about two minutes.

## Try by hand

- Weave between the vaults. Lower `accelSec` for a twitchier start; raise `runSpeed` if crossings drag.
- Dash past a thief. `dashCooldownSec` sets how often, `bonkR` how forgiving contact is, `perfectDodgeSec` how late a close shave must be.
- Leave the authorization server. `launchWindowSec` is the window for the boosted exit.
- In Short Leash, `tokenTtl` in `content.js` and `refreshSec` set the pressure to refresh.
- If thieves feel cheap, lengthen `banditWindSec` or lower `banditSpeed`.
- Turn shake and flashes to zero and replay Bearer Beware.
