# Railwing feel check

Railwing should feel like coaxing a light plane onto a moving strip with tiny, decisive corrections, then lifting off the instant you commit.

## Review before tuning

Evidence is relative to `games/railwing/js/` at `f760e61`. The flight model runs at 120 Hz; the Three.js view and the shared train clock are separate. The repeated decisions are lining up, settling the wheels, holding the centreline and rotating. Keep those under the pilot’s control.

| Category | Baseline and evidence |
| --- | --- |
| Response | **Partial.** Fixed steps and next-draw feedback (`main.js:129–168`), shaped thumbstick (`input.js:20–27`). Missing newest-direction priority: opposite bindings cancel (`input.js:94–100`). |
| Forgiveness | **Partial.** A tap survives one sample, but not the wait for Flare or Boost (`input.js:98–100`, `flight.js:195–204,214`). Wing/core and near-miss zones already differ (`corridor.js:54–63`). |
| Movement | **Partial.** Air control, rollout and climb chain together; accelerating, releasing and reversing all use one rate per surface (`flight.js:178–185`). |
| Impact | **Present.** Strike impulse, feathers, smoke and sound (`flight.js:95–102`, `obstacles.js:223–244`, `view.js:59–80`, `audio.js:66–82`). Hit stop would desynchronise the moving corridor. |
| Animation | **Present.** Wheel contact, bank, elevator and aileron poses follow the flight model (`aircraft.js:176–186`). |
| Camera | **Partial.** Four flight angles and chase framing work, but roll, shake and lens kicks are compulsory (`view.js:137–164`). |
| Sound | **Present.** Engine and wind follow state; flock, contact, ready and lift are distinct (`audio.js:29–45,66–91`). No vibration to disable. |
| Fair fights | **Present.** Projected bridge and drone warnings, countersteering advice and rewarded close passes (`hud.js:22,32–54`, `flight.js:82–104`). No rival collisions or need for combat assists. |
| Teaching | **Present.** Trimmed first glide before mixed hazards, then contextual cues (`flight.js:23–34`, `corridor.js:17–40`, `hud.js:18–57`). |
| Mastery | **Present.** Precision multiplier, immediate retry with the previous bank and specific failure tips (`flight.js:21–39`, `hud.js:141–158`). Keep 69 cm and 20 m exact. |
| Reward | **Present.** Approach style is at risk until liftoff; climb rings extend the combo (`flight.js:62–80,197–202`). |
| Interface | **Partial.** Clear alignment and readiness indicators, but the hint still requests a hold after Boost has latched (`hud.js:23–30,85–102`). |
| Everyone can play | **Missing motion control.** Large touch targets and text cues exist; animated callouts and alternating signals have no opt-out (`../style.css:8–14`, `hud.js:73,106`, `obstacles.js:152–153`). |
| Making it good | **Partial.** Repeatable slow-motion replay (`trailer.js:7–35,52–60`), but no independent tuning switches. Platforming, grid, combat and economy patterns don't fit this flight loop. |

## Hands-on comparisons

Change one `enabled` switch in `games/railwing/js/tuning.js` at a time and reload. Use the same approach for both runs.

1. Hold A, overlap D, then release D. Look for a clean return to left, not a neutral gap. Repeat with pitch and power.
2. Tap Flare just above 2.4 m, then compare a hold. Adjust `flare.bufferSec` for early taps and `flare.tapSec` for the brief check in descent.
3. Tap Boost at 19 m on a trimmed roll. Power must wait for 20 m. Shorten `boost.bufferSec` if a launch feels unintentional.
4. Nudge the stick both ways on final and again on the deck. Lower `steering.airStopSec` or `steering.deckStopSec` if it keeps sliding after release.
5. Compare touchdown and the next signal bridge with **How to fly → Reduce motion & flashes** on and off. The reduced view should stay steady, with both lamps visible and the same warnings and scores.
