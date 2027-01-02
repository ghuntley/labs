// Half a Swamp. Original dialogue.
export default {
  'wall.1': { who: "shrek", text: "Donkey? What on earth are you doing?", mood: "surprised", power: 0.6, dir: "Slow, disbelieving question from the doorway; stress \"doing\". Secretly glad to see him and hiding it.", stress: "doing", to: "donkey" },
  'wall.2': { who: "donkey", text: "I'd expect you, of all creatures, to recognise a wall.", mood: "sarcastic", power: 0.7, dir: "Clipped and pointed without looking up; stress \"you\". Throwing his own words back at him.", stress: "you", to: "shrek" },
  'wall.3': { who: "shrek", text: "Aye, but walls go round my swamp, not down the middle.", mood: "annoyed", power: 0.6, dir: "Measured irritation, gesturing along the boundary; stress \"round\". Explaining the obvious.", stress: "round", to: "donkey", anim: "point" },
  'wall.4': { who: "donkey", text: "It does go round your half. That side's yours, and this side's mine.", mood: "smug", power: 0.7, dir: "Brisk, businesslike surveyor's tone; stress \"mine\". Enjoying every second of this.", stress: "mine", to: "shrek" },
  'wall.5': { who: "donkey", text: "I helped save that princess. Half the labour earns half the loot.", mood: "proud", power: 0.7, dir: "Firm and rhythmic, like reciting a contract; stress \"loot\". He has rehearsed this.", stress: "loot", to: "shrek" },
  'wall.6': { who: "donkey", text: "Now pass me that rock. The one that takes after your face.", mood: "cheeky", power: 0.6, dir: "Offhand request with a quick jab at the end; stress \"face\". Daring him to react.", stress: "face", to: "shrek" },

  'tug.1': { who: "shrek", text: "Let go! This swamp is mine!", mood: "furious", power: 0.8, dir: "Loud and strained between heaves on the branch; stress \"mine\". Loud, stubborn and childish.", stress: "mine", to: "donkey" },
  'tug.2': { who: "donkey", text: "It's ours!", mood: "furious", power: 0.8, dir: "Shouted back instantly; stress \"ours\". The word Shrek banned under the stars.", stress: "ours", to: "shrek" },
  'tug.3': { who: "shrek", text: "Pig-headed mule!", mood: "furious", power: 0.8, dir: "Spat out fast; stress \"mule\". Reaching for the worst insult he has.", stress: "mule", to: "donkey" },
  'tug.4': { who: "donkey", text: "Stinking ogre!", mood: "furious", power: 0.8, dir: "Fired right back at full volume; stress \"ogre\". Matching him blow for blow.", stress: "ogre", to: "shrek" },
  'tug.5': { who: "shrek", text: "Have it your way, then!", mood: "grumpy", power: 0.7, dir: "Abrupt release, dropping the branch; stress \"way\". Storming off rather than lose.", stress: "way", to: "donkey" },

  'listen.1': { who: "donkey", text: "Get back here! I haven't finished with you!", mood: "angry", power: 0.8, dir: "Calling after him, quick and indignant; stress \"finished\". Refusing to be dismissed again.", stress: "finished", to: "shrek" },
  'listen.2': { who: "shrek", text: "Well, I've finished with you.", mood: "grumpy", power: 0.7, dir: "Tossed over his shoulder without slowing; stress \"you\". A door closing.", stress: "you", to: "donkey" },
  'listen.3': { who: "donkey", text: "It's always about what you want! Well, now it's my turn, so pipe down and listen!", mood: "angry", power: 0.9, dir: "Racing to cut him off, building in volume; stress \"my\". Days of grievance finally boiling over.", stress: "my", to: "shrek" },
  'listen.4': { who: "donkey", text: "You call me names and never thank me for a thing. You're always bossing me about or shoving me away.", mood: "sad", power: 0.8, dir: "Fast and wounded, voice catching near the end; stress \"away\". Hurt breaking through the anger.", stress: "away", to: "shrek" },
  'listen.5': { who: "shrek", text: "If I'm such dreadful company, what brought you back?", mood: "angry", power: 0.7, dir: "Quick defensive sneer; stress \"back\". He asks it like a winning move and dreads the answer.", stress: "back", to: "donkey" },
  'listen.6': { who: "donkey", text: "Because friends do that! They forgive one another!", mood: "shouting", power: 0.9, dir: "Bursting out with total conviction; stress \"forgive\". The simplest truth he knows.", stress: "forgive", to: "shrek" },
  'listen.7': { who: "shrek", text: "Aye, fair point, Donkey. I forgive you for going behind my back!", mood: "sarcastic", power: 0.8, dir: "Mock-sweet agreement, a beat, then a venomous turn; stress \"behind\". He slams the outhouse door on it.", stress: "behind", to: "donkey" },

  'door.1': { who: "donkey", text: "You're buried under so many layers, Sir Onion, that your own feelings terrify you!", mood: "furious", power: 0.9, dir: "Yelling at the closed door at full tilt; stress \"terrify\". Exasperated beyond measure.", stress: "terrify", to: "shrek" },
  'door.2': { who: "shrek", text: "Clear off!", mood: "shouting", power: 0.8, dir: "One blunt bellow through the planks; stress \"off\". Hiding, and they both know it.", stress: "off", to: "donkey", fx: "muffled", vo: true },
  'door.3': { who: "donkey", text: "There you go again, same as with Fiona! She only ever cared for you. She might even love you.", mood: "pleading", power: 0.7, dir: "Exasperation easing into an earnest plea; stress \"love\". Slowing down for the word that matters.", stress: "love", to: "shrek" },
  'door.4': { who: "shrek", text: "Love me? She called me a hideous, ugly creature. I heard you both!", mood: "heartbroken", power: 0.7, dir: "Bitter and raw from behind the door; stress \"creature\". The wound is still fresh.", stress: "creature", to: "donkey", fx: "muffled", vo: true },
  'door.5': { who: "donkey", text: "That wasn't about you! She meant... um, somebody else.", mood: "annoyed", power: 0.7, dir: "Impatient rush that brakes hard; stress \"else\". Swerving just before he breaks his promise.", stress: "else", to: "shrek" },

  'out.1': { who: "shrek", text: "It wasn't about me? Then who was it about?", mood: "surprised", power: 0.7, dir: "Slow and stunned as the door creaks open, then quicker; stress \"who\". Hope creeping in.", stress: "who", to: "donkey", shot: "close" },
  'out.2': { who: "donkey", text: "Not a chance. My lips are sealed. You never wanted to listen, remember?", mood: "smug", power: 0.7, dir: "Prim and brisk, nose in the air; stress \"listen\". Turning the tables with relish.", stress: "listen", to: "shrek" },
  'out.3': { who: "shrek", text: "Donkey!", mood: "pleading", power: 0.7, dir: "A strained, urgent appeal; stress \"Donkey\". His pride is running out of road.", stress: "Donkey", to: "donkey" },

  'sorry.1': { who: "shrek", text: "All right, look. I'm sorry. Happy now?", mood: "awkward", power: 0.6, dir: "Hurried and grudging; stress \"Happy\". An apology offered as payment for information.", stress: "Happy", to: "donkey" },
  'sorry.2': { who: "shrek", text: "I am sorry. Suppose I really am nothing but a great, thick, hideous ogre.", mood: "guilty", power: 0.7, dir: "After a long breath, slow and quiet; stress \"am\". Dropping every defence.", stress: "am", to: "donkey", shot: "close" },
  'sorry.3': { who: "shrek", text: "Will you forgive me?", mood: "hopeful", power: 0.6, dir: "Soft and hesitant; stress \"forgive\". He has never asked anyone this before.", stress: "forgive", to: "donkey" },
  'sorry.4': { who: "donkey", text: "Hey. Isn't that what friends are for?", mood: "warm", power: 0.6, dir: "Easy and gentle after a moment; stress \"for\". All the sulking melts away.", stress: "for", to: "shrek" },
  'sorry.5': { who: "shrek", text: "Aye. So... friends?", mood: "hopeful", power: 0.5, dir: "Slow, with a small unsure smile in his voice; stress \"friends\". Testing the word out loud.", stress: "friends", to: "donkey" },
  'sorry.6': { who: "donkey", text: "Friends.", mood: "joyful", power: 0.6, dir: "Prompt, warm and certain; stress \"Friends\". The answer he has waited the whole journey to give.", stress: "Friends", to: "shrek" },

  'late.1': { who: "shrek", text: "So, er... what was Fiona saying about me?", mood: "awkward", power: 0.6, dir: "Fidgeting through a casual tone; stress \"saying\". Desperate to know and trying not to show it.", stress: "saying", to: "donkey" },
  'late.2': { who: "donkey", text: "Why put that to me? Go and ask the lady herself!", mood: "playful", power: 0.6, dir: "Breezy and encouraging; stress \"herself\". Giving him the push he needs.", stress: "herself", to: "shrek" },
  'late.3': { who: "shrek", text: "The wedding! We'll never reach it in time!", mood: "panicked", power: 0.8, dir: "Sudden alarm, words tumbling; stress \"never\". The clock has caught up with him.", stress: "never", to: "donkey" },
  'late.4': { who: "donkey", text: "Have no fear! Every problem has a solution, and I've got a whopper.", mood: "showman", power: 0.8, dir: "Grand, swaggering delivery with a laugh in it; stress \"whopper\". Savouring his big reveal.", stress: "whopper", to: "shrek" },

  'ride.1': { who: "shrek", text: "Donkey?", mood: "amazed", power: 0.8, dir: "Slow, rising disbelief as he stares up at the dragon; stress \"Donkey\". How on earth did he manage this?", stress: "Donkey", to: "donkey" },
  'ride.2': { who: "donkey", text: "What can I say? I'm irresistible.", mood: "smug", power: 0.7, dir: "Relaxed, preening drawl; stress \"irresistible\". Taking full credit for his charm.", stress: "irresistible", to: "shrek" },
  'ride.3': { who: "shrek", text: "Aw, get over here, you!", mood: "joyful", power: 0.8, dir: "Bursting into laughter as he pulls him in for a noogie; stress \"here\". Pure affection at last.", stress: "here", to: "donkey", anim: "noogie" },
  'ride.4': { who: "donkey", text: "Okay, ease up! Nobody likes a soppy ogre.", mood: "playful", power: 0.7, dir: "Quick and squirming through laughter; stress \"soppy\". Pretending to mind and loving it.", stress: "soppy", to: "shrek" },
  'ride.5': { who: "donkey", text: "Climb aboard and hang on tight. I never got round to fitting the safety belts.", mood: "excited", power: 0.8, dir: "Brisk pilot's patter with an offhand warning; stress \"safety\". Thrilled to be in charge for once.", stress: "safety", to: "shrek" },
};
