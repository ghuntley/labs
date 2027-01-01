# Circle Back · hand checks

**Feeling:** a scrappy underdog sprints through an absurd corporate tower, outwitting its bureaucracy one coffee and one buzzword at a time.

Paths are relative to `games/enterprise-hell/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Buffered power walk and interact presses, extra reach at stairs and the lift, generous pickup radius, a late grace for meetings, a short settle window so mashing through the end of a task opens nothing. `sim.js` (`press`, `tryDash`, `nearShaft`, `act`) |
| Movement | Quick start, quicker stop, faster turns, a power-walk burst with carry-over. Stairs and lift by key, or click and auto-route. `stepPlayer`, `building.js` `route` |
| Response | Input is applied in the event handler; the timing bar fires on pointer down; fixed 60 Hz step; newest direction wins; every refusal explains itself. `clockin.js` |
| Impact | Trauma shake, brief hit stop on perfect hits and cancellations, layered bursts, confetti, shredded paper left on the carpet. `view.js` `on` |
| Animation | Squash springs, lean, walk and run cycles, blinking, talking, distinct poses for typing, cheering, sneaking and carrying the box out. `people.js` |
| Camera | Frame-rate independent follow with look-ahead; lifts the player clear of the work and meeting dock. `view.js` `camera` |
| Sound | A sound per verb with variants, rising pentatonic notes for streaks and salvage, gibberish voices, ducking, six arrangements that follow danger and flow. `synth.js`, `music.js`, `audio.js` |
| Fair play | Vendors, ambushes, meeting glares and cuts to friends are telegraphed. The rarer bolt-from-the-blue cancellation is the one deliberate exception, softened by salvage. Wiki trust and sneak odds are shown; no hidden help. |
| Teaching | The first doc is always true, the first meeting starts late, and contextual hints retire once practised. `game.js` `coach` |
| Mastery and reward | Perfect-timing streaks into a flow state, early delivery bonus, hedging with parallel projects, 14 perks, a desk and outfit that grow with rank. |
| Everyone can play | Zeroable shake and flash, reduced motion, captions, text size, rebinding, automatic desk focus, slower clock and relaxed deadlines. Meters and schedules pair colour with icons, patterns or text. |

Skipped on purpose: jumping and coyote time (nobody platform-hops in Finance), rubber banding between players.

**Try:** walk to your desk, then power walk past a "Got a sec?". If walking between floors drags, raise `walkSpeed` or `liftSpeedFloorsPerSec` in `tuning.js`. If the timing bar is harsh, widen `zoneWidth`. If meetings feel rushed, lower `meetMinPerSec`. If promotions come too slowly, lower the `ladder` costs.
