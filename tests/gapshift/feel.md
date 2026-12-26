# Gapshift feel review

Gapshift should feel like threading a needle at speed: the bike answers every nudge, the release is yours to time, and there's just enough room to risk a trick.

## Before the pass

Evidence is against `f760e61`, relative to `games/gapshift/` (JS in `js/`). This is a Three.js stunt racer with a 120 Hz rider simulation, a shared truck clock and non-solid peers. The repeat loop is **line up → release → throw a move → land**.

| Category | Finding |
| --- | --- |
| Response | Partial. Fixed steps and tap snapshots are present, but the first catch-up step consumes all edges, including a very recent release (`main.js:204–210,219–236`). Adaptive resolution counts renders (`view.js:94–99`). The shared stick already has a radial dead zone; opposite keys cancel (`../skyspine/js/input.js:22–40,49–55`). |
| Forgiveness | Partial. Independent queues and safe held repeats exist, but taps on the ground vanish and re-taps never expire (`race.js:28–48,221`). Coyote time, steering magnets and relaxed truck hitboxes don't fit a timed release through real moving walls (`course.js:140–149`). |
| Movement | Partial. Charged hops, grade inheritance, boost and air control are present (`race.js:66–100,169–198`); two filters delay lateral corrections (`race.js:147–150`). In a 100 ms full steer, only 0.056 m of the eventual 0.48 m happens before release. |
| Impact | Present. Slow motion waits for the rear tyre, with a flash, chime and distinct bail (`race.js:206–216`, `main.js:210–217`). Hit stop would desync the crossing. |
| Animation | Present. Eased stunt poses, lean, suspension and contact dust already carry weight (`bike.js:111–125,212–245,351–357`, `view.js:11–48`). |
| Camera | Partial. The chase view frames the gap, but road shake, lens changes, stunt rotation and crash roll are compulsory (`view.js:177–207`). |
| Sound | Present. Stereo engines, wind, green, takeoff, spin, landing and bail are distinct (`audio.js:40–84`). Music and rumble aren't needed for timing. |
| Fair fights | Present. One telegraphed pass and swept collisions (`race.js:105–128`, `course.js:86–149`); no combat or catch-up assists. |
| Teaching | Partial. Centered first gate, shrinking windows, STOP/JUMP and explicit directions teach the line; a bad release still says “Hold line” (`course.js:21–33`, `main.js:145–162`). |
| Mastery | Partial. Deterministic course, quick retry and best points exist, but the result identifies a truck part rather than how far the release missed (`main.js:103–116,228–230`). |
| Reward | Present. Optional tunnel risk, combo multiplier, margin points and immediate boost (`race.js:66–84`). No change to scoring or odds. |
| Interface | Partial. One-press start, paired timing bars and an alignment tick are present; no release verdict (`index.html:38–49`, `main.js:187–202`). |
| Everyone can play | Partial. Touch, keyboard, text alongside color and mute are present. A zero-motion/flash option is missing (`index.html:32–59`, `main.js:176–177`, `view.js:180–205`). |
| Making it good | Partial. Deterministic offline clock and real release sweeps exist (`main.js:9,90–93`, `tests/gapshift/ride.test.mjs`); comparison switches and render-rate replays are missing. |

## A/B by hand

Use `/games/gapshift/?demo=1`. Change one switch in `games/gapshift/js/tuning.js` and reload between rides.

1. `timedInputEnabled`: release at the same part of green under a busy renderer. Timing should follow the edge, not the previous draw. Keep `stepSec` fixed when comparing.
2. `aerialBufferEnabled`: tap and release Trick just before a lip, or near the catch of a tailwhip. Shorten `aerialBufferSec` if an old tap surprises you.
3. `quickSteeringEnabled`: feather the stick into the blue strip and reverse. Lower `steerStopSec` for less drift; increase `steerStartSec` for gentler starts.
4. `releaseFeedbackEnabled`: try either side of green and then its center. `perfectReleaseHalfWidthSec` changes recognition only, never the safe opening.
5. `motionEffectsEnabled`: compare a POV flip and a landing in both cameras with **Reduce motion & flashes** in Help or Pause. The horizon should stay steady and the timing cue must remain visible.
