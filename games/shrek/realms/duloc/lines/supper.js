// Supper at the Windmill. Original dialogue.
export default {
  'view.1': { who: "shrek", text: "There she is, Princess. Your tomorrow.", mood: "weary", power: 0.5, dir: "Subdued, gesturing at distant DuLoc.", to: "fiona", anim: "present" },
  'view.2': { who: "fiona", text: "That's DuLoc?", mood: "confused", power: 0.5, dir: "Underwhelmed.", to: "shrek" },
  'view.3': { who: "donkey", text: "Yep. Shrek reckons Farquaad's making up for... ow!", mood: "warm", power: 0.6, dir: "Chatty, cut off by a stamped hoof.", to: "fiona" },

  'stall.1': { who: "shrek", text: "Suppose we'd best get on.", mood: "awkward", power: 0.5, dir: "Reluctant, not moving.", to: "fiona" },
  'stall.2': { who: "fiona", text: "Of course. Only... Donkey worries me.", mood: "awkward", power: 0.6, dir: "Seizing an excuse.", to: "shrek" },
  'stall.3': { who: "fiona", text: "Look at the poor thing. He's peaked.", mood: "nervous", power: 0.6, dir: "Overacted concern.", to: "donkey" },
  'stall.4': { who: "donkey", text: "Me? I feel terrific!", mood: "confused", power: 0.6, dir: "Perky.", to: "fiona" },
  'stall.5': { who: "fiona", text: "That's how it starts. Then suddenly... gone.", mood: "sinister", power: 0.6, dir: "Ominous bedside manner.", to: "donkey" },
  'stall.6': { who: "shrek", text: "She's right. You look dreadful. Sit.", mood: "warm", power: 0.6, dir: "Catching on eagerly.", to: "donkey" },

  'sick.1': { who: "donkey", text: "Now you mention it, my neck does twinge. Watch. Ow!", mood: "nervous", power: 0.7, dir: "Instant hypochondriac, twisting his neck.", to: "shrek" },
  'sick.2': { who: "shrek", text: "I'll fetch supper!", mood: "determined", power: 0.6, dir: "Seizing the chance." },
  'sick.3': { who: "fiona", text: "I'll gather firewood!", mood: "determined", power: 0.6, dir: "Equally quick." },
  'sick.4': { who: "donkey", text: "My toes are numb! I have no toes! Somebody hold me!", mood: "panicked", power: 0.8, dir: "Abandoned and spiralling." },

  'gather.1': { who: "shrek", text: "A fine plump one. She'll like that.", mood: "warm", power: 0.5, dir: "Pleased with his catch." },
  'gather.2': { who: "donkey", text: "Is anybody monitoring my condition?", mood: "pleading", power: 0.6, dir: "Feeble call from afar.", vo: true },

  'meal.1': { who: "fiona", text: "This is wonderful! What am I eating?", mood: "joyful", power: 0.7, dir: "Mouth full, delighted.", to: "shrek" },
  'meal.2': { who: "shrek", text: "Ditch rat. Flame roasted.", mood: "awkward", power: 0.5, dir: "Bracing for disgust.", to: "fiona" },
  'meal.3': { who: "fiona", text: "Ditch rat! Remarkable.", mood: "warm", power: 0.6, dir: "Not remotely disgusted.", to: "shrek" },
  'meal.4': { who: "shrek", text: "You should try my rat and nettle pie.", mood: "proud", power: 0.6, dir: "Bashful boast.", to: "fiona" },

  'invite.1': { who: "fiona", text: "I expect dinner will be rather different tomorrow.", mood: "sad", power: 0.5, dir: "Sighing toward the castle.", to: "shrek" },
  'invite.2': { who: "shrek", text: "You could drop by the swamp sometime. Slug soup, newt crumble, whatever you fancy.", mood: "hopeful", power: 0.6, dir: "Shy, hopeful offer.", to: "fiona", anim: "shrug" },
  'invite.3': { who: "fiona", text: "I would love that.", mood: "tender", power: 0.6, dir: "Soft and sincere.", to: "shrek" },

  'almost.1': { who: "shrek", text: "Princess? I've been meaning to ask...", mood: "nervous", power: 0.6, dir: "Gathering every scrap of courage.", to: "fiona" },
  'almost.2': { who: "fiona", text: "Yes, Shrek?", mood: "tender", power: 0.5, dir: "Leaning in, hopeful.", to: "shrek" },
  'almost.3': { who: "shrek", text: "...are you finishing that?", mood: "embarrassed", power: 0.6, dir: "Courage fails; he points at her skewer.", to: "fiona", anim: "point" },

  'sunset.1': { who: "donkey", text: "Ain't this romantic? Look at that sunset.", mood: "dreamy", power: 0.6, dir: "Sighing happily." },
  'sunset.2': { who: "fiona", text: "Sunset?! I mean... how late it's grown!", mood: "panicked", power: 0.9, dir: "Leaping up in alarm." },
  'sunset.3': { who: "donkey", text: "I get it. You're scared of the dark!", mood: "sly", power: 0.6, dir: "Amateur detective.", to: "fiona" },
  'sunset.4': { who: "fiona", text: "Yes! Terrified. Petrified. Good night!", mood: "nervous", power: 0.7, dir: "Grabbing the excuse and fleeing.", to: "donkey" },
  'sunset.5': { who: "shrek", text: "Night.", mood: "sad", power: 0.4, dir: "Let down.", to: "fiona" },

  'nudge.1': { who: "donkey", text: "Ohhh. Now I see everything.", mood: "sly", power: 0.7, dir: "Gleeful realisation.", to: "shrek" },
  'nudge.2': { who: "shrek", text: "See what?", mood: "grumpy", power: 0.5, dir: "Defensive.", to: "donkey" },
  'nudge.3': { who: "donkey", text: "You're sweet on her! Go knock and tell her!", mood: "excited", power: 0.7, dir: "Encouraging shove with words.", to: "shrek" },
  'nudge.4': { who: "shrek", text: "Even if I were, and I'm not... she's royalty. And I'm...", mood: "sad", power: 0.6, dir: "Trailing into old hurt.", to: "donkey" },
  'nudge.5': { who: "donkey", text: "An ogre.", mood: "tender", power: 0.4, dir: "Gently finishing it.", to: "shrek" },
  'nudge.6': { who: "shrek", text: "Aye. An ogre.", mood: "sad", power: 0.5, dir: "Heavy.", to: "donkey" },
  'nudge.7': { who: "shrek", text: "Need more firewood.", mood: "grumpy", power: 0.5, dir: "Gruff exit line, walking away.", to: "donkey" },
};
