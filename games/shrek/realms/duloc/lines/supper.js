// Supper at the Windmill. Original dialogue.
export default {
  'view.1': { who: "shrek", text: "Well, Princess, yonder lies your future.", mood: "weary", power: 0.5, dir: "Heavy and subdued; stress \"future\". Presenting a prize he no longer wants to hand over.", stress: "future", to: "fiona", anim: "present" },
  'view.2': { who: "fiona", text: "That's DuLoc?", mood: "confused", power: 0.5, dir: "Slow, quiet letdown; stress \"That's\". The castle is not what she pictured.", stress: "That's", to: "shrek" },
  'view.3': { who: "donkey", text: "Right? Shrek thinks Farquaad's making up for something, which I guess means he's got a really big... Ow!", mood: "warm", power: 0.6, dir: "Babbling cheerfully toward disaster until a foot lands on his hoof. Stress \"Ow\".", stress: "Ow", to: "fiona" },

  'stall.1': { who: "shrek", text: "I, er... suppose we ought to keep moving.", mood: "awkward", power: 0.5, dir: "Halting and reluctant; stress \"moving\". Dragging the words out of himself.", stress: "moving", to: "fiona" },
  'stall.2': { who: "fiona", text: "Of course. Only, Shrek, I'm concerned about Donkey.", mood: "awkward", power: 0.6, dir: "Agreeing too quickly, then seizing an excuse; stress \"concerned\". She doesn't want to arrive either.", stress: "concerned", to: "shrek" },
  'stall.3': { who: "fiona", text: "Just look at him. He seems rather poorly.", mood: "nervous", power: 0.6, dir: "Drawn-out, overdone sympathy; stress \"poorly\". Willing Shrek to play along.", stress: "poorly", to: "donkey" },
  'stall.4': { who: "donkey", text: "What are you on about? I feel great!", mood: "confused", power: 0.6, dir: "Quick, indignant bafflement; stress \"great\". The picture of health.", stress: "great", to: "fiona" },
  'stall.5': { who: "fiona", text: "They all say that. Then suddenly you're flat on your back. Dead.", mood: "sinister", power: 0.6, dir: "Grave bedside murmur with a long pause before the verdict; stress \"Dead\". Shameless manipulation.", stress: "Dead", to: "donkey" },
  'stall.6': { who: "shrek", text: "She's right, you know. You look ghastly. Have a seat.", mood: "warm", power: 0.6, dir: "Catching on with sudden, exaggerated care; stress \"ghastly\". A willing accomplice.", stress: "ghastly", to: "donkey" },

  'sick.1': { who: "donkey", text: "Well, my neck has been twingeing. When I twist it like this... Ow! See?", mood: "nervous", power: 0.7, dir: "Warming to his role as invalid, ending in a yelp; stress \"has\". Fully converted.", stress: "has", to: "shrek" },
  'sick.2': { who: "shrek", text: "Who's hungry? I'll catch us some supper!", mood: "determined", power: 0.6, dir: "Hearty and immediate; stress \"supper\". Bolting before anyone changes their mind.", stress: "supper" },
  'sick.3': { who: "fiona", text: "And I'll fetch the firewood!", mood: "determined", power: 0.6, dir: "Equally quick and eager; stress \"firewood\". Escaping in the other direction.", stress: "firewood" },
  'sick.4': { who: "donkey", text: "Hey, where's everybody going? My toes have gone numb! I haven't even got toes! ...Could I get a hug?", mood: "panicked", power: 0.8, dir: "Spiralling hypochondria that collapses into a small, lonely plea. Stress \"got\".", stress: "got" },

  'meal.1': { who: "fiona", text: "Mm, this is lovely. It's really lovely. What is it?", mood: "joyful", power: 0.7, dir: "Genuinely delighted between mouthfuls; stress \"really\". Manners forgotten.", stress: "really", to: "shrek" },
  'meal.2': { who: "shrek", text: "Er, ditch rat. Done on the spit.", mood: "awkward", power: 0.5, dir: "Hesitant and sheepish; stress \"spit\". Waiting to see if she recoils.", stress: "spit", to: "fiona" },
  'meal.3': { who: "shrek", text: "Not to boast, but my ditch rat stew is something else.", mood: "proud", power: 0.6, dir: "Picking up pace with a chuckle; stress \"something\". Glowing under the compliment.", stress: "something", to: "fiona" },

  'invite.1': { who: "fiona", text: "I suppose my dinners will be rather different from tomorrow.", mood: "sad", power: 0.5, dir: "Wistful sigh toward the distant castle; stress \"different\". The spell of the evening thins.", stress: "different", to: "shrek" },
  'invite.2': { who: "shrek", text: "Maybe you could visit my swamp sometime. I'd cook you anything. Toad broth, slug crumble, whatever you like.", mood: "hopeful", power: 0.6, dir: "Shy, rambling invitation; stress \"whatever\". Offering the best he has.", stress: "whatever", to: "fiona", anim: "shrug" },
  'invite.3': { who: "fiona", text: "I'd love that.", mood: "tender", power: 0.6, dir: "Soft and unguarded; stress \"love\". She means every word.", stress: "love", to: "shrek" },

  'almost.1': { who: "shrek", text: "Um... Princess?", mood: "nervous", power: 0.6, dir: "Tentative, after a long silence; stress \"Princess\". Gathering his courage.", stress: "Princess", to: "fiona" },
  'almost.2': { who: "fiona", text: "Yes, Shrek?", mood: "tender", power: 0.5, dir: "Soft and unhurried; stress \"Yes\". Leaning in, hoping he'll say it.", stress: "Yes", to: "shrek" },
  'almost.3': { who: "shrek", text: "I wanted to ask you something. Would you... will you...", mood: "nervous", power: 0.6, dir: "Faltering toward a confession; stress \"will\". His nerve is failing.", stress: "will", to: "fiona" },
  'almost.4': { who: "shrek", text: "Will you be finishing that?", mood: "embarrassed", power: 0.6, dir: "Deflated swerve after a sigh; stress \"finishing\". Chickening out completely.", stress: "finishing", to: "fiona", anim: "point" },

  'sunset.1': { who: "donkey", text: "Boy, isn't this romantic? Just feast your eyes on that sunset.", mood: "dreamy", power: 0.6, dir: "Blissful sigh, barging into the moment; stress \"romantic\". Blissfully unhelpful.", stress: "romantic" },
  'sunset.2': { who: "fiona", text: "Sunset? Oh no! That is... it's getting late. Terribly late.", mood: "panicked", power: 0.9, dir: "Leaping up in alarm, then scrambling to cover; stress \"Sunset\". Real fear beneath.", stress: "Sunset" },
  'sunset.3': { who: "donkey", text: "Hold on. I've worked you out. You're frightened of the dark, aren't you?", mood: "sly", power: 0.6, dir: "Slow-building detective triumph; stress \"dark\". Confidently wrong.", stress: "dark", to: "fiona" },
  'sunset.4': { who: "fiona", text: "Yes! Exactly that. I'm petrified. I really ought to head indoors.", mood: "nervous", power: 0.7, dir: "Quickly grabbing the excuse with both hands; stress \"petrified\". Already backing toward the mill.", stress: "petrified", to: "donkey" },
  'sunset.5': { who: "donkey", text: "Don't be ashamed. I used to fear the dark too, until... wait, I still do.", mood: "warm", power: 0.6, dir: "Easy, kindly reassurance that stalls into self-discovery; stress \"still\". His comfort backfires.", stress: "still", to: "fiona" },
  'sunset.6': { who: "fiona", text: "Good night, Shrek.", mood: "sad", power: 0.4, dir: "Lingering at the door; stress \"night\". An apology folded into a farewell.", stress: "night", to: "shrek" },
  'sunset.7': { who: "shrek", text: "Night.", mood: "sad", power: 0.4, dir: "Low and wistful after a sigh; stress \"Night\". Watching the evening slip away.", stress: "Night", to: "fiona" },

  'nudge.1': { who: "donkey", text: "Ohhh! Now I see what's really going on.", mood: "sly", power: 0.7, dir: "Slow dawn breaking into glee; stress \"Now\". This time he's right.", stress: "Now", to: "shrek" },
  'nudge.2': { who: "shrek", text: "What are you blethering about?", mood: "grumpy", power: 0.5, dir: "Curt deflection; stress \"blethering\". He knows exactly what.", stress: "blethering", to: "donkey" },
  'nudge.3': { who: "donkey", text: "Save your breath. I'm an animal, Shrek. I've got instincts, and I can sense you two are crazy about each other.", mood: "excited", power: 0.7, dir: "Rapid and gleeful; stress \"instincts\". Refusing to be brushed off.", stress: "instincts", to: "shrek" },
  'nudge.4': { who: "shrek", text: "You've lost your mind. I'm only delivering her to Farquaad.", mood: "annoyed", power: 0.6, dir: "Clipped and unconvincing; stress \"Farquaad\". Hiding behind the job.", stress: "Farquaad", to: "donkey" },
  'nudge.5': { who: "donkey", text: "Come off it, Shrek! Open your eyes and follow your nose. Go in there and say what's in your heart.", mood: "determined", power: 0.7, dir: "Urgent encouragement; stress \"nose\". The push his friend needs.", stress: "nose", to: "shrek" },
  'nudge.6': { who: "shrek", text: "There's nothing to tell. And even supposing I felt... well, you know. Which I'm not admitting, because I don't...", mood: "awkward", power: 0.6, dir: "Tangled, stumbling denial; stress \"to\" and \"don't\". Confessing by accident.", stress: "to, don't", to: "donkey" },
  'nudge.7': { who: "shrek", text: "She's a princess. And I'm just...", mood: "sad", power: 0.6, dir: "Slowing to a halt; stress \"princess\". The old shame stops him finishing.", stress: "princess", to: "donkey" },
  'nudge.8': { who: "donkey", text: "An ogre?", mood: "tender", power: 0.4, dir: "Slow and gentle; stress \"ogre\". Finishing the thought without judgement.", stress: "ogre", to: "shrek" },
  'nudge.9': { who: "shrek", text: "Aye. An ogre.", mood: "sad", power: 0.5, dir: "Slow, hollow acceptance; stress \"ogre\". The word has never weighed more.", stress: "ogre", to: "donkey" },
  'nudge.10': { who: "donkey", text: "Hey, where are you off to?", mood: "confused", power: 0.5, dir: "Calling after him; stress \"you\". Puzzled by the sudden exit.", stress: "you", to: "shrek" },
  'nudge.11': { who: "shrek", text: "Fetching more firewood.", mood: "grumpy", power: 0.5, dir: "Mumbled over his shoulder; stress \"firewood\". A flimsy excuse beside a huge pile of logs.", stress: "firewood", to: "donkey" },
};
