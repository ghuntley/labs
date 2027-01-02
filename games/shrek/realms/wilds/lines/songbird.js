// Breakfast in the Woods. Original dialogue.
export default {
  'dawn.1': { who: "fiona", text: "I was rather horrid to him yesterday.", mood: "guilty", power: 0.5, dir: "Soft murmur, watching him sleep; stress \"horrid\". Last night's overheard words still weigh on her.", stress: "horrid" },

  'wander.1': { who: "fiona", text: "Oh, good morning, little one!", mood: "joyful", power: 0.6, dir: "Quick, bright delight; stress \"little\". Slipping happily into storybook princess mode.", stress: "little", to: "bird" },

  'duel.1': { who: "fiona", text: "La la lee, la la loo.", mood: "singing", power: 0.5, dir: "Gentle, lilting five-note phrase; stress \"La\". A sweet invitation to the bird.", stress: "La", sung: true },
  'duel.2': { who: "fiona", text: "Lee la lo, lee la lay!", mood: "singing", power: 0.6, dir: "Same rhythm a third higher, with a playful edge; stress \"lay\". Raising the stakes.", stress: "lay", sung: true },
  'duel.3': { who: "fiona", text: "Loo lee la, loo lee leeee!", mood: "singing", power: 0.8, dir: "Climbing higher still and holding the top note; stress \"leeee\". Now openly competitive.", stress: "leeee", sung: true },
  'duel.4': { who: "fiona", text: "Laaaaa!", mood: "singing", power: 1, dir: "One soaring, glass-shattering high note held far too long; stress \"Laaaaa\". She refuses to lose.", stress: "Laaaaa", sung: true },

  'pop.1': { who: "fiona", text: "Oops.", mood: "embarrassed", power: 0.7, dir: "Tiny wince after a stunned pause; stress \"Oops\". She did not mean to win that decisively.", stress: "Oops" },
  'pop.2': { who: "fiona", text: "Well, it would be a shame to waste them.", mood: "sly", power: 0.5, dir: "Guilty glance around, then brisk practicality; stress \"waste\". Breakfast has presented itself.", stress: "waste" },

  'cook.1': { who: "fiona", text: "Nothing says sorry like eggs, sunny side up.", mood: "warm", power: 0.5, dir: "Light, lilting cheer as she cooks; stress \"sunny\". Pleased with her peace offering.", stress: "sunny" },

  'dream.1': { who: "donkey", text: "Mmm, that's it, darling. Pour on more syrup.", mood: "dreamy", power: 0.5, dir: "Mumbled, blissful sleep-talk; stress \"more\". Lost in a very indulgent waffle dream.", stress: "more" },
  'dream.2': { who: "shrek", text: "Donkey. Get up.", mood: "annoyed", power: 0.6, dir: "Gruff and uncomfortable, shaking him; stress \"Get\". He'd rather not hear the rest.", stress: "Get", to: "donkey" },
  'dream.3': { who: "donkey", text: "Huh? Wha?", mood: "surprised", power: 0.7, dir: "Groggy jolt awake; stress \"Wha\". No idea where he is.", stress: "Wha" },

  'breakfast.1': { who: "fiona", text: "Good morning! How would you like your eggs?", mood: "warm", power: 0.6, dir: "Brisk, sunny courtesy; stress \"eggs\". Trying a little hard to be pleasant.", stress: "eggs", to: "shrek" },
  'breakfast.2': { who: "donkey", text: "Well, good morning, Princess!", mood: "joyful", power: 0.7, dir: "Instantly wide awake and beaming; stress \"morning\". Food fixes everything.", stress: "morning", to: "fiona" },
  'breakfast.3': { who: "shrek", text: "What's this in aid of?", mood: "sly", power: 0.5, dir: "Wary and slow; stress \"this\". Kindness from her is unexpected.", stress: "this", to: "fiona" },
  'breakfast.4': { who: "fiona", text: "We started off on the wrong foot yesterday, and I hoped to mend things. You did save my life, after all.", mood: "guilty", power: 0.6, dir: "Hesitant, sincere apology; stress \"mend\". The courtly act is set aside.", stress: "mend", to: "shrek" },
  'breakfast.5': { who: "shrek", text: "Er... thanks.", mood: "awkward", power: 0.5, dir: "Halting and gruff, caught off guard; stress \"thanks\". Nobody has ever apologised to him.", stress: "thanks", to: "fiona" },
  'breakfast.6': { who: "fiona", text: "Now tuck in. We've a long day before us.", mood: "warm", power: 0.6, dir: "Brisk brightness returning as she walks off; stress \"long\". Relieved it's done.", stress: "long", to: "shrek" },

  'burp.1': { who: "donkey", text: "Shrek!", mood: "disgusted", power: 0.7, dir: "Scandalised squawk right after the belch; stress \"Shrek\". Self-appointed etiquette expert.", stress: "Shrek", to: "shrek" },
  'burp.2': { who: "shrek", text: "What? It's a tribute to the cook. Better out than in, that's my motto.", mood: "warm", power: 0.6, dir: "Easy laugh and a shrug; stress \"out\". Utterly unrepentant.", stress: "out", to: "donkey", anim: "laugh" },
  'burp.3': { who: "donkey", text: "That's no way to carry on around a princess.", mood: "annoyed", power: 0.6, dir: "Clipped, prim lecturing; stress \"princess\". Enjoying the moral high ground.", stress: "princess", to: "shrek" },
  'burp.4': { who: "fiona", text: "Thank you.", mood: "smug", power: 0.5, dir: "Demure and sweet, straight after an even bigger belch; stress \"Thank\". Perfect comic innocence.", stress: "Thank", to: "donkey" },
  'burp.5': { who: "donkey", text: "She's just as disgusting as you!", mood: "disgusted", power: 0.7, dir: "Quick, appalled aside; stress \"disgusting\". His illusions about royalty shattered.", stress: "disgusting", to: "shrek" },
  'burp.6': { who: "shrek", text: "You know, you're nothing like I imagined.", mood: "playful", power: 0.6, dir: "Relaxed chuckle with genuine admiration; stress \"nothing\". Seeing her differently.", stress: "nothing", to: "fiona" },
  'burp.7': { who: "fiona", text: "Then perhaps you shouldn't make up your mind about someone before you know them.", mood: "cheeky", power: 0.6, dir: "Unhurried and knowing; stress \"know\". Gently handing his own words back to him.", stress: "know", to: "shrek" },
};
