# Trickle Down · feel notes

**Feeling:** You are a scrappy underdog carving through a billionaire's bunker with a build that is unmistakably yours, and every swing, dodge and drop pays off at once.

All numbers live in `games/bunker-crawl/js/tuning.js`. `T.switches` turns the main assists off for comparison, and `?debug` exposes `window.__td.T` for live tuning.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Actions pressed during a move wait 220 ms (skills 370 ms) and are cleared on pause and death (`sim.js` `press`, `clearInput`). The hurt radius is about three quarters of the body, pickups reach 2.7 m, hits grant 250 ms of mercy and corners slide (`updatePlayer`). |
| Movement | Present. Full speed in 70 ms, stop in 50 ms, faster reversal. A two-charge dodge cancels attacks and carries speed out. Walking cancels recovery. Spa pools slow you (`sim.js` `updatePlayer`). Jump patterns don't apply. |
| Response | Present. Fixed 60 Hz step. Attack, dodge and self-cast skills act on press; only aimed skills wait for release, and that can be switched off (`input.js`, `main.js` `aimable`). Player startup is 60 ms. Refusals shake the button and click. Shaped stick, newest key wins, adaptive resolution (`main.js` `adapt`). |
| Impact | Present. Hit stop scaled by weight with a minimum gap, trauma shake, flash, knockback, directional sparks, lingering scorch marks and bodies, slow motion on perfect dodges and boss kills (`main.js` `handle`, `view.js` `event`). Hit stop and slow motion are off in co-op. |
| Animation | Present. Procedural keyed poses with anticipation on foes, follow-through, lean, flinches, idle life and directional falls (`anim.js`). Flickering lamps, steam, dust and rippling puddles (`view.js` `drawWorldFx`). |
| Camera | Present. Frame-rate-safe follow with lead, framing and pulling back for bosses, walls dissolving in front of the hero (`view.js` `camera`). No dead zone: an action RPG wants the hero centred. |
| Sound | Present. A cue per verb with variants, voice limits and panning. Chains and coins climb a ladder in the score's key. A combat stem follows the heat and big moments duck the mix (`sfx.js`, `audio.js`, `score.js`). |
| Fair fights | Present. Every attack has a floor telegraph of at least 0.4 s, attack tokens cap pressure, nothing attacks from off screen, the first shot misses, one last sliver per 45 s (`ai.js`, `sim.js` `hurtPlayer`). Auto-aim and melee magnetism (`skills.js` `aimFor`). Eleven behaviours ask different questions. No hidden difficulty adjustment. |
| Teaching | Present. Gentle opening rooms, one-time hints at the moment they matter, an objective arrow and a late hint when idle (`level.js`, `main.js` `teach`, `hud.js` `guide`). |
| Mastery | Present. Deterministic simulation, perfect dodges, skill chains, quick retry from the entrance, recoverable dropped scrip, a tip for whatever felled you and optional risk contracts (`main.js` `showDead`, `content.js` `HEAT`). |
| Reward | Present. Nested goals from one pack to a floor, a boss and the whole bunker. Loot flies to you, rarity scales the fanfare, a pity counter backs bad luck, Rampage gives a burst of excess power, results count up (`sim.js` `killFoe`, `main.js` `showResult`). |
| Interface | Present. One press to play. Bars drain twice, statuses show on characters, rarity has shapes as well as colours, salvage can be undone, respecs are free and mystery crate odds are shown (`hud.js` `Lag`, `sheet.js`). |
| Everyone can play | Present. Rebindable keys, hold, toggle or automatic attack, left-handed layout, captions, text size, shake, flash and motion down to zero, vibration switch, three difficulties and unranked reduced speed (`menus.js` `settings`). |
| Making it good | Present. `sim.test.mjs` checks timing windows and has a bot clear floors with every class. `?trailer=1` steps single frames. |

**Try by hand:** hold attack while steering through a pack, then tap a skill just before a dodge ends. If queued skills feel accidental, lower `combat.bufferSec`. If melee whiffs, raise `combat.magnetRangeM`. If crowds feel unfair, lower `enemy.meleeTokens`. If fights drag, lower `enemy.hpBase`; if they sting, lower `enemy.dmgBase`. If the stick feels twitchy, raise `move.stickCurve`.
