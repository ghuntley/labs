# World of Bloodcraft · hand checks

**Feeling:** Tab a foe, spend a pulse of blood, and feel the hit land before the next cooldown ticks.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Ability buffer 220 ms, interact range 3.6 m, mercy invuln 0.7 s. `js/tuning.js`, `js/sim.js` |
| Movement | Accel 0.08 s, stop 0.06 s, camera lag with `1-exp(-k dt)`. `js/sim.js`, `js/view.js` |
| Response | Input applied on the same frame; abilities flash a refusal toast. `js/main.js`, `js/sim.js` |
| Impact | Hit stop, flash, directional blood burst, floating damage. `js/sim.js` |
| Animation | Walk bob, cloak sway, wisp hover, loot spin. `js/view.js` |
| Camera | Third-person follow, pitch clamp, shake slider to zero. `js/view.js` |
| Sound | Cast, hit, loot, warn, UI; music drone optional. `js/audio.js` |
| Fair fights | Boss telegraphs 0.78–1.1 s; trash wind-up via cooldown. `services/realtime/bloodcraft.mjs` |
| Teaching | First quest is talk to Marshal Needs; gold ! on the nameplate. |
| Reward | XP, gold, rarity loot, infuse, level refill. |
| Interface | Title to play in one press; quest tracker; target frame. |
| Everyone can play | Touch stick, 44 px buttons, shake/flash to zero, captions for telegraphs. |

Try Blood Price at low health: it should refuse. Harvest a full-health wolf: it should refuse. Tab in the copse and watch auto-attack. Stand in the keep ring when the crown flashes.
