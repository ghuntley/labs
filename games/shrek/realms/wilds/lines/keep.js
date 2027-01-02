// Looking for Stairs. Original dialogue.
export default {
  'enter.1': { who: "donkey", text: "You scared?", mood: "whisper", power: 0.6, dir: "Nervous whisper in the dark.", to: "shrek" },
  'enter.2': { who: "shrek", text: "No.", mood: "whisper", power: 0.4, dir: "Curt.", to: "donkey" },
  'enter.3': { who: "donkey", text: "Good. Same. Because fear is perfectly healthy around a dragon that eats knights...", mood: "nervous", power: 0.6, dir: "Babbling faster and faster.", to: "shrek" },
  'enter.4': { who: "shrek", text: "Donkey. Two words. Hush. Up.", mood: "annoyed", power: 0.7, dir: "Clipped whisper.", to: "donkey", anim: "shush" },

  'helmet.1': { who: "shrek", text: "He won't be needing this.", mood: "smug", power: 0.5, dir: "Plucking a helmet off old armour." },

  'split.1': { who: "shrek", text: "You search for the stairs.", mood: "determined", power: 0.5, dir: "Handing out orders.", to: "donkey", anim: "point" },
  'split.2': { who: "donkey", text: "Stairs? I thought we wanted a princess.", mood: "confused", power: 0.6, dir: "Puzzled.", to: "shrek" },
  'split.3': { who: "shrek", text: "Topmost chamber. Highest tower. Up the stairs.", mood: "deadpan", power: 0.5, dir: "Spelling it out.", to: "donkey" },
  'split.4': { who: "donkey", text: "How do you know?", mood: "confused", power: 0.5, dir: "Sceptical squint.", to: "shrek" },
  'split.5': { who: "shrek", text: "Read it somewhere.", mood: "smug", power: 0.5, dir: "Offhand, walking away.", to: "donkey" },

  'stairs.1': { who: "donkey", text: "Fine. You take the dragon, I'll handle the stairs. Those steps are going down.", mood: "determined", power: 0.7, dir: "Psyching himself up alone in the dark." },
  'stairs.2': { who: "donkey", text: "I'm one step ahead of you, stairs.", mood: "nervous", power: 0.6, dir: "Punny bravado with a wobble." },
  'stairs.3': { who: "donkey", text: "That's a lot of empty armour.", mood: "afraid", power: 0.6, dir: "Gulping." },
  'stairs.4': { who: "donkey", text: "Hello? Any staircases in here?", mood: "hopeful", power: 0.5, dir: "Calling softly into the gloom." },

  'wake.1': { who: "shrek", text: "There's her window. Now where's the...", mood: "warm", power: 0.5, dir: "Spotting a lit tower, trailing off." },
  'wake.2': { who: "donkey", text: "Dragon!", mood: "panicked", power: 1, dir: "Full-throated scream.", fx: "echo" },

  'flee.1': { who: "shrek", text: "Donkey, duck!", mood: "shouting", power: 0.9, dir: "Urgent yell.", to: "donkey" },
  'flee.2': { who: "shrek", text: "Got you now!", mood: "determined", power: 0.8, dir: "Straining, clinging to a tail." },
  'flee.3': { who: "donkey", text: "Shrek! Where'd you go?!", mood: "panicked", power: 0.9, dir: "Watching his friend sail into the sky." },

  'cornered.1': { who: "donkey", text: "No, no, no...", mood: "afraid", power: 0.9, dir: "Backing onto a crumbling ledge.", to: "dragon" },
  'cornered.2': { who: "donkey", text: "My, what enormous teeth!", mood: "afraid", power: 0.7, dir: "Squeaky terror.", to: "dragon" },

  'charm.1': { who: "donkey", text: "Enormous, gleaming teeth! Dazzling! Do you gargle?", mood: "nervous", power: 0.7, dir: "Panicked flattery.", to: "dragon" },
  'charm.2': { who: "donkey", text: "I taste awful! Stringy! Mostly gristle!", mood: "afraid", power: 0.7, dir: "Desperate plea.", to: "dragon" },
  'charm.3': { who: "donkey", text: "Nice dragon. Sit? Stay? Roll over?", mood: "giddy", power: 0.7, dir: "Trying dog commands, voice cracking.", to: "dragon" },
  'charm.4': { who: "donkey", text: "Hold on. You're a lady dragon!", mood: "amazed", power: 0.7, dir: "Sudden realisation.", to: "dragon" },
  'charm.5': { who: "donkey", text: "And what a lady! You are smouldering. Literally!", mood: "sly", power: 0.7, dir: "Laying on greasy charm.", to: "dragon" },
  'charm.6': { who: "donkey", text: "Something in your eye? You keep blinking.", mood: "confused", power: 0.6, dir: "Missing the signal entirely.", to: "dragon" },
  'charm.7': { who: "donkey", text: "Oh. Ohhh no.", mood: "awkward", power: 0.7, dir: "The penny drops.", to: "dragon" },

  'taken.1': { who: "donkey", text: "I'd adore staying, but smoke is murder on my lungs.", mood: "nervous", power: 0.8, dir: "Wheezing excuse, coughing.", to: "dragon" },
  'taken.2': { who: "donkey", text: "Shrek! Shreeek!", mood: "panicked", power: 1, dir: "Wailing as he's carried off.", fx: "echo" },
};
