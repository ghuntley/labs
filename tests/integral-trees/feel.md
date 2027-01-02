# The Integral Trees · feel review

**Feeling:** Weightless freedom in a living sky, where speed you earn carries you through the fight.

Numbers live in `games/integral-trees/core/tuning.js` (`T`), switches in `T.on`. `tests/integral-trees/sim.test.mjs` and `voice.test.mjs` check the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Fire is buffered for 200 ms and dashes for 180 ms. Foes' hitboxes are 35% larger and the player's hurtbox 25% smaller. The grapnel forgives a 5° miss, pickups reach 5 m, and a second heavy hit within 250 ms is halved. `core/sim.js` `arms`, `stepShots`, `aimLine`, `damage` |
| Movement | Present. Full six-axis flight reaches cruise in about half a second and reverses faster than it starts. Jets build up to 2.5× cruise and that speed carries on, bleeding slowly while steered. Drift keeps momentum, a dash bursts clear, the grapnel swings and reels, letting go adds a kick, and skimming within 7 m of bark adds speed and refills jets. Water slows. Checked from 20 to 144 steps a second. `core/sim.js` `fly`, `stepLine` |
| Response | Present. Look is applied in the same frame, outside the fixed 60 Hz step. Shots leave at once. Refused actions sound and say why. Shaped sticks, and dynamic resolution when quality is automatic. `core/pilot.js` `turn`, `js/input.js`, `js/main.js` `adapt` |
| Impact | Present. 50 ms hit stop on direct blasts and 90 ms on kills, 0.6 s of slow motion when a great foe falls, trauma shake, hit flash, knockback scaled by mass, recoil, muzzle flash, scorch marks left on bark and decks. `js/main.js` `onSim`, `js/view.js` `onEvent`, `scorch` |
| Animation | Present. Blended poses for floating, flying, riding, aiming, throwing, sitting, pedalling and flailing; idle sway; mouths driven by each recording; weapon sway and kick; creatures beat their wings. `js/gfx/actors.js`, `js/anim.js`, `js/view.js` |
| Camera | Present. The lens widens with speed and kicks on a dash, the view leans slightly into strafing, the chase camera pulls in before walls, and in conversation the view eases toward the speaker. `js/view.js` `follow`, `core/story.js` `talk` |
| Sound | Present. A sound for every verb with small pitch changes, rising pitch for chained pickups and kills, panned warnings before attacks, wind that follows speed, thirteen pieces of score chosen per moment, and music and effects ducked under speech. Vibration on hits and falls. `js/cues.js`, `js/synth.js`, `js/audio.js` |
| Voices | Dialogue advances 0.25 s after each recording ends. The next clips are decoded ahead, Enter skips a line, pausing keeps the place, and lines still waiting carry into the next moment of the same scene. `core/story.js` `stepVoice`, `js/voice.js` |
| Fair fights | Present. 0.35–1.1 s telegraphs with glow and sound, longer from off screen. Three attackers at a time, two when hurt. The first shots miss, no single blow fells from above 30% health, and the last sliver takes half damage. Chargers, gunners, marksmen, rammers and bosses that charge, volley and rest exposed. `core/ai.js` |
| Teaching | Present. The prologue teaches looking and firing from a fixed eye, then chapter 1 adds moving, jetting, the grapnel and the dash one at a time, each with a hint for the device in hand. Gates mark the way and a nudge toward skipping comes after 90 s. `core/stages.js`, `js/main.js` `teach` |
| Mastery | Partly. Every moment is a checkpoint and a fall retries it at once, 15% gentler each time. Direct blasts do 25% more, a blast at your own feet throws you clear, shots inherit 60% of your speed, and a lead marker helps. Skimming and grapnel swings reward route skill. |
| Reward | Present. Pickups fly in, points for each deed, 39 hidden records for the journal, a tally after each chapter, moments of excess power at the controls of the CARM and on the moby's line. `core/story.js`, `js/main.js` `finishStory` |
| Interface | Present. All words stay at the edges; markers in the world are shapes only. Lagging health bar, edge arrows, damage direction, a dot showing where Voy lies, one press to start, auto-pause when hidden, and a save at every moment. `js/hud.js`, `js/main.js` |
| Everyone can play | Present. Rebinding, toggle for jet and drift, subtitles with size, separate voice volume, shake, flashes, speed effects and depth of field down to zero, aim assist, automatic levelling and auto-fire on touch, three difficulties, and any moment can be skipped. Allies and foes differ by shape as well as colour. |
| Skipped | Jumping, coyote time and other ground rules, because there is no ground. Quicker stopping than starting, because carried speed is the point. Hidden help in skirmish. |

**Try:** Fly the climb in chapter 2 and skim the trunk. If speed drains too fast, lower `carryDrag`; if steering at speed feels loose, raise `carveRate`. In the swordbird fight, `telegraphS` and `tokens` set the pressure. In skirmish, `jetCost` and `energyRegen` set how often you can run.
