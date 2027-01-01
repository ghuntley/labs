# Swoopy Boi · feel notes

**Feeling:** You are a cheeky magpie on a sunny Aussie street, timing one perfect dive through a row of heads and bailing out just before the spikes.

All numbers live in `games/swoopy/js/tuning.js`; `T.switches` turns the main assists off for comparison.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. A tap in the last 220 ms before the sky queues the next swoop and is cleared on pause, death and transit (`sim.js` `tap`, `clearInput`). Targets get 0.3 m of extra reach, hazards 0.12 m. 1.2 s of mercy with a blink after a hit. |
| Movement | Present. The arc is set by drop and time (`ARC` in `tuning.js`), matching the original's inverted gravity. One early exit per swoop (`pullUp`). Off-perch launches stretch to land near the far perch (`launchVelocity`). |
| Response | Present. Input acts on `pointerdown` and `keydown` in the same frame; fixed 120 Hz step; refused actions shake and buzz (`main.js` `press`, `act`). Auto quality lowers resolution when frames run long (`adapt`). |
| Impact | Present. Hit stop scaled by event and halved in long chains, trauma shake, hit flash, layered stars, sparks and rings, dropped props, splats that linger, slow motion on the last feather (`view.js` `event`, `main.js` `handle`). Hit stop is off in races so clocks agree. |
| Animation | Present. Squash and stretch, banking, lagging wingtips, two trailing scarf tails, idle glances (`bird.js`). Locals look up at a diving bird and have four reactions each (`people.js`). |
| Camera | Present. Frame-rate-safe follow with lead, FOV kick and speed blur. Portrait pans ahead of the next dive (`view.js` `direct`). Flights between districts double as reveal shots. |
| Sound | Present. A cue for every verb with variants and pitch wobble, chains climb a pentatonic ladder in the song's key, a second music stem follows the heat, big moments duck the mix, the bike bell pans right (`sfx.js`, `audio.js`, `song.js`). |
| Fair fights | Present. Raised newspaper and brolly poses, labelled markers, a full 1.4 s bell before each cyclist, a harmless first postie. Each hazard asks a different question and risk pays (`sim.js` `strike`). No hidden help. |
| Teaching | Present. Safe opening, cyclists after 16 s, Cranky Col later. A dotted arc preview for the first runs returns after three misses (`main.js` `handle`). |
| Mastery | Present. Deterministic simulation, sweet-spot and close-shave bonuses, one-key retry, and the results screen says what got you (`CAUSES`). |
| Reward | Present. Nested goals from one chain to the next district to lifetime unlocks; counted-up totals; the cassowary stampede; a secret jackpot for dropping on it. |
| Interface | Present. One press from title to flight. Scenery is pushed back in contrast behind the cast (`light.js` `uRecede`). Tab switches pause solo play. |
| Everyone can play | Present. Rebindable keys, tap or hold, shape and text on every marker, captions, sliders for shake, flash and motion down to zero, unranked assist. |
| Making it good | Present. `tests/swoopy/sim.test.mjs` checks the timing windows; `?trailer=1` steps frames for inspection. |

**Try by hand:** dive through a cluster and tap just before reaching the top to chain straight into the next dive. If queued dives feel accidental, lower `flight.bufferSec`. If hits feel cheap, lower `hit.reachXM`. If the dive feels floaty, lower `flight.halfSec`. If the cassowary comes too often, lower `boost.perHit`.
