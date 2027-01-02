# Foundation · feel review

**Feeling:** Stand above a living Galaxy and nudge history with a light touch, while a full cast tells the story that set it in motion.

Priorities: interventions that answer at once, a map that glides, odds you can read before committing, voices that carry each scene without holding the player up, and one press back in. Numbers live in `games/foundation/core/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. An intervention pressed just short of its Insight waits for it (`actionBufferMs`). Sectors pick within 26 px, 40 px on touch, and task targets win ties. Solo interventions can be undone for 6 s. Guesses accept a tolerance band. `js/main.js` `command`, `core/story.js` `guessScore` |
| Movement | Present for a map game. Drag with inertia, eased flights, frame-rate-safe smoothing, on the map and on the ground. Platforming patterns do not apply. `js/gfx/galaxy.js`, `js/gfx/site.js`, `js/main.js` `fling` |
| Response | Present. Live commands show their cost before the hub confirms. Refusals shake the button and say why. Fixed one-year simulation steps with a catch-up cap; dynamic resolution guards frame rate and Auto quality steps down a tier if that is not enough. The Land button answers at once while the surface loads. `js/session.js` `send`, `core/convocation.js` `advance`, `js/main.js` `adapt` |
| Impact | Present. Trauma shake, capped flashes, ripples, layered sound and vibration on crises, falls and the Second Empire. Hit stop is skipped: it would stutter a continuous simulation. `js/main.js` `handle`, `js/stage.js` |
| Animation | Present. Drifting parallax over every set, ships under way, swaying foliage and banners, fires, smoke and traffic on the ground, meters that bump, buttons that press. `js/gfx/plate.js`, `js/gfx/space.js`, `js/gfx/outdoor.js`, `style.css` |
| Camera | Present. The camera frames task targets, centres the scene in the space panels leave free and keeps the selection clear of them. Landing descends into a composed view, drifts gently until touched, and stays within bounds that keep the port in sight. `js/layout.js` `frame`, `js/gfx/site.js`, `js/main.js` `select`, `js/story-ui.js` `enter` |
| Sound | Present. A cue for every verb with pitch jitter, rising notes for details found in a row, panned interventions, a crisis layer that enters on the bar, ducking under big cues and under speech. Each line of the Chronicle is performed; music drops 9 dB while anyone speaks. `js/audio.js`, `js/voice.js` |
| Fair fights | Present. The next crisis is named in advance, every answer shows its odds and the strength it leans on, and the projection previews the result. `js/hud.js` `crisis`, `core/project.js` |
| Teaching | Present. The first map target is marked, hints appear when each verb first matters, and a late hint marks a target after 45 s or two misses. `js/story-ui.js` `marks`, `js/main.js` `hint` |
| Mastery | Present. Deterministic seeded history, a checkpoint on every page, one-press chapter replay, three grades, and the historical choice shown after a different one. `js/story-ui.js`, `js/main.js` `chapterDone` |
| Reward | Present. Nested goals from page to chapter to part to millennium, counted-up scores, stings in proportion, Concord bonuses, forecasts that pay out, and Chronicle Insight carried into the Galaxy. A world's surface changes with what is done to it. `js/main.js` `finishAge`, `legacy` |
| Interface | Present. One press to play, lagging Insight bar, visible odds, undo, autosave and pause when hidden. Any title card or spoken line can be skipped. Panels, prompts and captions stay at the edges on phones, tablets and desktops, one passing notice shows at a time, and upright screens can fold the text away. `js/hud.js`, `js/story-ui.js`, `js/layout.js` |
| Everyone can play | Present. Key remapping, sliders to zero for shake, flash and camera motion with reduced-motion defaults, a depth-of-field slider, zoom buttons on the map and on the ground, text size, vibration toggle, separate voice, music and effects volume, subtitles for every spoken line, paged two or three rows at a time, optional auto page turning, and an assist that marks targets. `js/main.js` `buildOptions` |
| Making it good | Present. Timing windows and frame-rate independence are tested and the whole Chronicle is played through in code. `?debug` exposes `T` and `FEEL` on `window.FND`. `tests/foundation/*.test.mjs` |

## Try by hand

- Fling the map. `camInertiaDecay` and `camSmoothK` set its weight.
- Land on a world. `siteDropSec` sets the descent and `siteDragRadPerPx` the weight of looking around.
- Listen through a chapter. `voiceTurnSec` paces exchanges, `voiceAutoSec` sets the pause before a page turns, `voiceDuckDb` sets how far the music drops.
- Guide a Galaxy. `insightPerYear` sets how often you can act; `yearsPerSec` sets the pace of history.
- If tapping worlds on a phone is fiddly, raise `pickRadiusTouchPx`.
