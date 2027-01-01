# Total Fire Ban · hand checks

**Feeling:** You are a slightly heroic shire officer keeping a funny fictional district ready, then scrambling when the wind turns.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present: tool refusals toast instead of silent fails; tanker path fails with a grade hint; chase hold decays rather than resetting instantly. `rules.js` applyCell, dispatch, chaseTick |
| Movement | Present: tanker speed depends on trail quality; pursuit uses accel, drag and turn. `tuning.js` tankerSpeed, chaseAccel |
| Response | Present: map taps apply on pointerdown; drive reads keys and stick each step. `main.js` |
| Impact | Present: bomber flash, trauma shake, mission card. Shake and flash sliders reach zero. `paint.js`, `index.html` |
| Animation | Present: fire flicker, smoke, water shimmer, ute lights. `paint.js` |
| Camera | Present: fitted map; chase keeps the district readable with a minimap. `paint.js` |
| Sound | Present: distinct cues for break, tanker, drop, siren, bust. `audio.js` |
| Fair play | Present: breaks need integrity; poor trails are visible; first spark is telegraphed by the season start toast. `rules.js` |
| Teaching | Present: title copy, opening toast, tool labels. `index.html` |
| Mastery | Present: same seed, same district; retry is immediate. `rules.js` generate, `main.js` retry |
| Reward | Present: towns, unburnt country, busts and leftover budget feed the wrap score. `rules.js` score |
| Interface | Present: one tap to take the district; HUD stays on the numbers that matter. `index.html` |
| Everyone can play | Partial: keyboard, tap and stick; mute; reduced motion zeros shake and flash. No full rebinding. |
| Making it good | Present: tuning file with units; node tests for breaks, trails, HR, chase and season wrap. |

Try cutting a break between a lit ridge and a town. Grade a side trail and send a tanker. Lease a bomber only if the till can stand it. On day two, hold beside the beige hatch until the mission card lands.
