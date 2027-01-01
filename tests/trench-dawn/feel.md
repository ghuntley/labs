# Until First Light · hand checks

**Feeling:** a frightened eighteen-year-old keeps four men alive through one wet night, never sure what he is hearing.

Paths are relative to `games/trench-dawn/js/`. Numbers live in `tuning.js`; `T.feel` switches the main patterns.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | A shot pressed up to 220 ms early, or while climbing the step, is kept. Dropping 150 ms after a shell lands still counts as cover. Generous hit radius, 1.2 s mercy, one blow cannot fell a healthy man. A tap carries a held action through. `fire`, `stepShells`, `hurt` in `sim.js`; `actRelease` in `main.js` |
| Movement | Dropping into cover (0.2 s) is quicker than climbing out (0.38 s). Deep water slows both. Crawling starts briskly and stops faster. `step`, `stepOut` in `sim.js` |
| Response | Commands apply inside the input handler. 60 Hz fixed step. Refusals shake the button and say why. Holding a strike repeats it. Resolution drops when frames run long. `main.js` |
| Impact | 50 ms hit stop on a hit, trauma shake, recoil and bolt cycle, muzzle light, thrown earth, bodies left in the mud. `gfx/view.js`, `gfx/fx.js`, `gfx/viewmodel.js` |
| Animation | Distinct poses for watching, shaking, panic and flight. Breathing, glances toward you, heads that move with speech. Hands close on the pump and the wound. `gfx/soldier.js`, `holdFor` in `gfx/view.js` |
| Camera | Fixed posts per facing, dead zone for mouse look, frame-rate-safe damping, a narrower lens on the fire step, and a step toward the work in hand. `stepCamera` in `gfx/view.js` |
| Sound | Positioned one-shots with variants, weather beds, a four-layer score that follows the fight, ducking under shots and the voice. The respirator muffles. The guns fall quiet before the voice and the assault. `cues.js`, `audio.js`, `music.js` |
| Fair fights | Shells scream for 1.7 s. The sniper's first shot misses, then a glint gives 0.9 s. Gas gives 9 s. One raider at a time in the trench. The first burst in the open misses. Touch aim assist. |
| Teaching | The officer calls first. The opening raid is two hesitant men. One-line hints appear at the moment they matter and can be turned off. `night.js`, `guide` in `main.js` |
| Mastery and reward | Near misses and flares turn raids without spending a round per man. Trust grows with deeds. The field book records eight outcomes. Each ending says what happened. `records.js`, `epilogue` in `story.js` |
| Interface | Play starts on one press. Gauges drain twice. Compass pips carry shape and text. Edge markers point at off-screen movement. `hud.js`, `style.css` |
| Everyone can play | Rebinding, tap instead of hold, shake and flash to zero, head movement and vibration toggles, brightness, larger text, directional sound captions, and an unranked steadier night. |

Skipped on purpose: streaks, fanfares, slow motion on kills, checkpoints and power-ups. They fight the gravity of the setting. Odds about the voice stay hidden because uncertainty is the point.

**Try:** stand on the fire step and fire at a raider under a flare. If shots feel wasted, raise `hitRadiusM`. If the sniper feels unfair, raise `exposeSafeSec` or `sniperWarnSec`. If the night feels crowded, raise `nightSec`. If Hale dies too easily, lower `officerBleedPerSec`. If the crawl drags, raise `crawlMps` and `dragMps`.
