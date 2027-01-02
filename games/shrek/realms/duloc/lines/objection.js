// I Object. Original dialogue.
export default {
  'fly.1': { who: "donkey", text: "Whoo-hoo! Now this is how you travel!", mood: "giddy", power: 0.9, dir: "Whooping over the wind at full speed; stress \"this\". Having the ride of his life.", stress: "this" },
  'fly.2': { who: "shrek", text: "Faster, girl! The sun's getting low!", mood: "determined", power: 0.8, dir: "Urgent shout into the rushing air; stress \"low\". Racing the sunset.", stress: "low", to: "dragon" },

  'altar.1': { who: "bishop", text: "Citizens of DuLoc, we assemble here to witness the marriage of our new king...", mood: "pompous", power: 0.4, dir: "Ponderous, droning ceremony; stress \"king\". A man with forty more minutes of this prepared.", stress: "king", fx: "echo" },
  'altar.2': { who: "fiona", text: "Pardon me. Might we jump straight to the vows?", mood: "nervous", power: 0.7, dir: "Quick, strained politeness, glancing at the window; stress \"vows\". The sunset is closing in.", stress: "vows", to: "bishop" },
  'altar.3': { who: "farquaad", text: "Carry on.", mood: "smug", power: 0.5, dir: "An indulgent chuckle and a lazy wave; stress \"on\". Flattered by her impatience.", stress: "on", to: "bishop", anim: "dismiss" },

  'land.1': { who: "donkey", text: "Go and enjoy yourself. I'll whistle if we need you.", mood: "warm", power: 0.6, dir: "Fond and breezy, like letting a puppy off the lead; stress \"whistle\". She's off to chase guards.", stress: "whistle", to: "dragon" },

  'wait.1': { who: "donkey", text: "Shrek, hold up! You want to pull this off properly, don't you?", mood: "determined", power: 0.8, dir: "Hurrying after him, calling fast; stress \"properly\". Self-appointed wedding expert.", stress: "properly", to: "shrek" },
  'wait.2': { who: "donkey", text: "Wait for your cue! The priest asks if anybody objects, and you burst in shouting \"I object!\"", mood: "showman", power: 0.7, dir: "Building like a film director, landing the cue with a flourish; stress \"object\". He's seen this in his head a hundred times.", stress: "object", to: "shrek" },
  'wait.3': { who: "shrek", text: "I've no time for this!", mood: "annoyed", power: 0.8, dir: "Gruff and impatient, turning back to the door; stress \"time\". Done listening.", stress: "time", to: "donkey" },

  'pep.1': { who: "donkey", text: "Listen to me! You love this woman, right?", mood: "determined", power: 0.7, dir: "Urgent and direct, blocking his path; stress \"love\". Starting a coach's pep talk.", stress: "love", to: "shrek" },
  'pep.2': { who: "shrek", text: "Aye.", mood: "determined", power: 0.7, dir: "Grudging but immediate; stress \"Aye\". No point denying it now.", stress: "Aye", to: "donkey" },
  'pep.3': { who: "donkey", text: "You want to hold her close?", mood: "excited", power: 0.8, dir: "Quicker and louder; stress \"close\". Winding him up like a revival preacher.", stress: "close", to: "shrek" },
  'pep.4': { who: "shrek", text: "Aye!", mood: "shouting", power: 0.9, dir: "Full-throated and swept along; stress \"Aye\". Caught up in the rhythm.", stress: "Aye", to: "donkey" },
  'pep.5': { who: "donkey", text: "Then give her a little sugar, give her a little soul, oh yeah!", mood: "singing", power: 0.9, dir: "Overblown soul crooning with a wailing finish; stress \"sugar\". Throwing his whole body into it.", stress: "sugar", to: "shrek", sung: true },
  'pep.6': { who: "donkey", text: "Ladies go wild for that romantic mush.", mood: "sly", power: 0.7, dir: "Dropping straight out of the song into a brisk aside; stress \"wild\". Worldly advice from a donkey.", stress: "wild", to: "shrek" },
  'pep.7': { who: "shrek", text: "All right, pack it in! When does the fellow say it?", mood: "annoyed", power: 0.7, dir: "Exasperated surrender; stress \"say\". Conceding just to stop the singing.", stress: "say", to: "donkey" },

  'toss.1': { who: "bishop", text: "And therefore, by the authority granted to me...", mood: "pompous", power: 0.5, dir: "Solemn and stately inside the cathedral; stress \"me\". The ceremony is nearly over.", stress: "me", fx: "echo" },
  'toss.2': { who: "shrek", text: "What can you see?", mood: "nervous", power: 0.6, dir: "Urgent hiss upward while heaving Donkey skyward; stress \"see\". Anxious for news.", stress: "see", to: "donkey" },
  'toss.3': { who: "donkey", text: "The whole town's packed in!", mood: "surprised", power: 0.7, dir: "Called out at the top of the toss; stress \"packed\". Reporting the least useful detail.", stress: "packed", to: "shrek" },
  'toss.4': { who: "donkey", text: "They're standing at the altar!", mood: "determined", power: 0.8, dir: "Another breathless report in mid-air; stress \"altar\". Still missing the point.", stress: "altar", to: "shrek" },
  'toss.5': { who: "bishop", text: "I hereby declare you man and wife, king and queen.", mood: "pompous", power: 0.6, dir: "Grand and final; stress \"queen\". The very words they came to prevent.", stress: "queen", fx: "echo" },
  'toss.6': { who: "donkey", text: "Holy haystacks! He's said it already!", mood: "panicked", power: 0.9, dir: "Shrieked at top speed from mid-air; stress \"said\". The master plan has collapsed.", stress: "said", to: "shrek" },
  'toss.7': { who: "shrek", text: "Oh, for crying out loud!", mood: "furious", power: 0.8, dir: "Explosive groan as he charges off; stress \"crying\". Forgetting to catch Donkey.", stress: "crying" },

  'object.1': { who: "shrek", text: "I object!", mood: "shouting", power: 1, dir: "Bellowed down the length of the nave; stress \"object\". All his courage in two words.", stress: "object", fx: "echo", shot: "wide", key: true },
  'object.2': { who: "fiona", text: "Shrek?", mood: "surprised", power: 0.8, dir: "A soft, astonished breath; stress \"Shrek\". Hope flickering before she can stop it.", stress: "Shrek", to: "shrek" },
  'object.3': { who: "farquaad", text: "Oh, what does he want now?", mood: "annoyed", power: 0.7, dir: "Petulant groan; stress \"now\". His perfect day has a smudge on it.", stress: "now" },

  'aisle.1': { who: "shrek", text: "Evening, all. Enjoying yourselves? Lovely town. So spotless.", mood: "awkward", power: 0.7, dir: "Halting small talk with a nervous chuckle; stress \"spotless\". An ogre suddenly aware of a thousand staring eyes.", stress: "spotless", anim: "wave" },
  'aisle.2': { who: "fiona", text: "Why are you here?", mood: "annoyed", power: 0.7, dir: "Cool and guarded; stress \"here\". Hurt armouring her against hope.", stress: "here", to: "shrek" },
  'aisle.3': { who: "farquaad", text: "Really. Being unwanted is rude enough, but gatecrashing a wedding?", mood: "sarcastic", power: 0.7, dir: "Silky, unhurried contempt performed for the crowd; stress \"wedding\". Savouring his own wit.", stress: "wedding", to: "shrek" },

  'talk.1': { who: "shrek", text: "Fiona! I have to speak with you.", mood: "pleading", power: 0.7, dir: "Cutting across Farquaad, urgent and earnest; stress \"speak\". Only she matters now.", stress: "speak", to: "fiona" },
  'talk.2': { who: "fiona", text: "Oh, now you feel like talking?", mood: "angry", power: 0.7, dir: "Sharp and wounded; stress \"now\". This morning's rejection is still raw.", stress: "now", to: "shrek" },
  'talk.3': { who: "fiona", text: "I'm afraid you've left it rather late. So if you'll pardon me...", mood: "deadpan", power: 0.6, dir: "Stiff, clipped courtesy as she turns away; stress \"pardon\". Protecting herself.", stress: "pardon", to: "shrek" },
};
