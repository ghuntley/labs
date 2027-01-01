# Princess Flickerbeams · feel review

**Feeling:** Flicker through a blow at the last instant and answer with three bright cuts before the foe has finished swinging.

The five priorities are a dash that goes where it was meant to, cuts that land on the press, attacks that can be read and punished, hits that feel heavy, and a short walk back after falling. Numbers live in `games/flickerbeams/js/tuning.js` (`T`), with on/off switches in `F`. Paths below are relative to `games/flickerbeams/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. One queued action held 180 ms (200 ms for a dash), cleared on pause, hurt and death. Dashes bend up to 20° and stretch 1.8 m to find a landing, and catch a ledge 1.3 m away. Corner nudging, a 0.3 m hurtbox, 1.8 m pickups, 1.1 s mercy. An interrupted repair cell is refunded. `game.js` `queue`, `planDash`, `land`, `nudge`, `endHeal` |
| Movement | Present. 70 ms to full speed, 50 ms to stop, twice as fast turning round. A 5.2 m dash in 170 ms that carries speed out, chains for half cost in a 120–360 ms window, cancels any swing and refunds itself across gaps. `game.js` `stepPlayer`, `doDash`, `canAct` |
| Response | Present. Dashes move and cuts connect on the step they are pressed. Fixed 60 Hz steps, newest key wins, shaped stick, hold to repeat, aim sampled at the step. Hits are predicted locally online. Resolution drops when frames run slow. `game.js`, `input.js`, `net.js` `Mirror`, `main.js` `tick` |
| Impact | Present. 45–90 ms hit stop, 70 ms flash, trauma shake and directional kick, sparks along the blow, knockback and recoil, oversized shots, scorch marks, slow motion on the last kill and on phased blows, a drawn-out warden death. `view.js` `handle`, `onKill`, `gfx/fx.js` |
| Animation | Present. Key poses per stroke and per enemy attack, eased swings, trailing cape and hair, lean into turns, squash on hit, idle glances, head turns toward what is near, footstep dust, drifting motes and rain. `gfx/anim.js`, `view.js` `track`, `ambient` |
| Camera | Present. Frame-rate-safe follow, look-ahead, weight toward foes, wider framing for wardens that never loses the princess, occluders dithered away. `view.js` `updateCamera` |
| Sound | Present. A cue for every verb, varied pitch, rising tones for chains and pickups, panned warnings, a distinct warning per attack shape, a combat layer that follows the fight, ducking, silence before and after a warden, vibration. `cues.js`, `audio.js`, `synth.js` |
| Fair fights | Present. Every attack is drawn on the floor 420 ms or more ahead. Two attackers per kind at once, one when hurt; none from off screen; the first shot misses. Aim assist and cut magnetism. Repair drops favour the hurt, with a pity counter. Seven foes ask seven questions. `attacks.js`, `realm.js` `tokens`, `stepFoe`, `game.js` `onRealm` |
| Teaching | Present. Walk, gap, mannequins, sidearm and a first pair of mites each get their own room. Prompts match the device. Mote leads the way; relays are visible landmarks; shortcuts fold back. `world.js`, `hud.js` `hint`, `view.js` `drawMote` |
| Mastery | Present. Deterministic simulation, 1.3 s respawn at the edge of the fight, the cause named, chain dashes, phased blows, untouched bonuses, ranks, optional third sigils and hidden islets. `game.js` `respawn`, `main.js` `rank` |
| Reward | Present. Chain multiplier, magnetised pickups, rolling score, fanfares scaled to the find, techniques that add verbs, a new sidearm per relay, Chorus as a moment of excess, the Pharos lighting up, an extra ending for all memories. `game.js`, `view.js` `drawStatics` |
| Interface | Present. One press to play, skippable cards, lagging warden bar, repair progress and low light shown in the world, off-screen markers for sisters, auto-pause on tab loss. `hud.js`, `main.js` `bind` |
| Everyone can play | Present. Full remapping, hold to repeat, aim assist, sliders to zero for shake, flashes and glitch, reduced-motion defaults, captions, text size, hatched telegraphs and a marker shape, unranked assists for speed, health and damage. `ui.js` `buildSettings` |
| Making it good | Present. Timing rules tested at their edges, 30, 60 and 144 Hz compared, whole crossings played by an autopilot, switches in `F`, live tuning through `?debug`. `tests/flickerbeams/sim.test.mjs` |

Skipped: jumping, wall and grid patterns, and hidden rubber banding, which fight a flat arena built on readable, repeatable fights.

## Try by hand

- Tap a direction and let go. Lower `accelS` or `stopS` if she feels floaty.
- Chain dashes down the causeway. Widen `chainFromS`–`chainToS` if the rhythm is too strict; change `dashRechargeS` for how often you can dash.
- Cut at an angle past a foe. `magnetConeDeg` and `magnetRangeM` set how far a cut is pulled.
- Cross the stepping stones. `ledgeCatchM` and `ledgeSideM` set how forgiving landings are.
- If fights drag, change warden `hp` in `ENEMIES`; if they feel unfair, lengthen `wind` in `attacks.js` or `mercyS`.
- Set shake, flashes and glitch to zero and play the same arena.
- Check latency and safe areas on a real phone separately from emulation.
