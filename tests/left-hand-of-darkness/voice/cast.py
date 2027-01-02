"""The cast: a written description and an audition passage for every voice.

Each voice is invented from its description by Qwen3-TTS VoiceDesign; none is taken from a real person.
Gethenians are cast in the middle registers, light tenors and low contraltos, because the novel
hears their voices as neither a man's nor a woman's.
"""

# Register hints that the voice designer follows reliably.
REG = {
    'm': 'Male speaker',
    'f': 'Female speaker',
    't': 'Male speaker with a light, high tenor voice and an androgynous quality',
    'c': 'Female speaker with a low, deep contralto voice and an androgynous quality',
    'k': 'Child speaker',
}
ALT = {'t': 'Young-sounding male speaker with a soft, high-pitched, androgynous voice', 'c': 'Female speaker with a husky, medium-low alto voice and a gender-neutral quality'}

# voice: (register, age, target pitch Hz, auditions, description, audition passage)
CAST = {
    'genly': ('m', 32, 115, 6, 'A young diplomat from another world. Warm, clear, resonant baritone with an educated, neutral accent. Earnest, intelligent and candid, with quiet humour and an open heart. A gifted storyteller recalling his own life, with a wide emotional range.',
              "I came here alone, with nothing but a message. You think that makes me weak? Perhaps. But listen to me. What I have to tell you matters more than either of us."),
    'estraven': ('c', 40, 165, 8, 'A proud, exiled statesman. Soft, rather resonant androgynous voice in the middle register, neither deep nor high, with a slight huskiness. Formal, precise and controlled, speaking at a natural pace, with dry irony and great feeling held in check. Refined, faintly northern British accent.',
                 "You ask plainly, so I will answer plainly. Do you trust me? No, of course not. And yet here we are, sharing the same fire."),
    'argaven': ('t', 35, 185, 5, 'A paranoid, volatile monarch. Thin, high, sharp and strident voice with cold aristocratic arrogance. Suspicious, imperious and unpredictable, speaking with clipped precision. Clipped upper-class British accent.',
                "Come closer and sit down. Who sent you to me? Everyone in this palace wants something from me. Now tell me what you want, and be brief."),
    'tibe': ('c', 50, 160, 4, 'A scheming courtier. Low, insinuating, silky voice with a faint insolence and a smile behind every word. Polished, theatrical and manipulative. Refined British accent.',
             "My dear friend, you misunderstand me entirely. I only want what is best for the kingdom. Surely you and I can come to some arrangement?"),
    'faxe': ('t', 40, 165, 5, 'A serene mystic and seer. Soft, light, rather high voice, clear and unhurried, with deep calm and gentle warmth. Simple, luminous and quietly amused.',
             "There is no hurry here. Sit with me a while. You have come a long way to ask a question, and I wonder whether you truly want the answer."),
    'ashe': ('c', 38, 185, 4, 'A gentle, devoted former partner. Soft, warm, clear voice with quiet dignity and restrained sorrow. Courteous and sincere.',
             "I waited for you by the harbour all evening. Please, take this. I ask nothing in return. Only tell me that you will be careful."),
    'obsle': ('t', 58, 140, 4, 'A heavy, shrewd old politician. Thick, full, slightly gravelly voice, blunt and forceful, shrewd and calculating.',
              "Now look here. I have spent thirty years in this business, and I know a bad bargain when I smell one. What exactly do you expect us to do about it?"),
    'yegey': ('t', 45, 175, 4, 'A dapper, wealthy politician. High, loud, slightly nasal drawl. Suave, amused and elegant, with a keen and watchful edge.',
              "Oh, come in out of the cold, my dear. Leave all that nonsense at the door. A drink? You really must tell me everything that happened."),
    'shusgis': ('t', 55, 150, 4, 'A rich, hearty, insincere official. Full, hearty, jovial voice with false bonhomie. Affable, boastful and slippery.',
                "Welcome, my friend. What an honour this is. You must stay in my house, I insist. Anything you need, anything at all, you have only to ask me."),
    'slose': ('c', 30, 195, 3, 'A frail young idealist. Muted, intense, fervent voice, earnest and burning with conviction.',
              "Don't you see what this means? Everything we have believed is about to change. We cannot wait. We must act now."),
    'gaum': ('t', 30, 160, 3, 'A handsome, charming secret agent. Smooth, velvety, seductive and mocking voice, playful on the surface and dangerous beneath.',
             "What a pleasant surprise to find you here. Come, sit beside me. I think we could be very useful to one another, don't you?"),
    'host': ('c', 55, 190, 3, 'A gossipy, kindly landlady. Plump, chatty, voluble and prying voice, bustling and warm. Broad northern English accent.',
             "Oh, you'll want to go east, dear, that's where they all are. Mind you take a warm coat. And did I tell you who was asking after you this morning?"),
    'goss': ('t', 20, 160, 3, 'A cheerful young novice. Bright, eager, friendly and open voice with an easy laugh.',
             "Come on, I'll show you the way. Isn't this place wonderful? I've lived here three years and I still get lost in the woods."),
    # tellers
    'teller': ('t', 68, 135, 4, 'An old village storyteller by the winter fire. Weathered, warm, slightly raspy voice with a lilting Irish accent. Unhurried, vivid and steeped in old legend.',
               "Long ago, before any of us were born, there stood a house at the edge of the ice. And in that house, they say, a promise was made that could never be kept."),
    'chorhawa': ('c', 65, 170, 4, 'An old fisher and storyteller of the eastern coast. Husky, weathered, medium-pitched expressive voice with a Welsh lilt, savouring a dark tale with humour and foreboding.',
                 "Now this is a tale I was told as a child, and every word of it is true. Sit closer to the fire. It begins, as such tales do, with a foolish lord."),
    'oppong': ('f', 45, 180, 4, 'A thoughtful field scientist dictating her notes. Clear, intelligent, medium-low warm mezzo voice. Observant, precise and humane, with dry wit and genuine curiosity.',
               "Day eighty-one. The snow has stopped at last. I have been watching the people of this village for weeks now, and I am only beginning to understand them."),
    'tuhulme': ('t', 60, 125, 3, 'A high priest reciting scripture. Sonorous, ceremonial, resonant voice of great authority, rapt and exalted.',
                "Hear now the teaching. All things are held in one light, and nothing that was or will be is hidden from the one who sees."),
    'myth': ('c', 70, 140, 4, 'An ancient, ageless teller of creation myths. Deep, dark, smoky and resonant voice, slow, ritual and hypnotic.',
             "Before the world was made, there was only the cold and the light. This is how the first people woke, and how the darkness came to follow them."),
    # tales
    'getheren': ('t', 25, 150, 3, 'A young outcast in an old legend. Clear, passionate, anguished voice, proud and desperate.',
                 "You have taken everything from me. My home, my name, my place at the fire. Then I will go where none of you dare follow."),
    'hode': ('c', 24, 190, 3, 'A ghostly lost companion. Thin, faint, airy and wistful voice, gentle and haunting.',
             "You came after all. Stay here with me, where the wind cannot reach us. Why would you ever want to go back?"),
    'berosty': ('t', 50, 145, 3, 'An arrogant, frightened lord. Harsh, imperious, blustering voice with fear underneath.',
                "I have paid you more than this whole valley is worth. Now answer me! I will not be kept waiting like a beggar at the door."),
    'odren': ('c', 60, 155, 3, 'An austere oracle. Still, level, grave and implacable voice, slow and certain.',
              "You have asked, and you will be answered. But know this before you pay. No answer given here has ever been taken back."),
    'herbor': ('c', 30, 185, 3, 'A loyal, anxious young companion. Soft, earnest and worried voice.',
               "I have watched over you for so long. Please, let me help. There must be something I can do to bring you peace."),
    'arek': ('t', 22, 155, 3, 'A brave, hot-headed young heir. Bright, clear, spirited voice, proud but tender at heart.',
             "This land has belonged to my family for three hundred years. Who are you to stand there? Wait. Don't go. Tell me your name."),
    'stokven': ('c', 24, 170, 3, 'A proud heir of a rival house. Low, steady, slightly husky voice, guarded and honourable.',
                "Our houses have been enemies since before we were born. But tonight the storm is worse than any feud. Come inside."),
    'young': ('t', 20, 150, 2, 'A fierce young heir. Strong, clear, determined voice, defiant and noble.',
              "I was born to this house, whatever they say. If they want to take it from me, let them come and try."),
    'meshe': ('t', 35, 150, 3, 'A serene prophet. Luminous, calm, gently resonant voice of absolute certainty.',
              "I see what lies beneath the stone, and what will come a thousand years from now. Nothing is hidden from me."),
    'poor': ('t', 45, 140, 2, 'A poor, desperate farmer. Rough, plain, rustic voice with a Welsh accent.',
             "The rains have ruined everything I planted. My children are hungry. Tell me, what am I supposed to do now?"),
    'edondurath': ('m', 55, 95, 2, 'A vast primordial giant of ice. Enormous, deep, grinding and rumbling voice, slow and terrible.',
                   "Why do you wake? Why do you move upon my body? Lie still, all of you, and sleep again in the cold."),
    'last': ('c', 22, 195, 2, 'The youngest of the first people, in an ancient myth. Clear, solemn, youthful voice.',
             "I am the last one awake. All the others have gone into the dark, and I must carry what they left behind."),
    'tree': ('c', 60, 135, 2, 'An ancient talking tree. Deep, woody, slow and murmuring voice, sly and secretive.',
             "Count my leaves if you can, little one. I have stood here longer than your grandparents, and I keep my own secrets."),
    # others
    'inspector': ('t', 45, 155, 3, 'A fussy bureaucrat. Crisp, clipped, officious and nasal voice, bored and exacting.',
                  "Your documents are incomplete. Fill in this form and wait over there. Next, please. I haven't got all day."),
    'asra': ('t', 50, 135, 3, 'A gentle, dying carpenter in a prison camp. Soft, dull, faint and kindly voice, simple and tired.',
             "Sit here beside me a while, friend. I used to build houses, you know. Tell me something about the place you come from."),
    'sorve': ('t', 18, 165, 3, 'A serious adolescent. Quiet, young, earnest voice with fierce feeling under restraint.',
              "They say terrible things about my family in the city. I don't believe them. Will you tell me what really happened?"),
    'esvans': ('t', 78, 130, 3, 'A very old, hard lord of a mountain house. Aged, cracked, stern and unyielding voice.',
               "So you are the one who crossed the ice. Come closer. My eyes are not what they were. Now tell me why you are here."),
    'herald': ('t', 40, 150, 2, 'A royal herald reading a proclamation. Ringing, formal, projected voice.',
               "Hear the decree of the king. From this day forward, let it be known in every town and village of the realm."),
    'guard': ('t', 35, 140, 2, 'A bored prison guard. Gruff, flat, rough voice.',
              "Move along, all of you. Keep in line and keep quiet. You'll eat when you're told to eat."),
    'heohhew': ('f', 40, 210, 2, 'A capable starship officer and old friend. Clear, warm, distinctly feminine voice, composed and affectionate.',
                "We have your signal and we are coming down. It has been such a long time. I can hardly believe it's really you."),
    'child': ('k', 9, 270, 2, 'A curious young child of about nine. High, bright, innocent voice.',
              "Did you really come from up there? What's it like? Can I come and see your ship one day?"),
    'stabile': ('f', 60, 175, 2, 'A wise elder stateswoman of a galactic union. Calm, measured, gracious voice.',
                "Greetings. We have received your message with great interest. Ask what you wish, and I will answer as well as I can."),
    'nim': ('m', 35, 120, 2, 'A fellow field researcher. Easy, friendly, collegial male voice.',
            "Good to hear from you. Things are strange on this side of the mountains. Have you noticed anything like it?"),
    'mavriva': ('t', 70, 130, 2, 'An old fur trapper. Gruff, gravelly, weathered voice with a Scottish accent.',
                "Keep your eyes on the ridge, and mind the wind. I've hunted this country fifty winters, and it still bites."),
    'sarf': ('c', 40, 160, 2, 'A secret police interrogator. Flat, cold, precise and emotionless voice.',
             "You will answer the questions put to you. We already know a great deal. It would be simpler for you to cooperate."),
    'healer': ('c', 30, 185, 2, 'A gentle young physician. Soft, soothing, patient voice.',
               "Lie still now. You have been very ill, and you need rest. There is time enough for questions tomorrow."),
    'driver': ('t', 50, 145, 2, 'A cheerful mountain truck driver. Easygoing, gravelly, talkative voice.',
               "Hold on tight through this next bend. See that peak up there? On a clear day you can see right across the country."),
    'cook2': ('c', 55, 185, 2, 'A hearty village cook. Loud, warm, bustling and generous voice with an Irish accent.',
              "Come in, come in out of that cold! Sit yourselves down by the stove. You must be starving, the pair of you."),
    # smaller parts share these
    'x_rough': ('t', 45, 140, 2, 'A rough working person. Coarse, forceful, earthy voice.',
                "Get a move on! We haven't got all night. Take hold of that rope and pull when I tell you."),
    'x_plain': ('c', 40, 180, 2, 'An ordinary villager. Plain, friendly, down-to-earth voice.',
                "That's how we do things around here. Everyone lends a hand when the harvest comes in. You're welcome to join us."),
    'x_hard': ('t', 50, 130, 2, 'A hard, weathered labourer. Low, hoarse, tired voice.',
               "It's been a long winter, and it'll be longer yet. Keep your head down and you might just get through it."),
    'x_mild': ('t', 30, 160, 2, 'A mild, soft-spoken person. Gentle, hesitant, unassuming voice.',
               "I didn't expect anyone tonight. Is something wrong? Come inside, quickly, before somebody sees you."),
    'x_stern': ('c', 45, 165, 2, 'A stern official. Firm, clipped, commanding voice.',
                "That is quite enough. The order stands, and I intend to carry it out. You will do as you are told."),
    'x_bright': ('c', 28, 205, 2, 'A lively, quick-witted person. Bright, brisk, clear voice.',
                 "Oh, is that what they told you? I wouldn't believe half of it. Here, let me show you how it's really done."),
    'x_old': ('t', 72, 135, 2, 'An elderly person. Aged, thin, slightly wavering but dignified voice.',
              "I have seen many winters come and go in this house. Sit down, and let me look at you properly."),
    'x_grand': ('c', 70, 165, 2, 'An elderly head of a household. Low, aged, husky and measured voice.',
                "In my day we kept to the old ways, and we were none the worse for it. Remember that, whatever else you learn."),
    'x_polite': ('t', 40, 165, 2, 'A polished courtier and politician. Smooth, urbane, well-bred voice.',
                 "How very good of you to join us. I trust your journey was comfortable? There is so much we should discuss."),
    'x_clerk': ('c', 35, 195, 2, 'A brisk functionary. Neat, neutral, efficient voice.',
                "Please follow me. Everything has been arranged for your arrival, and you will find your rooms ready."),
}

# Smaller parts and the voice each borrows. No two parts heard in one chapter share a voice.
SHARE = {
    'crowd': 'x_rough', 'mason': 'x_hard', 'hearthman': 'x_rough', 'hearthman2': 'x_stern', 'traveller': 'x_hard', 'aide': 'x_polite',
    'doctor': 'x_stern', 'cook': 'x_grand', 'captain': 'x_stern', 'physician': 'x_old', 'mate': 'x_plain',
    'villager': 'x_plain', 'villager2': 'x_rough', 'elder3': 'x_grand', 'clerk': 'x_clerk', 'radio': 'x_polite',
    'warder': 'x_rough', 'oldsorve': 'x_old', 'raider': 'x_hard', 'mersen': 'x_polite', 'worker': 'x_bright',
    'alshel': 'x_polite', 'yemenbey': 'x_old', 'kaharosile': 'x_stern', 'prisoner': 'x_mild', 'prisoner2': 'x_hard', 'examiner': 'x_clerk',
    'shape': 'x_hard', 'shape2': 'x_bright', 'shape3': 'x_mild', 'haharath': 'x_plain', 'dead': 'x_grand',
    'thessicher': 'x_mild', 'trader': 'x_plain',
}


def voice_of(who): return who if who in CAST else SHARE[who]


TAIL = ' Professional voice actor with natural, expressive delivery at a normal speaking volume. Clean, dry, close-miked studio recording.'


def design(v, k=0):
    reg, age, _, _, desc, _ = CAST[v]
    hint = REG[reg]
    if reg in 'tc' and k % 2 == 1: hint = ALT[reg]
    return f'{hint}, about {age} years old. {desc}{TAIL}'
