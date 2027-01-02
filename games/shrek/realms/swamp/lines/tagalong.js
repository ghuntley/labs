// An Unwanted Friend. Original dialogue.
export default {
  'thanks.1': { who: "donkey", text: "Hey! Mind if I say a word? You were unbelievable back there!", mood: "excited", power: 0.8, dir: "Eager and breathless, trotting after him; stress \"unbelievable\". Hero worship spilling out.", stress: "unbelievable", to: "shrek" },
  'thanks.2': { who: "shrek", text: "Are you talking to... me?", mood: "confused", power: 0.5, dir: "Slow, glancing over both shoulders; stress \"me\". Nobody has ever spoken to him kindly.", stress: "me", to: "donkey", anim: "look_around" },
  'thanks.3': { who: "donkey", text: "Of course I am! Those guards thought they owned the forest. Then you show up and wham, they're tumbling over each other like toddlers!", mood: "giddy", power: 0.9, dir: "Rapid and admiring, acting out the fight; stress \"wham\". Reliving the best moment of his week.", stress: "wham", to: "shrek" },
  'thanks.4': { who: "shrek", text: "That's wonderful. Truly.", mood: "sarcastic", power: 0.4, dir: "Flat and slow, already walking on; stress \"wonderful\". Hoping sarcasm ends the conversation.", stress: "wonderful", to: "donkey" },

  'free.1': { who: "donkey", text: "Oh, it feels good to be free!", mood: "joyful", power: 0.7, dir: "Big exhale of relief; stress \"free\". Stretching into his new liberty.", stress: "free", to: "shrek" },
  'free.2': { who: "shrek", text: "Why don't you go celebrate with your own friends?", mood: "annoyed", power: 0.5, dir: "Measured and pointed; stress \"own\". A polite shove toward the exit.", stress: "own", to: "donkey", anim: "dismiss" },
  'free.3': { who: "donkey", text: "I've got nobody. And there's no way I'm heading off on my own.", mood: "sad", power: 0.5, dir: "Quieter and slower; stress \"nobody\". A flash of real loneliness under the chatter.", stress: "nobody", to: "shrek" },
  'free.4': { who: "donkey", text: "Wait, I've got a brilliant idea! I'll stick with you, you great green wrecking ball! Together we'll scare the wits out of anybody!", mood: "excited", power: 0.8, dir: "Lighting up instantly and picking up speed; stress \"brilliant\". He has appointed himself a partner.", stress: "brilliant", to: "shrek" },

  'roar.1': { who: "donkey", text: "Wow! Now that was terrifying!", mood: "amazed", power: 0.8, dir: "Quick and appreciative, not scared at all; stress \"that\". Reviewing the roar like a critic.", stress: "that", to: "shrek" },
  'roar.2': { who: "donkey", text: "And if that doesn't work, your breath will finish the job. You need a mint, because that stinks! You nearly singed my nose hairs off!", mood: "disgusted", power: 0.7, dir: "Chattering on while wafting the air; stress \"breath\". Brutally honest and meaning it kindly.", stress: "breath", to: "shrek" },

  'ramble.1': { who: "donkey", text: "...and then I ate a bush of rotten berries. The fumes coming out my back end that day were something fierce.", mood: "playful", power: 0.6, dir: "Mid-story, an hour of chatter implied; stress \"then\". Cheerfully oblivious that he's oversharing.", stress: "then", to: "shrek" },

  'shake.1': { who: "donkey", text: "Nice try! I know a shortcut!", mood: "joyful", power: 0.6, dir: "Chirpy pop-up from ahead on the path; stress \"shortcut\". Delighted to win a game only he is playing.", stress: "shortcut", to: "shrek" },

  'why.1': { who: "shrek", text: "Why are you following me?", mood: "annoyed", power: 0.7, dir: "Stopping dead, exasperation boiling over; stress \"following\". He dreads the answer.", stress: "following", to: "donkey", anim: "hands_out" },
  'why.2': { who: "donkey", text: "Nobody walks beside me now, nobody calls my name. But a fella needs a friend!", mood: "singing", power: 0.7, dir: "Wobbly, overwrought ballad swelling to a big held note; stress \"friend\". Sincere beneath the terrible singing.", stress: "friend", to: "shrek", sung: true },
  'why.3': { who: "shrek", text: "Stop singing! No wonder you haven't got any friends!", mood: "shouting", power: 0.8, dir: "Exploding with hands over his ears; stress \"singing\". Cruel in the heat of the moment.", stress: "singing", to: "donkey", anim: "cover_ears" },
  'why.4': { who: "donkey", text: "See? Nobody but a real friend tells it to you straight like that.", mood: "warm", power: 0.6, dir: "Touched and unhurried; stress \"real\". He turns an insult into proof of friendship.", stress: "real", to: "shrek" },

  'ogre.1': { who: "shrek", text: "Now listen, wee donkey. Have a proper gander. What do you see?", mood: "weary", power: 0.6, dir: "Slow and deliberate, looming over him; stress \"see\". Spelling out the obvious.", stress: "see", to: "donkey", shot: "low" },
  'ogre.2': { who: "donkey", text: "Uhh... extremely tall?", mood: "confused", power: 0.5, dir: "After a long squint upward; stress \"extremely\". A hopeful guess from someone who doesn't see monsters.", stress: "extremely", to: "shrek", shot: "high" },
  'ogre.3': { who: "shrek", text: "Wrong! An ogre! The sort folk chase with torches and pitchforks. That doesn't put you off?", mood: "annoyed", power: 0.8, dir: "Bursting out, then mimicking a villager; stress \"ogre\". Baffled the usual reaction isn't coming.", stress: "ogre", to: "donkey", anim: "hands_out" },
  'ogre.4': { who: "donkey", text: "Nope.", mood: "joyful", power: 0.5, dir: "Quick, sunny and instant; stress \"Nope\". Not a flicker of doubt.", stress: "Nope", to: "shrek" },
  'ogre.5': { who: "shrek", text: "Honestly?", mood: "surprised", power: 0.5, dir: "Slower and quieter, caught off guard; stress \"Honestly\". He hardly dares believe it.", stress: "Honestly", to: "donkey" },
  'ogre.6': { who: "donkey", text: "Honestly, honestly.", mood: "warm", power: 0.6, dir: "Easy and warm, doubling down; stress \"honestly\". Complete sincerity.", stress: "honestly", to: "shrek" },

  'name.1': { who: "donkey", text: "Boy, you're my kind of fellow. What do they call you?", mood: "warm", power: 0.6, dir: "Easy and friendly; stress \"call\". Offering friendship as the most natural thing.", stress: "call", to: "shrek" },
  'name.2': { who: "shrek", text: "Uh... Shrek.", mood: "awkward", power: 0.4, dir: "Hesitant, after a pause; stress \"Shrek\". Rusty at introducing himself.", stress: "Shrek", to: "donkey" },
  'name.3': { who: "donkey", text: "Here's the best part about you, Shrek. You couldn't care less how the world sees you. I admire that.", mood: "excited", power: 0.7, dir: "Breezy and admiring at an easy trot; stress \"less\". Sealing the friendship on his own authority.", stress: "less", to: "shrek" },

  'home.1': { who: "donkey", text: "Would you look at this place. What kind of creature lives in a dump like this?", mood: "disgusted", power: 0.7, dir: "Blurting out his disgust from the top of the rise; stress \"look\". No filter whatsoever.", stress: "look", to: "shrek" },
  'home.2': { who: "shrek", text: "That happens to be my house.", mood: "deadpan", power: 0.5, dir: "Level and unimpressed; stress \"house\". Letting the embarrassment land.", stress: "house", to: "donkey" },
  'home.3': { who: "donkey", text: "And it's gorgeous! You've got a real gift for decorating. Amazing what you've done on such a tight budget.", mood: "embarrassed", power: 0.8, dir: "Instant, overcorrected enthusiasm; stress \"gorgeous\". Scrambling to take it back.", stress: "gorgeous", to: "shrek" },
  'home.4': { who: "donkey", text: "And that boulder! Now there's a handsome piece of rock.", mood: "nervous", power: 0.6, dir: "Hastily grasping at anything to praise; stress \"handsome\". Painfully transparent.", stress: "handsome", to: "shrek" },
  'home.5': { who: "donkey", text: "Guess you don't do much entertaining, huh?", mood: "awkward", power: 0.5, dir: "Reading the warning signs, slowing down; stress \"entertaining\". A tentative observation.", stress: "entertaining", to: "shrek" },

  'stay.1': { who: "shrek", text: "I value my privacy.", mood: "grumpy", power: 0.5, dir: "Firm and deliberate; stress \"privacy\". A hint delivered with a sledgehammer.", stress: "privacy", to: "donkey" },
  'stay.2': { who: "donkey", text: "Me too! I hate it when you keep dropping hints and somebody just won't leave, and next thing you know, nobody's saying a word.", mood: "warm", power: 0.6, dir: "Rambling in total obliviousness, trailing off into the very silence he describes. Stress \"won't\".", stress: "won't", to: "shrek" },
  'stay.3': { who: "donkey", text: "So could I move in? Pretty please?", mood: "hopeful", power: 0.6, dir: "Popping the question after the pause, then sweeter; stress \"move\". Shameless hope.", stress: "move", to: "shrek" },
  'stay.4': { who: "shrek", text: "Why, of course!", mood: "sarcastic", power: 0.6, dir: "Grand, booming false welcome; stress \"of course\". Setting the trap.", stress: "of course", to: "donkey", anim: "present" },
  'stay.5': { who: "donkey", text: "You mean it?", mood: "joyful", power: 0.8, dir: "Leaping with joy; stress \"mean\". Falling for it completely.", stress: "mean", to: "shrek" },
  'stay.6': { who: "shrek", text: "No.", mood: "deadpan", power: 0.6, dir: "One flat, immediate drop; stress \"No\". The trap snaps shut.", stress: "No", to: "donkey" },
  'stay.7': { who: "donkey", text: "I'm begging you! You've no idea how it feels when everybody calls you a freak! ...Okay, perhaps you have. All the more reason to team up!", mood: "pleading", power: 0.9, dir: "Desperate rush, a sheepish beat in the middle, then back to full pestering. Stress \"freak\".", stress: "freak", to: "shrek" },
  'stay.8': { who: "shrek", text: "All right! All right! But one night only!", mood: "annoyed", power: 0.8, dir: "Throwing up his hands in surrender, then laying down the law. Stress \"All right\".", stress: "All right", to: "donkey", anim: "hands_out" },

  'inside.1': { who: "donkey", text: "What a night this'll be! We'll trade rugged tales till dawn, then I'll whip up waffles! So which bed is mine?", mood: "giddy", power: 0.9, dir: "Bouncing on the furniture at full tilt; stress \"waffles\". Planning the sleepover of his dreams.", stress: "waffles", to: "shrek" },
  'inside.2': { who: "shrek", text: "Outside!", mood: "furious", power: 0.9, dir: "One thunderous word; stress \"Outside\". The end of his patience.", stress: "Outside", to: "donkey", anim: "point" },

  'outside.1': { who: "donkey", text: "Oh. Well, I guess that's fair. We hardly know each other, so outside is probably best.", mood: "awkward", power: 0.5, dir: "Deflating slowly, trying to save face; stress \"best\". Pretending it was partly his idea.", stress: "best", to: "shrek" },
  'outside.2': { who: "donkey", text: "I mean, I like the outdoors. I was born outdoors. I'll just sit out here. All by myself.", mood: "lonely", power: 0.6, dir: "Calling through the door with forced cheer that sags; stress \"like\". Making sure he's overheard.", stress: "like" },
  'outside.3': { who: "donkey", text: "Nobody walks beside me now...", mood: "singing", power: 0.4, dir: "A thin, mournful reprise trailing away; stress \"beside\". Half performance, half true.", stress: "beside", sung: true },
};
