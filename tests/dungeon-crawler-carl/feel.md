# Dungeon Crawler Carl · feel review

**Feeling:** Brawl barefoot through an absurd, lethal game show with a talking cat on your shoulder, while a full cast performs the story around you.

Priorities: punches that land at once, threats you can read and roll through, loot and achievements that feel like prizes, and dialogue that flows like an audiobook without trapping the player. Numbers live in `games/dungeon-crawler-carl/core/tuning.js` (`T`) with switches in `F`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Attacks and rolls buffer for 220 ms and clear on death or scene change. 300 ms mercy after a hit, 250 ms grace inside telegraphs, generous interaction reach and a 6 m pickup pull. `core/combat.js` `queue`, `hurt`; `core/game.js` `update` |
| Movement | Present. 80 ms to full speed, 60 ms to stop, doubled turn rate, wall sliding, a 360 ms roll that carries momentum out. Sneaking, carrying and playing as Donut each change the pace. `core/game.js` `stepPlayer` |
| Response | Present. Fixed 60 Hz steps with capped catch-up. Strikes fire on press during combat and holding repeats the combo. Shaped sticks, newest key wins, every refused action explains itself. Dynamic resolution. `js/input.js`, `js/main.js` `frame`, `adapt` |
| Impact | Present. Hit stop scaled by weight (45, 90, 110 ms), hit flash, trauma shake, knockback that carries on through killing blows and throws bodies clear of blasts, directional sparks and blood, oversized missiles, layered explosions, slow motion on boss kills. `core/combat.js` `landMelee`, `js/view.js` `onHit`, `boom` |
| Animation | Present. Blended motion capture for people, procedural gaits for creatures, a cloth cape, idle life, Donut shifting on Carl's shoulder, characters who look at the speaker and move their mouths with the voice. `js/human.js`, `js/anim.js`, `js/actor.js` |
| Camera | Present. Frame-rate-safe follow, wall avoidance that swings out of tight corners, auto-follow, boss framing and skippable boss reveals. Chases open on a brief look at the pursuer and then face the way out; the ridden chase glances back when bombs land, with the road kept clear. Conversations pick an angle clear of props and bystanders, speakers walk up to talking distance, and upright screens cut between speakers. `js/view.js` `updateCam`, `cineShot`; `core/game.js` `gather`, `lookBack` |
| Sound | Present. A cue for every verb with variants and pitch jitter, panning, wind-up warnings, an eight-piece adaptive score, and per-line directed voices that duck music and effects. `js/cues.js`, `js/audio.js` |
| Fair fights | Present. 600 ms or longer ground telegraphs, off-screen threat arrows, two melee and two ranged attackers at a time, spawn grace, tougher last 15% of health, attack magnetism, and nine enemy behaviours. Waves overlap so fights keep moving, and story lines spoken mid-fight wait for their moment, such as the first blast or a boss being exposed. `core/combat.js` `stepFoe`, `core/game.js` `cued`, `js/hud.js` `world` |
| Teaching | Present. The opening chapters introduce moving, interacting, fighting, stomping, menus, healing and abilities one at a time, with device-specific prompts. `js/main.js` `hints` |
| Mastery | Present. Retry from the same beat, perfect dodges, a flawless-boss achievement, a perfect zone in crafting, three difficulties and the cause of every death. `core/game.js` `retry`, `craftHit` |
| Reward | Present. Achievements, tiered loot boxes with escalating fanfare, visible gear, stat points, hidden stashes, Fan Favorite power surges and a counted-up chapter score. `js/scenes.js`, `core/game.js` `favor` |
| Interface | Present. One press to continue, lagging health bars, state auras on characters, objective marker and minimap, refundable stat points, skippable dialogue and objectives, autosaves at every story step and resumes mid-chapter, auto-pause. All text keeps to the edges: damage adds up beside the bars, long captions page, crowded stacks shed minor readouts and phones page the hotbar. `js/hud.js` `fit`, `js/menu.js`, `tests/dungeon-crawler-carl/layout.mjs` |
| Everyone can play | Present. Key remapping, sliders to zero for shake and flash, reduced-motion defaults, subtitles, separate voice volume, interface scale, game speed, Story difficulty, blood toggle, distinct map shapes and labelled status effects. `js/main.js` `buildOptions` |
| Making it good | Present. Timing edges tested, 30 and 144 Hz compared, the whole story cleared by an autopilot, live tuning through `?debug`. `tests/dungeon-crawler-carl/sim.test.mjs` |

Skipped: floating damage numbers and nameplates (text stays out of the middle of the screen), coyote time and jump tuning (there is no jump), hidden adaptive difficulty (the leaderboard is shared).

## Try by hand

- Throw a few combos. `lightS`, `magnetM` and `bufferMs` set how snappy and sticky they feel.
- Roll through a red telegraph. `rollInvulnS` and `foeWindupS` set the timing; `maxAttackers` and `foeDmg` set the pressure.
- If fights drag or end too soon, change `foeHp` and `bossHp`, or `tough=` on one fight in the story scripts. `assistAi` sets how much help AI crawlers give.
- If hits feel weightless, raise `hitStopHeavyMs` or `knockbackMps`.
- If chase cutaways interrupt too often, raise `rideLookGapS` or lower `chaserRevealS`.
- If conversation drags, lower `autoGapS`. If voices are buried, raise `voiceDuckDb`.

## Rendering

Every lit surface is physically based. `js/stage.js` `QUALITY` scales the cost: Low keeps short-range relief, simpler bounce light and painted contact shadows for phones; Medium and up add the screen-space passes. `Governor` trims resolution when frames run slow, and on Auto it drops one preset, from the next set onward, if that is not enough.

| Area | Where |
| --- | --- |
| Materials | Silhouette parallax occlusion mapping carves relief through the volume of pillars, arches and blocks (`js/surface.js`, `js/geo.js`). Scanned normal and height maps, scratches and smudges, weathering, worn edges (`js/props.js`, `art/bkit.py`, `art/detail.py`) and decals (`js/decals.js`). |
| Lighting | An HDRI graded to each set, light bounced off floors and walls, rim light and subsurface scattering (`js/light.js`). Screen-space ambient occlusion, contact shadows, bounce light and shadowed volumetric haze (`js/post.js`). |
| Geometry | Bevelled edges, panel seams, coursed masonry, dentils, brackets and rooflines (`js/arch.js`, `js/street.js`, `art/bkit.py`), and procedural clutter (`js/sets.js`). |
| Camera and post | ACES tone mapping, depth fog, bloom, depth of field in conversations and a faint far blur in play (`js/post.js`, `js/atmos.js`). |
