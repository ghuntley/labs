# My Barking Bestie · hand checks

**Feeling:** a very good dog in a very serious 1982 music video, chasing an endless, absurd demon invasion while the numbers go gloriously out of control.

Paths are relative to `games/barking-bestie/js/`. Every number is in `tuning.js`; `SW` switches patterns off for comparison.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Skills pressed up to 250 ms early are buffered and dropped on knockout. A dodge up to 120 ms after impact still counts. Brief mercy after heavy hits. `combat.js` `press`, `dodge`, `hurt` |
| Movement | The dog fights in place, so movement is staging: quick lunges with eased returns, knockback, a dodge hop, running between encounters. `view.js` |
| Response | Bark, dodge and skills act on pointer down. Fixed 20 Hz simulation. Holding bark or an allocation button repeats. Refusals shake, buzz and explain. A clicked button never swallows Space. Quality drops on slow devices. `app.js`, `ui.js`, `bestie.js` |
| Impact | Hit stop scaled by weight, trauma shake, capped flashes, knockback, directional sparks, slow motion on perfect dodges and boss kills, bigger deaths than hits. `view.js` `on` |
| Animation | Spring squash, lean, wagging tails, flapping ears, blinking, breathing, wind-up and howl poses, ambient rain, embers and fireflies. `chars.js`, `view.js` |
| Camera | Frame-rate independent damping, wider framing for bosses, punch on heavy hits, letterbox for Archfiends and Frenzy. `view.js` `update` |
| Sound | A sound per verb with variants and pitch changes, rising pentatonic kibble streaks, ducking, seven arrangements that follow zone, boss and Frenzy, haptics. `synth.js`, `music.js`, `cues.js`, `audio.js` |
| Fair fights | Every heavy attack has a one-second telegraph with a closing ring and a hiss. Delayed first attack, one last sliver per fight, pity drops, roles that ask different things, automatic retreat after three losses. `combat.js` |
| Teaching | Harmless strays before the Hunt opens. One tab at a time, with the next unlock teased. Contextual hints retire once practised. `app.js` `coach` |
| Mastery | Dodging is easy, perfect dodging pays a counter. Seven challenges, an endless Cat Tree, two harder difficulties. Knockouts say what to try. `combat.js` `knockedOut` |
| Reward | Nested goals from one level to mastery of a set. Kibble flies home, Treats count up, lucky finds, the Lost Dog Tag, Frenzy as excess power, gear visible on the dog. |
| Interface | Two taps to play. Lagging health bars, odds shown with icons and words, allocation can always be undone, autosave, backup and export. `panels.js`, `save.js` |
| Everyone can play | Rebindable keys, zeroable shake and flash, reduced motion, captions, larger text, optional damage numbers, automation for skills, training, bosses and Frenzy. |

Skipped on purpose: jumping, coyote time, aim help and attack tokens (one opponent at a time, no free movement).

**Try:** start a game, split your Zoomies and fight the first boss by hand. If perfect dodges feel tight, raise `perfectDodgeMs` or `telegraphMs`. If early bosses drag, lower `bossBase`. If impacts feel busy, lower `hitStopHeavyMs` or `traumaPerHit`.
