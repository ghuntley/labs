# Children of Time · feel review

**Feeling:** Live inside two civilisations across ten thousand years, as a quick, clever hunter on the forest floor and as a fragile human far from home.

Priorities: immediate movement, readable fights that forgive, one press onward through the story, and no scene that can wall a player off. Numbers live in `games/children-of-time/js/tuning.js` (`T`) with switches in `FEEL`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. 110 ms coyote time, 120 ms jump buffer, 180 ms buffer on attack, special and dodge. Hurtbox at 70%, pickups fly in from 4 units, 0.8 s mercy after a hit. `js/sim.js` `buffer`, `movePlayer`, `hurt`, `updateMotes` |
| Movement | Present. Jump derived from height and time, faster fall, short hop on release, quicker stop than start, partial air control, dodge burst. `js/sim.js` `movePlayer` |
| Response | Present. Fixed 60 Hz step with capped catch-up, movement on the first step, shaped sticks, newest key wins, refusal cue. Dynamic resolution. `js/input.js`, `js/main.js` `update`, `adapt` |
| Impact | Present. Hit stop scaled by weight, trauma shake, hit flash, knockback, directional sparks, oversized shots, lingering scorch marks, slow motion on the last kill and perfect dodges. `js/view.js` `handle` |
| Animation | Present. Procedural leg IK, rearing wind-ups, lunges, breathing and palp gestures; humans cross-fade motion capture, turn to the speaker and move their jaws with the recorded voice. `js/creature.js`, `js/human.js`, `js/view.js` |
| Camera | Present. Frame-rate-safe follow with look-ahead, threat framing, wider lens on dodge and boost, cut coverage in conversation. `js/view.js` `groundCam`, `frame` |
| Sound | Present. A cue per verb with pitch jitter, rising in-key pickup tones, ducking, five score cues chosen by scene, ambience beds, vibration. Every line is voiced with a directed emotion; music and effects duck under speech, one press cuts to the next line, and unspoken barks carry into the closing dialogue. `js/audio.js`, `js/voice.js`, `js/main.js` `musicFor`, `speak` |
| Fair fights | Present. 0.5–1 s telegraphs with pose, glow and ground marks; two attack tokens, one when hurt; first shot misses; the last sliver resists; aim assist and magnetism; pressure eases up to 30% after defeats. Melee, spitters, flamers, artillery, pouncers and gunners. `js/sim.js` `AI.foe`, `strike` |
| Teaching | Present. Mote trails, golden markers with edge arrows and a bearing in the corner, a late hint after 12 s, a jump prompt on the first blocked barrier, hints in every puzzle. `js/main.js` `onEvents`, `drawTags` |
| Mastery | Present. Deterministic scenes, one-press retry, checkpoints in stealth, perfect dodges and gates, rally healing, the cause of every defeat. `js/sim.js` `dodged`, `hit` |
| Reward | Present. Rolling score, streaks, gains shown beside the score, codex entries, chapter tallies and bests, the shared Kinship boon. `js/main.js` `chapterDone`, `onBoon` |
| Interface | Present. All text docks to the edges of the view on phones, tablets and desktop (`tests/children-of-time/edges.mjs`). Lagging health bar, cooldown dimming, skippable dialogue and scenes, auto-pause when hidden, automatic saving down to the spoken line and progress inside a scene. `js/main.js`, `js/bookmark.js` |
| Everyone can play | Present. Remapping, toggle sneak, invert, Story difficulty, assist switch, sliders to zero for shake, flash and motion with reduced-motion defaults, interface scale, shapes and text beside colour, subtitles on by default, voice volume, replay and automatic advance. `js/main.js` `settings` |
| Making it good | Present. Timing edges tested and every scene finished by an autopilot on two difficulties. `tests/children-of-time/sim.test.mjs` |

Skipped: wall jumps, grid movement and lock delay do not apply. Platforming gaps are left out so traversal never blocks the story.

## Try by hand

- Run and stop. `accelPerS` and `decelPerS` set the bite of the controls; `camFollowPerS` sets camera lag.
- Fight in 3.2. `magnetU` and `biteRangeU` set reach, `hitStopMs` the weight of a blow, `attackTokens` and `foeHpMul` the pressure.
- Pluck the web in 1.2. `lureWindowS` widens the timing.
- Listen through 2.1. `voiceGapS` sets the beat between lines and `voiceDuckMusic` how far the score drops.
- Sneak in 2.6. `sightU` and `noticePerS` set how alert patrols are.
