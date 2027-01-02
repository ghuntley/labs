// Monsieur Hood. Original dialogue.
export default {
  'ambush.1': { who: "hood", text: "Aha!", mood: "showman", power: 0.9, dir: "Swashbuckling cry as he swoops down on a vine; stress \"Aha\". Far too pleased with his entrance.", stress: "Aha" },
  'ambush.2': { who: "shrek", text: "Princess!", mood: "surprised", power: 0.8, dir: "Sharp bark of alarm; stress \"Princess\". Caught completely off guard.", stress: "Princess", to: "fiona" },
  'ambush.3': { who: "fiona", text: "Hold on! What do you think you're doing?", mood: "annoyed", power: 0.7, dir: "Flustered and indignant; stress \"doing\". More irritated than frightened.", stress: "doing", to: "hood" },
  'ambush.4': { who: "hood", text: "Hush now, ma belle. Your hero has come to free you from zis green... brute.", mood: "tender", power: 0.7, dir: "Purring between kisses up her arm, then spitting the last word; stress \"brute\". Shameless melodrama.", stress: "brute", to: "fiona" },
  'ambush.5': { who: "shrek", text: "Oi! That princess is mine! Go and get your own!", mood: "angry", power: 0.8, dir: "Outraged shout up the tree; stress \"mine\". Possessive before he can think about it.", stress: "mine", to: "hood", anim: "point" },
  'ambush.6': { who: "hood", text: "Do be quiet, monster. I am somewhat occupied.", mood: "smug", power: 0.6, dir: "Airy disdain over his shoulder; stress \"occupied\". Swatting away an interruption.", stress: "occupied", to: "shrek", anim: "dismiss" },

  'intro.1': { who: "fiona", text: "Listen here, buster. I don't know who you imagine you are...", mood: "angry", power: 0.7, dir: "Dropping all pretence, fast and fed up; stress \"imagine\". About to boil over.", stress: "imagine", to: "hood" },
  'intro.2': { who: "hood", text: "Mais oui! Forgive my manners. Allow me to present myself.", mood: "embarrassed", power: 0.6, dir: "Gasping delight; stress \"manners\". Mistaking her fury for an invitation.", stress: "manners", to: "fiona" },
  'intro.3': { who: "hood", text: "Oh, Merry Men!", mood: "showman", power: 0.8, dir: "Sing-song summons flung to the forest; stress \"Men\". Cueing his own backing band.", stress: "Men", anim: "beckon" },

  'song.1': { who: "hood", text: "If a damsel is caught in a jam, she has only to call, \"Here I am!\"", mood: "singing", power: 0.8, dir: "Bouncy 6/8 musette in limerick rhythm, accordion swagger; stress \"am\". A travelling salesman's pitch.", stress: "am", sung: true },
  'song.2': { who: "hood", text: "I swing down on a vine, looking terribly fine...", mood: "singing", power: 0.8, dir: "Two quick short lines climbing upward; stress \"fine\". Preening over his own profile.", stress: "fine", sung: true },
  'song.3': { who: "merrymen", text: "Then he charges for lodging and ham!", mood: "singing", power: 0.7, dir: "Chorus lands the limerick in hearty unison; stress \"ham\". Cheerful clerks reading the small print.", stress: "ham", sung: true },
  'song.4': { who: "hood", text: "There's a surcharge for ogres, my dear, and a tax on hysterical fear.", mood: "singing", power: 0.8, dir: "Same 6/8 lilt, silkier; stress \"fear\". Itemising heroism as if it were seduction.", stress: "fear", sung: true },
  'song.5': { who: "hood", text: "For one kiss on your glove, I take payment in love...", mood: "singing", power: 0.8, dir: "Two short lines, swooning and coy; stress \"love\". Setting up a romantic flourish.", stress: "love", sung: true },
  'song.6': { who: "merrymen", text: "Plus the deed to your castle each year!", mood: "singing", power: 0.8, dir: "Chorus punches the closing line; stress \"year\". Gleefully exposing the racket.", stress: "year", sung: true },
  'song.7': { who: "hood", text: "So prepare, you great lump, for the show! I shall fell you with one mighty blow!", mood: "singing", power: 0.9, dir: "Same rhythm, louder and faster; stress \"blow\". Turning the sales pitch into a threat.", stress: "blow", sung: true },
  'song.8': { who: "hood", text: "With a lunge and a twirl, I will dazzle ze girl, and my glorious legend will...", mood: "singing", power: 0.9, dir: "Building toward a grand high note that is cut off dead by the impact; stress \"glorious\". Vanity interrupted.", stress: "glorious", sung: true },

  'enough.1': { who: "fiona", text: "Honestly, that was unbearable!", mood: "annoyed", power: 0.8, dir: "Exasperated exhale over his crumpled body; stress \"unbearable\". She has done everyone a favour.", stress: "unbearable" },
  'enough.2': { who: "merryman", text: "Why, you little...!", mood: "angry", power: 0.8, dir: "Spluttering fury as he looses an arrow; stress \"little\". The insult never gets finished.", stress: "little", to: "fiona" },

  'fight.1': { who: "fiona", text: "Who wants to go next?", mood: "determined", power: 0.8, dir: "Cool, clipped challenge; stress \"next\". Rolling her shoulders like a seasoned brawler.", stress: "next" },
  'fight.2': { who: "donkey", text: "Did you see that? She bent that fellow in half!", mood: "amazed", power: 0.8, dir: "Squeaking from Shrek's arms; stress \"see\". Thrilled and terrified together.", stress: "see", to: "shrek" },
  'fight.3': { who: "fiona", text: "Just a moment.", mood: "playful", power: 0.5, dir: "Unhurried and dainty in mid-leap; stress \"moment\". Tidying her hair as if time can wait.", stress: "moment", anim: "fix_hair" },

  'after.1': { who: "fiona", text: "Well? Shall we carry on?", mood: "warm", power: 0.5, dir: "Unhurried and composed, smoothing her skirt; stress \"on\". As though nothing happened.", stress: "on", to: "shrek" },
};
