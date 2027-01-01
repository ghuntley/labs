# The Jinx of Gibber Isle · hand checks

**Feeling:** Poke at a painted pirate town at your own pace, and be rewarded with a joke, a useful oddity or a sharper comeback.

Priorities: Ned sets off on the first frame, small props are easy to hit with a finger, dialogue can always be hurried or skipped, a lost duel still teaches something, and nobody gets permanently stuck. Jumping, coyote time, aim assist and timers in the story do not suit this game. Evidence is relative to `games/monkey-island/js/`.

| Area | Status and evidence |
| --- | --- |
| Forgiveness | Present. Extra hotspot padding for fingers, smallest target wins, double-tap window, guards against the click that opened a line or menu, tap empty floor to put an item down. `motion.js:41–56`, `main.js:231,292–313` |
| Movement | Present. Quick start, eased stop, depth-scaled speed, retarget mid-stride, double-tap to run or leave at once. `motion.js:11–34`, `stage.js:197–228` |
| Response | Present. Walk marker and movement on the same frame, lines advance on press, long scenes skippable. `stage.js:160–166`, `main.js:264–271` |
| Impact | Present. Hit stop, sparks, decaying shake and a step of ground gained per exchange. `stage.js:399–424` |
| Animation | Present. Eased pose blending, IK limbs, breathing, blinking, lip flap, brows per mood, held props. `cast.js:155–460` |
| Camera | Present. Damped follow with look-ahead, swipe to pan, framing for duels, lift above choice menus. `stage.js:477–521` |
| Sound | Present. Varied steps and clashes, per-speaker murmur, ducking under stings, crossfades, ambience, samples built off the main thread. `audio.js:56–178` |
| Fair fights | Present. First exchange is always answerable, every list holds the right answer, live duels are consensual and refereed by shared rules. `duel.js:98–143`, `cove.js:70–195` |
| Teaching | Present. Tully explains the goals, the first puzzle is signposted, three tiers of hint, a nudge after misses or idling. `story.js:855–899`, `stage.js:457–463` |
| Mastery | Present. Learned comebacks, rephrased insults from Isolde, personal secrets for Gloam, sore spots and quick ripostes live. `duel.js:25–29`, `cove.js:80–105` |
| Reward | Present. Pickups fly to the satchel, deed banners, five hidden doubloons, itemised renown. `stage.js:280–289`, `state.js:44–55` |
| Interface | Present. Sentence line previews the action, seen topics are dimmed, edge arrows for offscreen exits, chart for revisits. `main.js:154–163,417–431`, `stage.js:663–722` |
| Everyone can play | Partial. Keyboard play, text speed and size, manual advance, speech backing, always-on markers, duel assist, zeroable shake and flash, separate volumes. No key rebinding. `main.js:361–380,637–680` |
| Making it good | Present. Cached backdrops, adaptive resolution, 30/60/144 fps checks, full playthrough in a browser. `stage.js:43–52`, `main.js:684–692`, `tests/monkey-island/` |

Click across the quay and then the other way mid-stride. Ned should turn at once. Adjust `walkAccelSec` and `walkSpeedPxPerSec` in `tuning.js` if he feels heavy. Double-tap a door; tune `doubleTapMs` if single taps get read as hurrying. On a phone, tap just beside the bait bucket (`touchSlopPx`) and hold on Tully (`longPressMs`). Lose to Lorenzo on purpose and check the rematch is easier. In a duel, compare `hitStopSec` and `clashSec`, then repeat with shake and flash at zero. Open a second profile, decline one challenge, win another, and close the tab mid-duel. Real iPhone Safari still needs a hand check.
