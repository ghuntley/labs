// An Unwanted Friend. Original dialogue.
export default {
  'thanks.1': { who: "donkey", text: "Hey, big fella! That was magnificent!", mood: "excited", power: 0.8, dir: "Bursting with gratitude, trotting to keep up.", to: "shrek" },
  'thanks.2': { who: "shrek", text: "Are you talking to... me?", mood: "confused", power: 0.5, dir: "Turning around to find nobody there.", to: "donkey", anim: "look_around" },
  'thanks.3': { who: "donkey", text: "Who else? You showed up and wham! Guards flying everywhere!", mood: "giddy", power: 0.9, dir: "Breathless admiration, right in his face.", to: "shrek" },

  'free.1': { who: "shrek", text: "Go and pester your own friends.", mood: "annoyed", power: 0.5, dir: "Heavy hint, strained politeness.", to: "donkey", anim: "dismiss" },
  'free.2': { who: "donkey", text: "I don't really have any.", mood: "sad", power: 0.5, dir: "Small and honest for a moment.", to: "shrek" },
  'free.3': { who: "donkey", text: "I know! I'll stick with you, you great green bruiser!", mood: "excited", power: 0.8, dir: "Idea strikes like lightning, instantly loud again.", to: "shrek" },

  'shake.1': { who: "shrek", text: "Go home, donkey.", mood: "grumpy", power: 0.6, dir: "Over his shoulder, picking up the pace.", to: "donkey" },
  'shake.2': { who: "donkey", text: "Nice try! I know a shortcut!", mood: "joyful", power: 0.6, dir: "Popping up ahead, delighted with himself.", to: "shrek" },

  'roar.1': { who: "donkey", text: "Wow! Now that was terrifying!", mood: "amazed", power: 0.8, dir: "Genuinely impressed, ears blown back, not scared at all.", to: "shrek" },
  'roar.2': { who: "donkey", text: "And that breath could finish the job all by itself!", mood: "disgusted", power: 0.7, dir: "Recoiling, gagging theatrically, rapid.", to: "shrek" },

  'why.1': { who: "shrek", text: "Why are you still following me?", mood: "annoyed", power: 0.7, dir: "Exasperated, stopping dead.", to: "donkey", anim: "hands_out" },
  'why.2': { who: "donkey", text: "I'm a lonesome little donkey, trotting down the road alone!", mood: "singing", power: 0.7, dir: "Earnest, wobbly, over-the-top crooning, full commitment.", to: "shrek", sung: true },
  'why.3': { who: "shrek", text: "Enough singing! No wonder you've got no friends!", mood: "shouting", power: 0.8, dir: "Snapping, hands over ears.", to: "donkey", anim: "cover_ears" },
  'why.4': { who: "donkey", text: "See? Only a real friend tells it to you straight.", mood: "warm", power: 0.6, dir: "Touched, completely missing the insult.", to: "shrek" },

  'ogre.1': { who: "shrek", text: "Take a good look. What am I?", mood: "weary", power: 0.6, dir: "Slow and deliberate, looming over him.", to: "donkey", shot: "low" },
  'ogre.2': { who: "donkey", text: "Um... somebody very tall?", mood: "confused", power: 0.5, dir: "Squinting upward, trying hard.", to: "shrek", shot: "high" },
  'ogre.3': { who: "shrek", text: "An ogre! Angry mobs, pitchforks! Doesn't that scare you?", mood: "annoyed", power: 0.8, dir: "Incredulous, gesturing at himself.", to: "donkey", anim: "hands_out" },
  'ogre.4': { who: "donkey", text: "Nah.", mood: "joyful", power: 0.5, dir: "Breezy, instant.", to: "shrek" },
  'ogre.5': { who: "shrek", text: "Truly?", mood: "surprised", power: 0.5, dir: "Caught off guard, softer.", to: "donkey" },
  'ogre.6': { who: "donkey", text: "Truly, truly.", mood: "warm", power: 0.6, dir: "Sincere and sunny.", to: "shrek" },
  'ogre.7': { who: "shrek", text: "Oh.", mood: "awkward", power: 0.4, dir: "Disarmed. He has no answer for that.", to: "donkey", anim: "scratch" },

  'name.1': { who: "donkey", text: "I like you, big guy. Got a name?", mood: "warm", power: 0.6, dir: "Friendly, falling into step.", to: "shrek" },
  'name.2': { who: "shrek", text: "...Shrek.", mood: "awkward", power: 0.4, dir: "Reluctant grunt.", to: "donkey" },
  'name.3': { who: "donkey", text: "Shrek! You don't care what anybody thinks. I respect that!", mood: "excited", power: 0.7, dir: "Chatty admiration at full speed.", to: "shrek" },

  'home.1': { who: "donkey", text: "Yuck! Who would choose to live in a dump like this?", mood: "disgusted", power: 0.7, dir: "Blurting it out at the top of the hill.", to: "shrek" },
  'home.2': { who: "shrek", text: "I would. That's my house.", mood: "deadpan", power: 0.5, dir: "Flat and heavy.", to: "donkey" },
  'home.3': { who: "donkey", text: "And it's gorgeous! So much charm on so little money!", mood: "embarrassed", power: 0.8, dir: "Frantic backpedalling.", to: "shrek" },
  'home.4': { who: "donkey", text: "Love that rock. Not many visitors, huh?", mood: "nervous", power: 0.6, dir: "Overdoing it, nodding at a boulder.", to: "shrek" },

  'stay.1': { who: "shrek", text: "I value my privacy.", mood: "grumpy", power: 0.5, dir: "Pointed, hoping the hint lands.", to: "donkey" },
  'stay.2': { who: "donkey", text: "Same here! I hate a pest who won't take the hint.", mood: "warm", power: 0.6, dir: "Oblivious agreement, then a long pause.", to: "shrek" },
  'stay.3': { who: "donkey", text: "So can I stay?", mood: "hopeful", power: 0.6, dir: "Bright and sudden.", to: "shrek" },
  'stay.4': { who: "shrek", text: "But of course!", mood: "sarcastic", power: 0.6, dir: "Mock hospitality.", to: "donkey", anim: "present" },
  'stay.5': { who: "donkey", text: "You mean it?", mood: "joyful", power: 0.8, dir: "Leaping at it.", to: "shrek" },
  'stay.6': { who: "shrek", text: "No.", mood: "deadpan", power: 0.6, dir: "Door slams in one word.", to: "donkey" },
  'stay.7': { who: "donkey", text: "Please! Do you know how it feels to be treated like a freak? ...Right. You do.", mood: "pleading", power: 0.9, dir: "Desperate, begging on his knees.", to: "shrek" },
  'stay.8': { who: "shrek", text: "Fine! Fine. One night. That's all!", mood: "annoyed", power: 0.8, dir: "Caving loudly.", to: "donkey", anim: "hands_out" },

  'inside.1': { who: "donkey", text: "Slumber party! I'll make pancakes! Where do I sleep?", mood: "giddy", power: 0.9, dir: "Bouncing on the furniture.", to: "shrek" },
  'inside.2': { who: "shrek", text: "Outside!", mood: "furious", power: 0.9, dir: "Explosive, pointing at the door.", to: "donkey", anim: "point" },

  'outside.1': { who: "donkey", text: "Sure. Outside works.", mood: "sad", power: 0.5, dir: "Deflating, trudging out, trying to be gracious.", to: "shrek" },
  'outside.2': { who: "donkey", text: "I was born outside. Just me and the dark.", mood: "lonely", power: 0.6, dir: "Talking to the shut door, sighing." },
  'outside.3': { who: "donkey", text: "I'm a lonesome little donkey...", mood: "singing", power: 0.4, dir: "Quiet, mournful reprise, trailing off.", sung: true },
};
