// Get Out of My Swamp. Original dialogue.
export default {
  'noise.1': { who: "shrek", text: "Didn't I say you were staying outside?", mood: "annoyed", power: 0.7, dir: "Calling toward the door without getting up; stress \"staying\". Sure he knows the culprit.", stress: "staying" },
  'noise.2': { who: "donkey", text: "I am outside!", mood: "annoyed", power: 0.6, dir: "Shouted back from beyond the window; stress \"am\". Offended and truthful for once.", stress: "am", to: "shrek" },

  'search.1': { who: "shrek", text: "Then who's in here?", mood: "sly", power: 0.5, dir: "Low and wary, rising from the table; stress \"in\". Something is very wrong in his house.", stress: "in" },

  'mice.1': { who: "mouse", text: "Well, gents, it's hardly the old farmhouse. Still, beggars can't be choosers.", mood: "weary", power: 0.5, dir: "Plummy, resigned sigh; stress \"choosers\". A displaced gent making the best of squalor.", stress: "choosers", actor: "m0", to: "m1" },
  'mice.2': { who: "mouse2", text: "It isn't home, but it'll do nicely.", mood: "warm", power: 0.5, dir: "Brisk optimism; stress \"do\". Determined to look on the bright side.", stress: "do", actor: "m1", to: "m0" },
  'mice.3': { who: "gordo", text: "Ooh, what a splendid soft bed!", mood: "dreamy", power: 0.6, dir: "Blissful and bouncy; stress \"splendid\". Settling into Shrek's dinner.", stress: "splendid", actor: "m2" },

  'grab.1': { who: "shrek", text: "Caught you!", mood: "smug", power: 0.6, dir: "Quick snap of triumph as his fist closes. Stress \"Caught\".", stress: "Caught", anim: "grab" },
  'grab.2': { who: "gordo", text: "I've found some cheese. Blech, dreadful stuff!", mood: "disgusted", power: 0.7, dir: "Delight flipping instantly to revulsion; stress \"dreadful\". He has bitten into an ear.", stress: "dreadful", actor: "m2" },
  'grab.3': { who: "mouse", text: "Gordo? Is that you?", mood: "confused", power: 0.5, dir: "Hesitant and polite, peering in the wrong direction; stress \"you\". A blind mouse's best guess.", stress: "you", actor: "m0", to: "m2" },
  'grab.4': { who: "gordo", text: "However did you guess?", mood: "amazed", power: 0.6, dir: "Slow, genuine astonishment; stress \"guess\". As if there were dozens of candidates.", stress: "guess", actor: "m2", to: "m0" },
  'grab.5': { who: "shrek", text: "That's enough! What are you all doing in my house?", mood: "angry", power: 0.8, dir: "Slamming down his patience; stress \"enough\". The host has had it.", stress: "enough" },

  'dwarves.1': { who: "shrek", text: "Oh, no, no, no. Get that sleeping girl off my table!", mood: "furious", power: 0.8, dir: "Rising outrage as the coffin lands; stress \"off\". This is the last straw.", stress: "off", to: "dw0", anim: "hands_out" },
  'dwarves.2': { who: "dwarf", text: "And where should she go? Somebody's already in the bed.", mood: "weary", power: 0.5, dir: "Unbothered, plodding shrug; stress \"bed\". A reasonable man with a logistics problem.", stress: "bed", actor: "dw0", to: "shrek" },
  'dwarves.3': { who: "shrek", text: "What?", mood: "confused", power: 0.6, dir: "Sharp and incredulous; stress \"What\". Spinning toward the bedroom.", stress: "What", to: "dw0" },

  'wolf.1': { who: "wolf", text: "What?", mood: "deadpan", power: 0.5, dir: "Lazy, gravelly echo from under the covers; stress \"What\". Utterly unbothered at being caught.", stress: "What", to: "shrek", shot: "close" },

  'drag.1': { who: "shrek", text: "I've got a swamp! I've got warning signs! I am a bloodcurdling ogre! What else does a fellow have to do for some peace and quiet?", mood: "furious", power: 0.8, dir: "Rapid-fire ranting as he hauls the wolf out; stress \"swamp\". Listing his credentials like a wronged homeowner.", stress: "swamp" },

  'overrun.1': { who: "shrek", text: "No. Oh, no. No, no, nooo!", mood: "afraid", power: 0.7, dir: "Dawning horror that builds with each word as the camp comes into view. Stress \"nooo\".", stress: "nooo" },
  'overrun.2': { who: "shrek", text: "What in blazes are you all doing in my swamp?!", mood: "shouting", power: 1, dir: "Full bellow that rolls across the clearing; stress \"swamp\". Outrage on a grand scale.", stress: "swamp", fx: "echo", shot: "wide" },
  'overrun.3': { who: "dwarf", text: "Oh dear.", mood: "awkward", power: 0.4, dir: "Tiny, timid murmur into the sudden silence; stress \"dear\". A whole crowd holding its breath.", stress: "dear", actor: "dw1" },

  'shoo.1': { who: "shrek", text: "Right, everybody out! Move along! Come on, hup, hup! No, no, not over there!", mood: "annoyed", power: 0.8, dir: "Herding frantically and losing control; stress \"Move\". Shooing a crowd that just flows around him.", stress: "Move", anim: "dismiss" },

  'blame.1': { who: "donkey", text: "Whoa, leave me out of this. None of these folks came with me.", mood: "annoyed", power: 0.6, dir: "Quick protest, backing off; stress \"me\". For once he's innocent.", stress: "me", to: "shrek" },
  'blame.2': { who: "pinocchio", text: "Golly, nobody asked us here. They made us come.", mood: "sad", power: 0.5, dir: "Small, careful and earnest; stress \"nobody\". Explaining gently to the angry giant.", stress: "nobody", to: "shrek" },
  'blame.3': { who: "shrek", text: "Made you? And who was that?", mood: "confused", power: 0.6, dir: "Curt, suspicion turning outward; stress \"Made\". Looking for someone to blame.", stress: "Made", to: "pinocchio" },
  'blame.4': { who: "pig", text: "Lord Farquaad. He huffed and he puffed and he served us an eviction notice.", mood: "angry", power: 0.6, dir: "Glum storybook rhythm with a bureaucratic thud at the end. Stress \"eviction\".", stress: "eviction", actor: "pig0", to: "shrek" },

  'camp.1': { who: "witch", text: "Mind the landing strip, dearie!", mood: "annoyed", power: 0.6, dir: "Cackling scold as she swoops in; stress \"landing\". Treating his yard as an airfield.", stress: "landing", to: "shrek" },
  'camp.2': { who: "babybear", text: "Have you seen my mama?", mood: "sad", power: 0.6, dir: "Slow, small and hopeful, tugging for attention; stress \"mama\". Lost in the crowd.", stress: "mama", to: "shrek", actor: "baby" },

  'guide.1': { who: "shrek", text: "Right. Who here can tell me where to find this Farquaad?", mood: "determined", power: 0.6, dir: "Addressing the crowd, businesslike; stress \"Farquaad\". He's decided to take it up the chain.", stress: "Farquaad" },
  'guide.2': { who: "donkey", text: "Ooh, I can! I know the way!", mood: "excited", power: 0.8, dir: "Instant and bouncing; stress \"I\". First hoof in the air.", stress: "I", to: "shrek" },
  'guide.3': { who: "shrek", text: "Can anybody else show me the way? Anybody whatsoever?", mood: "weary", power: 0.6, dir: "Ignoring Donkey and scanning the crowd; stress \"else\". A growing, sinking plea.", stress: "else", anim: "look_around" },
  'guide.4': { who: "donkey", text: "Over here! Choose me! I know the way! Me, me!", mood: "excited", power: 0.9, dir: "Frantic hopping in the background; stress \"me\". A schoolboy desperate to be called on.", stress: "me" },

  'wrong.1': { who: "pinocchio", text: "I know exactly where he lives!", mood: "proud", power: 0.6, dir: "Overconfident chirp; stress \"exactly\". The nose starts growing on the last word.", stress: "exactly", to: "shrek" },
  'wrong.2': { who: "shrek", text: "Your nose says otherwise.", mood: "deadpan", power: 0.5, dir: "Dry glance at the evidence; stress \"nose\". Not even surprised.", stress: "nose" },

  'speech.1': { who: "shrek", text: "Okay. Fine.", mood: "weary", power: 0.6, dir: "A long-suffering exhale; stress \"Fine\". Accepting the inevitable.", stress: "Fine" },
  'speech.2': { who: "shrek", text: "Listen up, all you fairy tale whatsits! Don't get comfortable. You've officially outstayed your welcome!", mood: "determined", power: 0.8, dir: "Measured projection to the whole camp; stress \"whatsits\". A landlord laying down terms.", stress: "whatsits", anim: "point" },
  'speech.3': { who: "shrek", text: "As a matter of fact, I'm marching off to see Farquaad this very minute, and he'll be shipping every last one of you home!", mood: "determined", power: 0.8, dir: "Building to a rallying finish; stress \"home\". Accidentally becoming their champion.", stress: "home" },
  'speech.4': { who: "shrek", text: "You. You're coming with me.", mood: "grumpy", power: 0.6, dir: "Jabbing a finger at Donkey; stress \"You\". The least enthusiastic invitation ever.", stress: "You", to: "donkey", anim: "point" },
  'speech.5': { who: "donkey", text: "Now you're talking! Shrek and Donkey, two loyal pals, heading out on a wild adventure in the big city!", mood: "giddy", power: 0.9, dir: "Overjoyed and racing ahead; stress \"big city\". Narrating the poster for their buddy epic.", stress: "big city", to: "shrek" },

  'road.1': { who: "donkey", text: "Hooves on the highway, dust in the air! Sing along, Shrek! Off we go without a care!", mood: "singing", power: 0.8, dir: "Jaunty, bouncing travel tune; stress \"Off\". Roping his friend into a duet.", stress: "Off", to: "shrek", sung: true },
  'road.2': { who: "shrek", text: "What did I tell you about singing?", mood: "annoyed", power: 0.7, dir: "Clipped, stern reminder; stress \"singing\". The rule is barely a day old.", stress: "singing", to: "donkey" },
  'road.3': { who: "donkey", text: "Can I whistle, then?", mood: "hopeful", power: 0.5, dir: "Quick counteroffer; stress \"whistle\". Negotiating like a lawyer.", stress: "whistle", to: "shrek" },
  'road.4': { who: "shrek", text: "No.", mood: "deadpan", power: 0.5, dir: "Immediate and immovable; stress \"No\". Next question.", stress: "No", to: "donkey" },
  'road.5': { who: "donkey", text: "Can I hum it?", mood: "hopeful", power: 0.5, dir: "Hesitant last-ditch bid; stress \"hum\". This one he really wants.", stress: "hum", to: "shrek" },
  'road.6': { who: "shrek", text: "...Fine. Hum it.", mood: "weary", power: 0.4, dir: "A grudging pause, then surrender; stress \"Hum\". The first concession of many.", stress: "Hum", to: "donkey" },
};
