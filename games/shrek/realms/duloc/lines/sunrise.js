// The Deed. Original dialogue.
export default {
  'petals.1': { who: "fiona", text: "I'll tell him. I won't tell him. I'll tell him. I won't...", mood: "nervous", power: 0.5, dir: "Murmuring in rhythm with each plucked petal; stress \"won't\". Sleepless and torn.", stress: "won't" },
  'petals.2': { who: "fiona", text: "I'll tell him.", mood: "determined", power: 0.7, dir: "A breath, then sudden resolve on the last petal. Stress \"tell\".", stress: "tell" },
  'petals.3': { who: "fiona", text: "Shrek! Shrek, I need to say something to...", mood: "determined", power: 0.8, dir: "Rushing out eagerly, cut off as the sunrise catches her. Stress \"say\".", stress: "say" },

  'bitter.1': { who: "fiona", text: "Shrek? Is everything all right?", mood: "nervous", power: 0.5, dir: "Cautious concern; stress \"right\". His face is thunderous.", stress: "right", to: "shrek" },
  'bitter.2': { who: "shrek", text: "Marvellous! Couldn't be happier.", mood: "sarcastic", power: 0.7, dir: "Quick, brittle cheer; stress \"Marvellous\". Fury barely contained.", stress: "Marvellous", to: "fiona" },
  'bitter.3': { who: "fiona", text: "I... there's something I must tell you.", mood: "awkward", power: 0.6, dir: "Faltering; stress \"must\". Her rehearsed courage is slipping.", stress: "must", to: "shrek" },
  'bitter.4': { who: "shrek", text: "Don't trouble yourself, Princess. I heard plenty last night.", mood: "angry", power: 0.6, dir: "Cold and clipped; stress \"plenty\". Shutting her out.", stress: "plenty", to: "fiona" },
  'bitter.5': { who: "fiona", text: "You heard me?", mood: "afraid", power: 0.7, dir: "Small, stricken gasp; stress \"heard\". She believes he knows her secret.", stress: "heard", to: "shrek" },
  'bitter.6': { who: "fiona", text: "I hoped you would understand.", mood: "sad", power: 0.6, dir: "Slow, wounded disbelief; stress \"understand\". She counted on him most of all.", stress: "understand", to: "shrek" },
  'bitter.7': { who: "shrek", text: "Oh, I understand. In your own words: \"Honestly, who could ever love such a hideous, ugly creature?\"", mood: "angry", power: 0.7, dir: "Bitter mimicry; stress \"hideous\". Throwing her sentence back like a slap.", stress: "hideous", to: "fiona", shot: "close" },
  'bitter.8': { who: "fiona", text: "But I didn't think that would matter to you.", mood: "sad", power: 0.7, dir: "Trembling and confused; stress \"matter\". They are talking past each other.", stress: "matter", to: "shrek" },
  'bitter.9': { who: "shrek", text: "Is that so? Well, it does.", mood: "angry", power: 0.8, dir: "Sharp, final retort; stress \"does\". Covering heartbreak with anger.", stress: "does", to: "fiona" },

  'arrive.1': { who: "shrek", text: "Ah, bang on time. I've fetched you a little present, Princess.", mood: "smug", power: 0.5, dir: "Icy pleasantness as hoofbeats approach; stress \"present\". Revenge served politely.", stress: "present", to: "fiona" },
  'arrive.2': { who: "donkey", text: "What happened? What did I miss?", mood: "surprised", power: 0.7, dir: "Jolting awake mid-yawn; stress \"miss\". Scrambling to catch up.", stress: "miss" },
  'arrive.3': { who: "donkey", text: "Who's talking? Can't have been the donkey.", mood: "whisper", power: 0.6, dir: "Hurried through clenched teeth, spotting the soldiers; stress \"donkey\". A hopeless cover-up.", stress: "donkey" },

  'deed.1': { who: "farquaad", text: "Princess Fiona.", mood: "pompous", power: 0.6, dir: "Grand, self-important greeting from the saddle; stress \"Fiona\". Posing for posterity.", stress: "Fiona", to: "fiona" },
  'deed.2': { who: "shrek", text: "Here she is, as agreed. Now give it here.", mood: "grumpy", power: 0.6, dir: "Gruff and transactional; stress \"give\". Refusing to look at her.", stress: "give", to: "farquaad" },
  'deed.3': { who: "farquaad", text: "As agreed. Your swamp is yours again, and cleared. Take the deed and vanish.", mood: "smug", power: 0.6, dir: "Disdainful, holding the paper at arm's length; stress \"vanish\". Paying off a tradesman.", stress: "vanish", to: "shrek", anim: "give" },

  'short.1': { who: "farquaad", text: "Pardon me for startling you, Princess. Your dazzling beauty quite startled me. I am Lord Farquaad.", mood: "tender", power: 0.6, dir: "Smooth, unhurried gallantry; stress \"me\". A compliment polished in advance.", stress: "me", to: "fiona" },
  'short.2': { who: "fiona", text: "Lord Farquaad?", mood: "surprised", power: 0.5, dir: "Faint and halting; stress \"Lord\". Recalibrating her expectations.", stress: "Lord", to: "farquaad" },
  'short.3': { who: "fiona", text: "Oh, do pardon me, my lord. I was only making a brief... farewell.", mood: "awkward", power: 0.6, dir: "Flustered courtesy that stalls as he's lowered to her waist; stress \"farewell\". The pun slips out.", stress: "farewell", to: "farquaad" },
  'short.4': { who: "farquaad", text: "How charming. But don't squander courtesy on the ogre. It hardly has feelings.", mood: "smug", power: 0.6, dir: "Airy contempt; stress \"feelings\". Discussing Shrek like livestock.", stress: "feelings", to: "fiona", anim: "dismiss" },
  'short.5': { who: "fiona", text: "No. I suppose it doesn't.", mood: "deadpan", power: 0.6, dir: "Measured and pointed, eyes on Shrek; stress \"doesn't\". Returning the wound.", stress: "doesn't", to: "shrek" },

  'propose.1': { who: "farquaad", text: "Fair, flawless Fiona, I ask for your hand. Will you be a perfect bride to a perfect groom?", mood: "pompous", power: 0.7, dir: "Performed romance at full polish; stress \"perfect\". Mostly proposing to himself.", stress: "perfect", to: "fiona" },
  'propose.2': { who: "fiona", text: "Lord Farquaad, I accept. Nothing could make me...", mood: "weary", power: 0.5, dir: "Dutiful and hollow; stress \"accept\". Forcing a smile until he interrupts.", stress: "accept", to: "farquaad" },
  'propose.3': { who: "farquaad", text: "Splendid! We shall be married tomorrow!", mood: "triumphant", power: 0.8, dir: "Cutting her off with glee; stress \"tomorrow\". Her answer was a formality.", stress: "tomorrow", to: "fiona" },
  'propose.4': { who: "fiona", text: "No! That is, why delay? Let's marry today, before the sun sets.", mood: "panicked", power: 0.8, dir: "Panicked outburst hastily sweetened into eagerness. Stress \"today\".", stress: "today", to: "farquaad" },
  'propose.5': { who: "farquaad", text: "Impatient, are we? Quite right! There's the cake, the music, the guests... Captain, go and gather some guests!", mood: "smug", power: 0.7, dir: "Flattered chuckle racing into logistics; stress \"gather\". Guests are conscripted.", stress: "gather", to: "fiona", anim: "snap" },
  'propose.6': { who: "fiona", text: "Fare thee well, ogre.", mood: "sad", power: 0.5, dir: "Slow, stiff and distant from horseback; stress \"ogre\". Hurt hiding behind formality.", stress: "ogre", to: "shrek" },

  'parting.1': { who: "donkey", text: "Shrek, what is this? You're letting her ride away!", mood: "pleading", power: 0.8, dir: "Frantic disbelief; stress \"ride\". Watching a disaster unfold.", stress: "ride", to: "shrek" },
  'parting.2': { who: "shrek", text: "And why should I care?", mood: "grumpy", power: 0.6, dir: "Flat brush-off; stress \"why\". Already walking.", stress: "why", to: "donkey" },
  'parting.3': { who: "donkey", text: "There's something you don't know about her! We talked last night, and she...", mood: "pleading", power: 0.8, dir: "Tumbling out at speed; stress \"know\". Friendship nearly outweighs his promise.", stress: "know", to: "shrek" },
  'parting.4': { who: "shrek", text: "Oh, I'm aware you talked. Thick as thieves, you two. Why not trot off after her?", mood: "angry", power: 0.7, dir: "Scalding sarcasm; stress \"aware\". Betrayal in every syllable.", stress: "aware", to: "donkey" },
  'parting.5': { who: "donkey", text: "But Shrek, I want to come with you.", mood: "sad", power: 0.7, dir: "Quiet, halting sincerity; stress \"you\". All he wants is his friend.", stress: "you", to: "shrek" },
  'parting.6': { who: "shrek", text: "I told you before! You're not coming. I live alone! It's my swamp, for me and nobody else!", mood: "furious", power: 1, dir: "Roaring escalation; stress \"alone\". Building the wall with words.", stress: "alone", to: "donkey" },
  'parting.7': { who: "shrek", text: "Nobody! Least of all some worthless, pitiful, jabbering donkey!", mood: "furious", power: 0.9, dir: "Cruel, deliberate blows; stress \"Nobody\". Aiming to drive him off for good.", stress: "Nobody", to: "donkey" },
  'parting.8': { who: "donkey", text: "But I thought...", mood: "heartbroken", power: 0.6, dir: "Faltering and barely audible; stress \"thought\". His voice giving way.", stress: "thought", to: "shrek" },
  'parting.9': { who: "shrek", text: "Well, you thought wrong!", mood: "angry", power: 0.8, dir: "One last snap over his shoulder; stress \"wrong\". Ending it.", stress: "wrong", to: "donkey" },
  'parting.10': { who: "donkey", text: "Shrek...", mood: "heartbroken", power: 0.6, dir: "A faint, broken call after him; stress \"Shrek\". Left behind again.", stress: "Shrek", to: "shrek" },
};
