// Monsieur Hood. Original dialogue.
export default {
  'ambush.1': { who: "hood", text: "Liberté! Ha ha!", mood: "showman", power: 0.9, dir: "Swashbuckling cry while swinging in on a vine." },
  'ambush.2': { who: "shrek", text: "Princess!", mood: "surprised", power: 0.8, dir: "Alarmed shout." },
  'ambush.3': { who: "fiona", text: "Excuse me! What are you doing?", mood: "annoyed", power: 0.7, dir: "Indignant, suddenly up a tree.", to: "hood" },
  'ambush.4': { who: "hood", text: "Hush, ma chérie. I rescue you from this green... beast.", mood: "tender", power: 0.7, dir: "Smarmy faux-French purr between kisses up her arm.", to: "fiona" },
  'ambush.5': { who: "shrek", text: "Oi! Find your own princess!", mood: "angry", power: 0.8, dir: "Possessive bellow from below.", to: "hood", anim: "point" },
  'ambush.6': { who: "hood", text: "Patience, monster. I am occupied.", mood: "smug", power: 0.6, dir: "Dismissive wave.", to: "shrek", anim: "dismiss" },

  'intro.1': { who: "fiona", text: "Listen, pal, whoever you think you are...", mood: "angry", power: 0.7, dir: "Dropping the courtly act.", to: "hood" },
  'intro.2': { who: "hood", text: "Ah! Where are my manners? Merry Men!", mood: "embarrassed", power: 0.6, dir: "Gasps, then summons his band.", anim: "beckon" },

  'song.1': { who: "merrymen", text: "Hey nonny, ho nonny, here comes the hood!", mood: "singing", power: 0.7, dir: "Rowdy tavern chorus with accordion bounce.", sung: true },
  'song.2': { who: "hood", text: "I rob the rich and feed the poor!", mood: "singing", power: 0.8, dir: "Flamboyant tenor, striking a pose.", sung: true },
  'song.3': { who: "merrymen", text: "He keeps a little, maybe more!", mood: "singing", power: 0.7, dir: "Cheeky aside in harmony.", sung: true },
  'song.4': { who: "hood", text: "I save the maidens, tall and small!", mood: "singing", power: 0.8, dir: "Preening, hand on heart.", sung: true },
  'song.5': { who: "merrymen", text: "Monsieur Hood, the best of all!", mood: "singing", power: 0.8, dir: "Adoring backup singers.", sung: true },
  'song.6': { who: "hood", text: "When ogres steal a lady fair, I cannot bear it, this I swear!", mood: "singing", power: 0.8, dir: "Building theatrical fury.", sung: true },
  'song.7': { who: "merrymen", text: "He's cross! He's very, very cross!", mood: "singing", power: 0.8, dir: "Mock-frightened chorus.", sung: true },
  'song.8': { who: "hood", text: "So watch me, boys, as now I slay...", mood: "singing", power: 0.9, dir: "Grand wind-up, cut off abruptly.", sung: true },

  'enough.1': { who: "fiona", text: "Finally. Some peace.", mood: "annoyed", power: 0.8, dir: "Dusting off her hands over his unconscious body." },
  'enough.2': { who: "merryman", text: "You'll pay for that!", mood: "angry", power: 0.8, dir: "Furious shout, loosing an arrow.", to: "fiona" },

  'fight.1': { who: "fiona", text: "Who's next?", mood: "determined", power: 0.8, dir: "Cool challenge, settling into stance." },
  'fight.2': { who: "donkey", text: "Did you see that?! She folded him in half!", mood: "amazed", power: 0.8, dir: "Clinging to Shrek, astonished.", to: "shrek" },
  'fight.3': { who: "shrek", text: "I'm looking, I'm looking!", mood: "amazed", power: 0.7, dir: "Slack-jawed.", to: "donkey" },
  'fight.4': { who: "fiona", text: "One moment.", mood: "playful", power: 0.5, dir: "Serene pause mid-leap to fix her hair.", anim: "fix_hair" },
  'fight.5': { who: "merryman", text: "Retreat! Retreat!", mood: "afraid", power: 0.8, dir: "Panicked yelp." },

  'after.1': { who: "fiona", text: "Shall we be off?", mood: "warm", power: 0.5, dir: "Perfectly composed, as if nothing happened.", to: "shrek" },
};
