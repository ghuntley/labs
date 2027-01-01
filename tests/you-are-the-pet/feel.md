# Raise Your Human · hand checks

**Feeling:** a scheming gremlin works the backstage of a cheap keychain toy and trains a hopeless giant with beeps, bonks and well-aimed poop.

Paths are relative to `games/you-are-the-pet/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Coyote time, jump and kick buffers, wider bonk reach while steering the cursor, small hurtbox, large pickup box, mercy time, kick magnetism. `sim.js` (`stepPet`, `tryBonk`, `kick`) |
| Movement | Jump from height and apex time, variable height, heavier fall, apex hang, fast start and stop, kick as a burst. A tap clears the flush; only a held jump reaches buttons. `tuning.js`, `ROOMS` in `sim.js` |
| Response | Input is applied inside the event handler in solo; 120 Hz fixed step with interpolation; newest direction wins; refusals buzz and wobble. `hatch.js` |
| Impact | Hit stop in solo, trauma shake, layered bursts, splats left on the floor, brief slow motion on fainting. No hit stop in shared rooms. `view.js`, `fx.js` |
| Animation | Squash springs, lean, lagging ears and tails, eye tracking, idle smugness and sleep, expressive giants. `petart.js`, `people.js` |
| Camera | Fixed stage. A gentle follow camera only if a wide room ends up on a tall screen. |
| Sound | A sound per verb with variants, rising notes for juggles and pickups, gibberish voices, ducking, six arrangements of one theme. `synth.js`, `music.js`, `audio.js` |
| Fair play | Every hazard is telegraphed for about a second; flies shiver before diving; no hidden help. |
| Teaching | A skippable first-day lesson on the real rules, then late hints after repeated trouble. `tutorial.js`, `hatch.js` |
| Mastery and reward | Mid-air catches, bank shots, combos, Zoomies, three goals a day, pick one of three mutations, twelve forms, eight colours. |
| Everyone can play | Zeroable shake and flash, tilt toggle, captions, larger text, rebinding, slower solo speed and a sturdier pet. Icons carry shapes and names. |

Skipped on purpose: platforms and wall jumps (one flat stage keeps the buttons readable), rubber banding.

**Try:** beep twice, walk under MEAL and hold jump. If ordinary hops bonk buttons, raise the gap by lowering `iconY` in `tuning.js`. If choosing feels rushed, raise `fuse` for that day in `content.js`. If kicks whiff, raise `kickReach`.
