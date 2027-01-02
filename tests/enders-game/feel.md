# Ender's Game · feel review

**Feeling:** A small, outnumbered commander who wins by thinking differently: weightless, fast and clever in the Battle Room, calm and decisive over the fleet, inside a full-cast telling of the story that anyone can finish.

Numbers live in `games/enders-game/js/tuning.js` (`T`), switches in `FEEL`. `tests/enders-game/sim.test.mjs` checks the timing rules.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 200 ms buffer for launching, interacting and dashing, cleared on pause and between activities. 250 ms coyote time for a free push off a wall. 5° aim cone (11° on touch and gamepad), 250 ms sticky lock, 125% rings. The last fifth of the suit freezes more slowly, 1.5 s mercy after thawing, suits thaw out of fire. Presses during hit stop are kept. Generous pick radius for squadrons and a wasted Doctor Device costs nothing. `battle.js`, `fleet.js`, `sim.js` |
| Movement | Present. Weightless drift with momentum that bleeds away slowly, launches at 17 m/s, faster off walls, two recharging air launches, a brake. Checked at 30, 60 and 144 Hz. On foot 110 ms to full speed and 80 ms to stop. `battle.js` `stepMe`, `sim.js` `drive` |
| Response | Present. Fixed 60 Hz step, refusal sound for every blocked action, shaped sticks, stick friction over a target, dragging on the Fire button keeps aiming, drag fallback when the mouse cannot be captured, dynamic resolution. `input.js`, `main.js` `adapt` |
| Impact | Present. Shock rings, sparks and a light flash on each freeze, 70 ms hit stop and frost when frozen, trauma shake, vibration, slow motion on the last freeze, chain reactions that hop ship to ship, the planet burst. `gfx/battleview.js`, `gfx/fleetview.js` |
| Animation | Present. Dive, aim, shield and frozen poses, frost creeping up the suit, banking, tumbling after a freeze. Lip sync from the recorded voice, expressions that follow each line's mood, heads that turn to the speaker. `gfx/actors.js`, `anim.js`, `view.js` |
| Camera | Present. Over-the-shoulder chase camera that stays out of stars and walls, wider lens and pull-back on launch, slight roll. The fleet camera turns to fit upright screens. Framed dialogue shots with a clear line of sight. `gfx/battleview.js` `camera`, `view.js` |
| Sound | Present. Every line voiced, with radio colouring for squadron leaders. Music ducks under speech. A cue per verb, rising pitch for streaks, a warning tone before enemy fire, ambience per place, 20 orchestral loops. `audio.js` |
| Fair fights | Present. 0.7 s visible wind-up before fire, at most two attackers at once and one when badly hurt, 3 s grace at the start, each enemy's first shot starts wide, fire from behind hurts less. Mines warn for 1.2 s. `battle.js` `mayTarget`, `fight` |
| Teaching | Present. Abilities arrive one at a time: flying, racing, firing, the shield, the spin, then orders. The drill prompts for each new move. A tip before each challenge, device-specific hints that shorten on repeats, a nudge after 30 s idle. `hud.js` `hintFor` |
| Mastery | Present. Faster freezes up close, free launches off walls, cover, shield and spin timing, mixing orders against an adapting enemy, matching each leader to the right job, lining up long chains. Three difficulties, named cause of failure, retry in place. Each retry is 15% gentler and any challenge can be skipped. |
| Reward | Present. Rolling score, streak and chain bonuses, flawless and intact-fleet bonuses, optional discoveries, chapter results, shared readiness and three leaderboards. |
| Interface | Present. All text docked at the edges, arrows toward off-screen threats and goals, a lock ring that fills, a suit gauge with a lingering loss, cooldowns on buttons, one press to continue, auto-pause when hidden, autosave and a journal that replays any line. `hud.js`, `main.js` |
| Everyone can play | Present. Subtitles, sound captions, separate voice volume, shake, flash, camera motion and depth of field to zero, automatic fire, aim help, toggle instead of hold, rebinding, text size, shapes as well as colours for friend and foe, touch and gamepad, Story difficulty. |
| Skipped | Keeping text away from the edges (the project asks for edge-docked text). A quick stop in the Battle Room, because drift is the point. Random loot and combos. The story sets the pace. |

**Try:** In "First flight", launch around the room. If drift feels loose, raise `brDriftPerS`. Against Rabbit Army, `hurtPerS` and `foeTokens` set the pressure and `aimConeDeg` the forgiveness of the beam. In "The globe", `doctorChainM` sets how far a chain travels. If lines follow each other too closely, raise `lineGapS`.
