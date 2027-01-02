# Electric Sheep · feel review

**Feeling:** Sit across from someone who may not be human, watch their eyes and the needles, and decide what they are, knowing the call will follow you.

Priorities: readings that are legible and fair, faces that react before words do, performances that carry the scene, and no dead ends. Numbers live in `games/electric-sheep/core/tuning.js` (`T`) with switches in `F`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Standoff presses are buffered 200 ms and accepted 120 ms late. Climb steps queue. Beacons count at 1.15× their radius and traffic hits at 0.7×. Searches widen after 25 s. Any mark can be revised and a verdict needs two presses. `core/trials.js`, `js/interview.js` |
| Movement | Partly. Flight strafes with eased acceleration and boost carries over. Platforming patterns do not suit a conversation game. `core/trials.js` `Flight` |
| Response | Present. Every press answers on the next frame; refused actions sound. Spoken questions can be cut short. Resolution, then gathered light, then relief in flight drop before frames do. `js/main.js` `frame`, `js/interview.js` `hurry` |
| Impact | Present. Trauma shake, 90 ms hit stop, flash, streaked sparks, a discharge that lights the room, recoil and slow motion on a fall. Verdicts land with a stamp. `js/gfx/stage.js` `shoot`, `down` |
| Animation | Present. Breathing, blinks, saccades, gaze that follows the speaker, lip sync driven by the recording, blush and pupil driven by the same curve as the needles, grazing animals. `js/gfx/actor.js`, `js/interview.js` `perform` |
| Camera | Present. Frame-rate-safe glides, cuts on large changes, closer framing for strong feeling, wider lens and speed streaks on boost, depth of field on close shots, where light shafts thin so faces stay clear. `js/gfx/camera.js`, `js/director.js` `direct` |
| Sound | Present. A cue for every verb with pitch jitter, rising tones for beacon chains, twelve score moods, music ducked 9 dB under speech, room tone per set and treatments for thoughts, vidphone and television. `js/synth.js`, `js/voice.js` |
| Fair fights | Present. A 450 ms wind-up before each draw, the first miss only grazes, each loss widens the window 15%. Stones are marked 1.7 s ahead. Eight subject profiles ask for different questions. `core/trials.js` `Duel`, `core/vk.js` |
| Teaching | Present. The first interview is a coached screening with a guided chart. Clues found in a scene unlock questions. A hint appears after 45 idle seconds. `js/interview.js`, `story/kit.js` `clue` |
| Mastery | Present. Deterministic readings and checks, grades per chapter, the true onset of every reading shown after the verdict, harder profiles as a checkpoint shift goes on. `core/suspects.js` `LEVELS` |
| Reward | Present. Experience for every discovery, bounties, animals that appear on the roof, perks that add verbs, an archive of 76 entries. `core/rpg.js` |
| Interface | Present. One press to play. Agitation shows on the face as sweat and darting eyes. Auto-pause when hidden. Dialogue and every action scene can be skipped. Text stays at the edges, with layouts for desktop, tablets and phones either way up, and the camera keeps the subject in the space left clear. `js/main.js`, `js/ui.js` `layoutFor` |
| Everyone can play | Present. Assisted mode guides readings and widens timing. Shake, flash and sway go to zero and follow reduced-motion. Subtitles always on, sound captions, text size, separate voice volume. Trace channels differ by dash as well as colour. Keys are not remappable; every action also has a button. `js/main.js` `settings` |
| Making it good | Present. Timing edges, 10 to 144 Hz, every interview solvable, every chapter played along many paths. Live tuning through `__es.T` with `?debug`. `tests/electric-sheep/*.test.mjs` |

## Try by hand

- Read a trace. `vkReflexMaxSec` sets the shaded band and `vkReadLockSec` how soon a mark is accepted.
- Draw in a standoff. `duelWindowSec` and `duelGraceSec` set how forgiving it is.
- Listen through a scene. `voiceTailSec` sets the pause between lines and `voiceDuckDb` how far the music drops.
