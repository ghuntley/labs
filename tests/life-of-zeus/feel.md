# Long Live Zeus · hand checks

**Feeling:** a swaggering, slightly ridiculous god grows from a helpless infant into the master of the storm, and refuses to let anyone end his story.

Paths are relative to `games/life-of-zeus/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Coyote time, buffered jump, dash, strike and smite, small hurtbox, magnetised pickups, mercy time, dash grace, self-aiming strikes. Rhea covers for a hesitant newborn. `sim.js`, `grab` in `chapters.js` |
| Movement | Jump derived from height and apex time, variable height, heavier fall, apex hang, fast start and stop, double jump, dash burst. Each form has its own speed and reach. `tuning.js`, `FORMS` in `content.js` |
| Response | 60 Hz fixed step with interpolation, newest direction wins, held controls survive a change of battle, refusals sound and shake the meter. `genesis.js`, `hud.js` |
| Impact | Tiered hit stop in solo only, trauma shake, hit flashes, layered bursts, slow motion on perfect dodges and fallen bosses. `genesis.js`, `view.js`, `fx.js` |
| Animation | Jointed figures with squash, flowing capes and hair, throw and summon poses, idle shrug, dash afterimages. `rig.js`, `beasts.js` |
| Camera | Damped follow with look-ahead and weight toward bosses. `view.js` |
| Sound | Variants per verb, rising pickup notes, ducking under thunder, twelve arrangements rendered off the main thread. `synth.js`, `cues.js`, `music.js`, `audio.js` |
| Fair fights | Every attack winds up visibly; ground is hatched before impact; attack tokens limit crowds; falling names its cause and a counter. `foes.js`, `CAUSES` |
| Teaching | One verb at a time through infancy and youth, then late hints after repeated trouble or idling. `chapters.js`, `hint` in `genesis.js` |
| Mastery and reward | Perfect dodges, combos up to ×4, recoverable spilled glory, boss weak points, three laurels a chapter, twelve epithets, six mantles, harder retellings. |
| Everyone can play | Zeroable shake and flash, ambient motion toggle, captions, larger text, rebinding, automatic striking, slower speed, extra ichor, chapter skipping. |

Skipped on purpose: manual aiming (it would crowd the touch layout and slow the power fantasy), wall jumps, rubber banding.

**Try:** hold J through the first wave of the Titanomachy and dash through a guard. If bosses drag, lower their `hp` in `BOSSES` (`foes.js`). If smiting feels scarce, raise `stormPerHit`. If the Pantheon is too gentle, raise `KINDS[].hit` in `referee.js`.
