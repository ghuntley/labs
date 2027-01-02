// Breakfast in the Woods. Original dialogue.
export default {
  'dawn.1': { who: "fiona", text: "I was dreadful to him yesterday.", mood: "guilty", power: 0.5, dir: "Quiet self-reproach, watching Shrek sleep." },
  'dawn.2': { who: "fiona", text: "What a glorious morning.", mood: "warm", power: 0.5, dir: "Breathing in the fresh air, stretching." },

  'wander.1': { who: "fiona", text: "Years since I've felt grass under my feet.", mood: "tender", power: 0.5, dir: "Wistful wonder." },
  'wander.2': { who: "fiona", text: "Oh! Hello, little one.", mood: "joyful", power: 0.6, dir: "Delighted to spot a bluebird.", to: "bird" },

  'duel.1': { who: "fiona", text: "La la lee, la la loo.", mood: "singing", power: 0.5, dir: "Light, sweet morning phrase.", sung: true },
  'duel.2': { who: "fiona", text: "Lee la lo, lee la lay!", mood: "singing", power: 0.6, dir: "Higher, playful challenge.", sung: true },
  'duel.3': { who: "fiona", text: "Loo lee la, loo lee leeee!", mood: "singing", power: 0.8, dir: "Climbing, showing off now.", sung: true },
  'duel.4': { who: "fiona", text: "Laaaaaaaa!", mood: "singing", power: 1, dir: "Soaring operatic top note held far too long.", sung: true },

  'pop.1': { who: "fiona", text: "Oops.", mood: "embarrassed", power: 0.7, dir: "Tiny, guilty, amid drifting feathers." },
  'pop.2': { who: "fiona", text: "Well. Waste not.", mood: "sly", power: 0.5, dir: "Eyeing the abandoned eggs, practical." },

  'cook.1': { who: "fiona", text: "A peace offering, sunny side up.", mood: "warm", power: 0.5, dir: "Humming contentment while cooking." },
  'cook.2': { who: "fiona", text: "Gently does it.", mood: "determined", power: 0.5, dir: "Concentrating on the pan." },

  'dream.1': { who: "donkey", text: "Mmm... extra syrup, darling... don't stop flipping...", mood: "dreamy", power: 0.5, dir: "Mumbling blissfully in his sleep about pancakes." },
  'dream.2': { who: "shrek", text: "Donkey. Wake up.", mood: "annoyed", power: 0.6, dir: "Shoving him.", to: "donkey" },
  'dream.3': { who: "donkey", text: "Huh? I wasn't eating anything!", mood: "surprised", power: 0.7, dir: "Startled awake." },

  'breakfast.1': { who: "fiona", text: "Good morning! How do you take your eggs?", mood: "warm", power: 0.6, dir: "Bright and gracious.", to: "shrek" },
  'breakfast.2': { who: "donkey", text: "Morning, Princess!", mood: "joyful", power: 0.7, dir: "Instantly sunny.", to: "fiona" },
  'breakfast.3': { who: "shrek", text: "What's this for?", mood: "sly", power: 0.5, dir: "Wary of kindness.", to: "fiona" },
  'breakfast.4': { who: "fiona", text: "We began badly yesterday. This is my apology. You did save me, after all.", mood: "guilty", power: 0.6, dir: "Sincere, a little shy.", to: "shrek" },
  'breakfast.5': { who: "shrek", text: "...Thank you.", mood: "awkward", power: 0.5, dir: "Gruff but touched.", to: "fiona" },
  'breakfast.6': { who: "fiona", text: "Tuck in. A long road awaits.", mood: "warm", power: 0.6, dir: "Cheerful, walking off.", to: "shrek" },

  'burp.1': { who: "donkey", text: "Shrek! Manners!", mood: "disgusted", power: 0.7, dir: "Scandalised by a belch.", to: "shrek" },
  'burp.2': { who: "shrek", text: "What? That's praise for the cook.", mood: "warm", power: 0.6, dir: "Unrepentant, patting his belly.", to: "donkey", anim: "laugh" },
  'burp.3': { who: "donkey", text: "Not in front of royalty!", mood: "annoyed", power: 0.6, dir: "Prim outrage.", to: "shrek" },
  'burp.4': { who: "fiona", text: "Much obliged.", mood: "smug", power: 0.5, dir: "Dainty, right after an even bigger belch.", to: "donkey" },
  'burp.5': { who: "donkey", text: "She's every bit as gross as you!", mood: "disgusted", power: 0.7, dir: "Horrified revelation.", to: "shrek" },
  'burp.6': { who: "shrek", text: "You're full of surprises, Princess.", mood: "playful", power: 0.6, dir: "Chuckling, charmed.", to: "fiona" },
  'burp.7': { who: "fiona", text: "Perhaps one shouldn't judge a person at first sight.", mood: "cheeky", power: 0.6, dir: "Pointed echo of his own words, with a smile.", to: "shrek" },
};
