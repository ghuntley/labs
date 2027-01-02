// Over the Lava. Original dialogue.
export default {
  'fumes.1': { who: "donkey", text: "Shrek! Was that you? You've got to give a fellow some warning. I had my mouth open!", mood: "disgusted", power: 0.8, dir: "Gagging, rapid complaint; stress \"you\". Personally betrayed by the smell.", stress: "you", to: "shrek" },
  'fumes.2': { who: "shrek", text: "Trust me, Donkey. If that had been me, you'd be dead.", mood: "smug", power: 0.5, dir: "Unhurried and proud; stress \"dead\". A boast about his own potency.", stress: "dead", to: "donkey" },
  'fumes.3': { who: "shrek", text: "That's brimstone. We must be close.", mood: "determined", power: 0.5, dir: "After a sniff, brisk and businesslike; stress \"close\". Back to the mission.", stress: "close", to: "donkey", anim: "sniff" },
  'fumes.4': { who: "donkey", text: "Oh, sure, brimstone. I know that smell, and no stone ever made it.", mood: "sarcastic", power: 0.6, dir: "Muttering scepticism as he trails behind; stress \"brimstone\". Refusing to be fooled.", stress: "brimstone", to: "shrek" },

  'climb.1': { who: "donkey", text: "Should the ground feel this hot?", mood: "nervous", power: 0.6, dir: "Uneasy, picking his way uphill; stress \"hot\". Hoping for reassurance he won't get.", stress: "hot", to: "shrek" },

  'reveal.1': { who: "shrek", text: "Plenty of room, I suppose. Pity about the view.", mood: "cheeky", power: 0.6, dir: "Dry estate-agent appraisal ending in a chuckle; stress \"view\". His second joke to fall flat.", stress: "view", to: "donkey" },

  'fear.1': { who: "donkey", text: "Shrek? You remember saying ogres come in layers? Well, I've got a confession. Donkeys don't. We carry our fear right out in the open.", mood: "nervous", power: 0.7, dir: "Halting and sheepish at the edge; stress \"don't\". Working up to an admission.", stress: "don't", to: "shrek" },
  'fear.2': { who: "shrek", text: "Don't tell me you're frightened of heights.", mood: "surprised", power: 0.5, dir: "Slow double take, incredulous and amused; stress \"heights\". This is news to him.", stress: "heights", to: "donkey" },
  'fear.3': { who: "donkey", text: "No! I'm just slightly uneasy about a wobbly bridge over a bubbling lake of lava!", mood: "panicked", power: 0.8, dir: "Measured sarcastic understatement shooting up into a shriek; stress \"lava\". Denial crumbling in real time.", stress: "lava", to: "shrek" },
  'fear.4': { who: "shrek", text: "Come on. I'll stay right beside you for moral support. We'll cross it together, one tiny step at a time.", mood: "warm", power: 0.5, dir: "Surprisingly gentle and coaxing; stress \"time\". Patience with an ulterior motive.", stress: "time", to: "donkey", anim: "hands_out" },
  'fear.5': { who: "donkey", text: "Honestly?", mood: "hopeful", power: 0.5, dir: "Small and wavering; stress \"Honestly\". Echoing their first conversation.", stress: "Honestly", to: "shrek" },
  'fear.6': { who: "shrek", text: "Honestly, honestly.", mood: "warm", power: 0.5, dir: "Unhurried and reassuring; stress \"honestly\". Handing Donkey's own words back to him.", stress: "honestly", to: "donkey" },
  'fear.7': { who: "donkey", text: "Okay. That helps a lot.", mood: "warm", power: 0.5, dir: "Shaky exhale; stress \"lot\". Choosing to trust him.", stress: "lot", to: "shrek" },

  'cross.1': { who: "shrek", text: "Keep walking. And whatever happens, don't look down.", mood: "warm", power: 0.5, dir: "Calm, steady coaching; stress \"down\". Planting exactly the wrong idea.", stress: "down", to: "donkey" },
  'cross.2': { who: "donkey", text: "Right. Don't look down. Keep walking. Don't look down...", mood: "nervous", power: 0.7, dir: "Tight, rhythmic chant under his breath; stress \"down\". Hypnotising himself forward.", stress: "down", to: "shrek" },

  'plank.1': { who: "donkey", text: "Shrek! I'm looking down! I can't do this. Let me off, please!", mood: "panicked", power: 1, dir: "Full-throated shriek tumbling into begging; stress \"down\". Frozen over the drop.", stress: "down", to: "shrek" },
  'plank.2': { who: "shrek", text: "You're halfway across already!", mood: "annoyed", power: 0.6, dir: "Exasperated and quick; stress \"halfway\". Appealing to reason.", stress: "halfway", to: "donkey" },
  'plank.3': { who: "donkey", text: "Yes, but that half I trust!", mood: "panicked", power: 0.8, dir: "Hysterical logic at top speed; stress \"trust\". Backing away.", stress: "trust", to: "shrek" },

  'bounce.1': { who: "shrek", text: "Fine. I've no time for this. Off you go back.", mood: "weary", power: 0.6, dir: "Clipped surrender; stress \"back\". The gentleness has run out.", stress: "back", to: "donkey" },
  'bounce.2': { who: "shrek", text: "How about a little dance, then?", mood: "cheeky", power: 0.7, dir: "Mischievous lilt as he starts rocking the bridge; stress \"dance\". Enjoying himself enormously.", stress: "dance", to: "donkey" },
  'bounce.3': { who: "donkey", text: "Quit that!", mood: "panicked", power: 0.9, dir: "Instant yelp; stress \"Quit\". Legs scrambling for purchase.", stress: "Quit", to: "shrek" },
  'bounce.4': { who: "shrek", text: "Oh, pardon me. Quit what? This?", mood: "playful", power: 0.7, dir: "Mock innocence, then another bounce; stress \"what\". Pure playground teasing.", stress: "what", to: "donkey" },
  'bounce.5': { who: "donkey", text: "Yes, that!", mood: "shouting", power: 0.9, dir: "Screamed without thinking; stress \"Yes\". Walking into the trap.", stress: "Yes", to: "shrek" },
  'bounce.6': { who: "shrek", text: "Yes? You want me to do it? Right you are!", mood: "cheeky", power: 0.7, dir: "Gleefully mishearing; stress \"do\". Bouncing harder with every word.", stress: "do", to: "donkey" },
  'bounce.7': { who: "donkey", text: "This is it! I'm a goner! Shrek, I'm a goner! ...Oh.", mood: "panicked", power: 1, dir: "Wailing crescendo that stops dead on solid ground; stress \"goner\". Sheepish surprise.", stress: "goner", to: "shrek" },

  'gate.1': { who: "donkey", text: "Nice. So where's this fire-breathing nuisance, anyhow?", mood: "smug", power: 0.6, dir: "Instant swagger; stress \"nuisance\". Pretending the last minute never happened.", stress: "nuisance", to: "shrek" },
  'gate.2': { who: "shrek", text: "In there, waiting for us to save her.", mood: "cheeky", power: 0.6, dir: "Relaxed, dry delivery with a chuckle; stress \"save\". Finally landing a joke.", stress: "save", to: "donkey" },
  'gate.3': { who: "donkey", text: "I was asking about the dragon, Shrek.", mood: "deadpan", power: 0.6, dir: "Flat and unamused; stress \"dragon\". For once he's the straight man.", stress: "dragon", to: "shrek" },
};
