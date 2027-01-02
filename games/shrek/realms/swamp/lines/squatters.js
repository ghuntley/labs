// Get Out of My Swamp. Original dialogue.
export default {
  'noise.1': { who: "shrek", text: "I told you to stay outside!", mood: "annoyed", power: 0.7, dir: "Shouting at the room, sure he knows the culprit." },
  'noise.2': { who: "donkey", text: "I am outside!", mood: "confused", power: 0.5, dir: "Muffled, indignant, from the window.", to: "shrek" },

  'search.1': { who: "shrek", text: "Who's in here?", mood: "grumpy", power: 0.5, dir: "Low growl, prowling his own house." },

  'mice.1': { who: "mouse", text: "Well, gentlemen, it isn't the farm.", mood: "weary", power: 0.5, dir: "Squeaky, resigned elder mouse.", actor: "m0", to: "m1" },
  'mice.2': { who: "gordo", text: "What a splendid bouncy bed!", mood: "joyful", power: 0.7, dir: "Giddy, bouncing on something squishy.", actor: "m2" },

  'grab.1': { who: "shrek", text: "Caught you!", mood: "triumphant", power: 0.6, dir: "Quick snatch.", anim: "grab" },
  'grab.2': { who: "gordo", text: "Ooh, cheese! ...Blech! Dreadful!", mood: "excited", power: 0.6, dir: "Delighted bite, then spitting in disgust.", actor: "m2" },
  'grab.3': { who: "shrek", text: "Ow! That's my ear!", mood: "shouting", power: 0.8, dir: "Yelp of pain and outrage." },
  'grab.4': { who: "mouse", text: "Gordo? Is that you?", mood: "confused", power: 0.5, dir: "Sniffing the air.", actor: "m0", to: "m2" },
  'grab.5': { who: "gordo", text: "However did you guess?", mood: "amazed", power: 0.6, dir: "Genuinely astonished.", actor: "m2", to: "m0" },

  'dwarves.1': { who: "shrek", text: "Oh no. Not on my table!", mood: "disgusted", power: 0.7, dir: "Recoiling at the sight of a glass coffin on his dinner table.", to: "dw0", anim: "hands_out" },
  'dwarves.2': { who: "dwarf", text: "Then where? Somebody's in the bed.", mood: "annoyed", power: 0.6, dir: "Gruff and matter-of-fact.", actor: "dw0", to: "shrek", anim: "shrug" },
  'dwarves.3': { who: "shrek", text: "What?", mood: "confused", power: 0.6, dir: "Sharp double take.", to: "dw0" },

  'wolf.1': { who: "wolf", text: "What?", mood: "deadpan", power: 0.5, dir: "Utterly flat, bored, from under the blankets.", to: "shrek", shot: "close" },

  'drag.1': { who: "shrek", text: "I live in a bog! I put up signs! I'm terrifying! What more do I have to do?", mood: "furious", power: 0.8, dir: "Ranting while hauling a wolf by the collar." },

  'overrun.1': { who: "shrek", text: "No. No, no, no!", mood: "heartbroken", power: 0.8, dir: "Mounting despair as he takes in the crowd." },
  'overrun.2': { who: "shrek", text: "What are you all doing in my swamp?!", mood: "shouting", power: 1, dir: "Enormous bellow that rolls across the swamp.", fx: "echo", shot: "wide" },
  'overrun.3': { who: "fairy", text: "Oh dear.", mood: "afraid", power: 0.5, dir: "Tiny frightened gasp in the silence." },

  'shoo.1': { who: "shrek", text: "Everybody out! Go on, shift! Shoo!", mood: "angry", power: 0.8, dir: "Herding them like geese.", anim: "dismiss" },

  'blame.1': { who: "donkey", text: "Wasn't me. I invited nobody.", mood: "nervous", power: 0.6, dir: "Quick denial, backing off.", to: "shrek" },
  'blame.2': { who: "pinocchio", text: "Nobody invited us. We had nowhere else.", mood: "sad", power: 0.5, dir: "Small, wooden, sorrowful.", to: "shrek" },
  'blame.3': { who: "shrek", text: "Who sent you?", mood: "confused", power: 0.6, dir: "Demanding.", to: "pinocchio" },
  'blame.4': { who: "pig", text: "Lord Farquaad. He huffed, he puffed, and he served an eviction notice.", mood: "afraid", power: 0.6, dir: "Earnest, trembling, Germanic lilt.", actor: "pig0", to: "shrek" },

  'camp.1': { who: "witch", text: "Mind the landing strip, dearie.", mood: "grumpy", power: 0.5, dir: "Croaky air-traffic controller energy.", to: "shrek" },
  'camp.2': { who: "babybear", text: "Have you seen my mama?", mood: "sad", power: 0.6, dir: "Lost and sniffling.", to: "shrek" },

  'guide.1': { who: "shrek", text: "Right. Who can take me to this Farquaad?", mood: "weary", power: 0.6, dir: "Heavy sigh, addressing the crowd." },
  'guide.2': { who: "donkey", text: "Me! I know the way!", mood: "excited", power: 0.9, dir: "Bouncing eagerly.", to: "shrek" },
  'guide.3': { who: "shrek", text: "Anybody else? Anyone?", mood: "deadpan", power: 0.6, dir: "Ignoring him completely, scanning the crowd.", anim: "look_around" },
  'guide.4': { who: "donkey", text: "Pick me! Pick me! I know!", mood: "pleading", power: 0.9, dir: "Frantic hopping, like a schoolchild." },

  'wrong.1': { who: "pinocchio", text: "I know exactly where he is!", mood: "nervous", power: 0.6, dir: "Overconfident squeak just before the nose grows.", to: "shrek" },
  'wrong.2': { who: "shrek", text: "Your nose disagrees.", mood: "deadpan", power: 0.5, dir: "Dry.", to: "pinocchio" },

  'speech.1': { who: "shrek", text: "Fine.", mood: "weary", power: 0.6, dir: "Defeated exhale." },
  'speech.2': { who: "shrek", text: "Listen up, storybook things! Don't unpack! I'm off to see Farquaad and get you all sent home!", mood: "shouting", power: 0.8, dir: "Addressing the whole camp like a reluctant mayor.", anim: "point" },
  'speech.3': { who: "donkey", text: "You and me, Shrek! Two best pals on a grand adventure!", mood: "giddy", power: 0.9, dir: "Ecstatic.", to: "shrek" },

  'road.1': { who: "donkey", text: "Down the road we go, together, you and me!", mood: "singing", power: 0.8, dir: "Belting out a jaunty travel tune.", to: "shrek", sung: true },
  'road.2': { who: "shrek", text: "What did I tell you about singing?", mood: "annoyed", power: 0.7, dir: "Warning growl.", to: "donkey" },
  'road.3': { who: "donkey", text: "Whistling?", mood: "hopeful", power: 0.5, dir: "Bargaining.", to: "shrek" },
  'road.4': { who: "shrek", text: "No.", mood: "deadpan", power: 0.5, dir: "Instant.", to: "donkey" },
  'road.5': { who: "donkey", text: "Humming?", mood: "pleading", power: 0.5, dir: "Last offer, tiny.", to: "shrek" },
  'road.6': { who: "shrek", text: "...Humming's fine.", mood: "weary", power: 0.4, dir: "Long-suffering surrender.", to: "donkey" },
};
