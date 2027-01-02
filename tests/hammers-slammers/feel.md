# Hammer's Slammers · feel review

**Feeling:** Command 170 tons riding on air: heavy, drifting and devastating, while a full crew talks in your ear.

Numbers live in `games/hammers-slammers/core/tuning.js` (`T`), switches in `T.on`, vehicle and weapon values in `core/units.js`. `tests/hammers-slammers/sim.test.mjs` and `voice.test.mjs` check the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 250 ms fire buffer and 200 ms jink buffer, both cleared on pause, death and dialogue. A press made while the turret is still turning waits for it. Aim assist of 2.2° (7° on touch and pad), enemy hit volumes at 120%, the player's at 80%, generous objective radii. Heavy hits within 0.35 s of each other are halved. `core/sim.js` `press`, `updatePlayer`, `assistTarget`, `damage` |
| Movement | Present. Deliberately weighty: 1.6 s to full speed in the tank, braking 1.5× harder, extra yaw at low speed, sideways drift that bleeds off and is looser over water. The jink is an instant 34 m/s burst. Hulls slide along obstacles and crush light ones. Checked at 30 and 60 Hz. `core/sim.js` `drive`, `moveBy` |
| Response | Present. Fixed 60 Hz step, taps between frames are kept, last-pressed key wins, shaped sticks, refusal sound and shake on the slot, dynamic resolution with a remembered fallback level. `js/input.js`, `js/main.js` `govern` |
| Impact | Present. 50 ms hit stop on a main-gun hit and 110 ms on a kill, barrel recoil and hull kick, trauma shake, slow motion on the last kill and on perfect dodges, turrets thrown clear, falling aircraft, felled trees, scorch marks. `js/gfx/view.js` `event`, `kill` |
| Animation | Present. Hover bob, lean under acceleration, banking in turns and slides, independent turret and gun, terrain-following hulls, dust and spray, smoke and fire on damaged vehicles. Infantry are simple figures that bob as they move. `js/gfx/view.js` `place` |
| Camera | Present. Damped over-the-shoulder follow with look-ahead, pulled in from buildings, wider lens with speed, gun sight zoom, automatic tracking on touch and pad, bystanders hidden when they cross the lens, slow orbit during dialogue. `js/gfx/view.js` `camera` |
| Sound | Present. A cue for every verb, positional mixing, pitch and gain variation, a kill chime that climbs with the streak, a higher tick for rear hits, a charge tone timed to each telegraph. Three music layers follow the fighting. Music and effects duck under speech, deeper in scenes. `js/cues.js`, `js/synth.js`, `js/audio.js` |
| Voices | Dialogue advances 0.45 s after each line, one press skips, pausing keeps the place. Radio lines queue one at a time, crew remarks wait for a free channel, and a finished objective holds up to 14 s before carrying unheard lines into a scene. `core/campaign.js`, `js/voice.js` |
| Fair fights | Present. 0.6–1.6 s telegraphs drawn as lines and heard as tones, three heavy guns aiming at once, 1.5 s grace on waking, 0.8 s extra for attackers behind the camera, a weaker first shot, no single hit from healthy to dead, ground circles for shells, marked arrival points for teleporting Molts. `core/sim.js` `aiGun`, `aiFire` |
| Teaching | Present. The first chapter introduces driving, the main gun, the tribarrel, the sweep and the barrage one objective at a time, with device-specific hints and a glowing control. A nudge after 45 s without progress. `js/main.js` `hints` |
| Mastery | Present. Flanking (front 60%, rear 150%), armor wear, hull-down cover, heat management, perfect dodges that refund most of the cooldown, marked targets, intercepting shells. Defeat names its cause and retries from that objective; each loss eases damage by 10% up to 30%. |
| Reward | Present. Rolling score, streaks, surrenders accepted, chapter tally, contract pay and lasting refits, the shared combined fire. |
| Interface | Present. All text sits at the edges in three layouts (desktop, upright, landscape phone); world markers carry no words. Lagging health bar, damage arcs, edge arrows, radar, cooldown rings, one-press start, auto-pause when hidden, a 0.5 s guard on choices, and a save on every line and objective. `js/hud.js`, `style.css` |
| Everyone can play | Present. Keyboard, mouse, touch and gamepad. Subtitles, warning captions, separate voice volume, text size, shake and flashes to zero, vibration toggle, rebinding, free-cursor aiming, three difficulties, game speed to 50%, automatic fire, hold to fire, any objective skippable. |
| Skipped | Jumping and platforming rules. Snappy on-foot acceleration, because the weight of the hull is the point. |

**Try:** Drive the first fight on Melpomone. If the hull feels sluggish, raise `accel` for `tank` in `core/units.js`; if it slides too much, raise `gripPerSec`. `jinkSpeedMps` and `jinkCooldownSec` set how the dodge feels, and `maxTelegraphs` how crowded a fight gets. If dialogue drags, lower `voiceGapSec`.
