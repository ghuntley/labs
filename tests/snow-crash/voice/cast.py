"""The voice cast. Every voice is invented from a written description with
Qwen3-TTS VoiceDesign (the Guide's with VoxCPM2); none is cloned from a real person.

name: (gender, age, description, audition line, manner)
`manner` is the character's default delivery, added to plainer lines.
"""

# Audition lines shared by smaller parts.
TALK = "I got here a little early this morning, so I had time to look around. What did I find? Honestly, more than I expected. Most of these people just want a straight answer."
WORK = "Here's how this works. You give me the paperwork, I check the list, and then we see where we stand. Is that going to be a problem? Good. I didn't think so."
WARM = "Oh, come on in, don't stand out there in the cold. Have you eaten anything today? I thought not. Sit yourself down and tell me all about it."
TOUGH = "Look, I'm only going to say this once. You stay on your side of the line, and nobody gets hurt. You understand me? Because I'd hate to have to explain it again."
SALES = "Now this, my friend, is the deal of a lifetime. You think I'm kidding? Ask anybody on this street. They'll tell you I never steer a customer wrong."
NERVE = "I'm sorry, I really didn't mean to keep you waiting. Is everything all right? It's just that nobody told me you were coming, and things have been a little hectic today."
TEEN = "Yeah, I saw the whole thing from across the parking lot. Dude totally wiped out. Was he okay? I guess. Anyway, I gotta get going before my mom freaks out."
DREAM = "Isn't it peaceful here? Everyone is so kind to each other. You don't have to worry about anything anymore. Just stay with us a while, and you'll see."

CAST = {
    # ---------------------------------------------------------------- leads
    'Narrator': ('m', 45, "A 45-year-old American man, a charismatic audiobook narrator with a rich, warm baritone and a hint of grit. Witty, sardonic and vivid, savoring the absurdity of what he describes, with lively pacing and crisp diction.",
                 "The city never really sleeps out here. It just changes shifts. And who runs the place after midnight? Good question. Mostly it's the people who own the neon, and the people crazy enough to drive under it.", 'wry, vivid storyteller'),
    'Hiro': ('m', 30, "A 30-year-old American man from Los Angeles with a smooth, medium-low voice and a touch of huskiness. Cool, quick-witted, ironic and self-assured, a brilliant but broke hacker who talks fast and lands every joke.",
             "Thirty minutes or it's free. Six months on the job, and I've never once gone past twenty-one. Do I look worried? Okay, maybe a little. But trust me, I've gotten out of worse spots than this.", 'cool and quick-witted'),
    'Y.T.': ('f', 15, "A fifteen-year-old American girl with a youthful, confident, medium-low voice. Laid-back, matter-of-fact, sarcastic teenager.",
             "So I was skating home after school yesterday, and this guy in a van tries to cut me off. Like, seriously? I've done this route a hundred times. I just went right around him and kept going. Anyway, where's the package?", 'brash and quick'),
    'Librarian': ('m', 55, "An older gentleman in his sixties with a warm, mature baritone. A courteous, precise, bookish librarian, helpful and gently enthusiastic.",
                  "Certainly, sir. I've located several references on that subject. Would you like a brief summary? The earliest accounts are fragmentary, I'm afraid, but the later ones are remarkably detailed. Where shall we begin?", 'courteous and helpful'),
    'Fisheye': ('m', 45, "A 45-year-old man from New Jersey with a gruff, slightly raspy, medium-low voice and a Jersey accent. Relaxed, blunt and dry.",
                "I got here a little early this morning, so I had time to look around. Most of the people I talked to seemed pretty reasonable. You do the job, you get paid. That's how it works. You want a coffee or what?", 'blunt and streetwise'),
    'Raven': ('m', 35, "A man in his thirties with a very deep, low-pitched bass voice and a slight foreign accent, speaking calmly and coldly.",
              "Most people around here know better than to get in my way. Do you know why? I don't make threats. I just tell you what is going to happen. And then, sooner or later, it happens.", 'calm, low and unhurried'),
    'Juanita': ('f', 32, "A 32-year-old Mexican American woman from California with a warm, rich alto voice. Intelligent, poised, perceptive and quietly intense, with dry wit and emotional depth.",
                "You never did understand what I was trying to tell you. But that's all right. Sit down and listen for a minute, would you? Because this matters, and I don't have much time to explain it.", 'poised and perceptive'),
    'Ng': ('m', 55, "A 55-year-old Vietnamese man speaking impeccable, cultured English with a light Vietnamese accent. Smooth, refined, languid and unflappable, with a dry, precise, slightly nasal voice and an unhurried pace.",
           "I assure you, every contingency has been anticipated. You find my equipment unusual? Perhaps. But it is considerably more capable than it appears. Now, shall we discuss the matter at hand?", 'languid and precise'),
    'Enzo': ('m', 68, "A distinguished 68-year-old Italian American patriarch with a soft, warm, slightly gravelly voice. Gracious, dignified, avuncular and quietly commanding, a man whose gentleness carries real authority.",
             "Please, sit down and have something to eat. You've come a long way. In my family, we believe that respect is the most important thing a person can offer. Don't you agree? Of course you do.", 'gracious and measured'),
    'Rife': ('m', 60, "A 60-year-old Texan media tycoon with a big, booming, folksy voice and a thick Texas twang. Blustery, sardonic, self-satisfied and charming in a bullying way, like an old football player turned billionaire.",
             "Well now, son, let me tell you how we do business down in Texas. You find yourself some good people, and you keep 'em close. What, you think I got all this by accident? Hell, I worked for every inch of it.", 'folksy and sardonic'),
    # ---------------------------------------------------------------- supporting
    'Squeaky': ('m', 42, "A 42-year-old American security chief with a firm, steady baritone. Calm, mature and exaggeratedly polite, like a high school football coach or a career military man, brisk and no-nonsense.",
                "Sir, I'm going to need you to come with me for a minute. Nothing to worry about. We just have a situation, and I think you might be able to shed some light on it. Shall we?", 'calm, polite and no-nonsense'),
    'Da5id': ('m', 32, "A man in his early thirties from Brooklyn with a bright, confident voice. Charismatic, breezy and self-assured.",
              "Look who finally showed up. Grab a seat, grab a drink. You won't believe what happened last night. Actually, you know what? You probably will. I told you it would happen, didn't I?", 'breezy and cocky'),
    'Eliot': ('m', 35, "A 35-year-old boat skipper from South Central Los Angeles with a relaxed, slightly high, wiry voice and a casual LA cadence. Practical, wary and street-smart, trying to sound cooler than he feels.",
              "We keep the lights off and stay close to the channel. You see anything move out there, you let me know first. I've run these waters a long time, man, and I don't plan on stopping tonight.", 'wary and practical'),
    'Mom': ('f', 45, "A middle-aged mother in her fifties with a mature, lower-pitched, slightly worn voice. Tired, sensible and caring.",
            "I just want to know where you've been all evening. Is that so much to ask? Sit down, have some dinner. I had a long day at the office too, you know. Then we can talk about it.", 'tired but caring'),
    'Fido': ('m', 22, "A young man voicing the inner thoughts of a loyal, eager dog. Warm, bright, simple and heartfelt, earnest and excitable, full of devotion.",
             "This is my yard. I keep it safe. The nice girl comes to see me, and that is the best thing. Is she coming today? I hope she comes today. I will wait right here.", 'eager and earnest'),
    'Chuck': ('m', 52, "A 52-year-old washed-up Alaskan ex-politician with a hoarse, rumpled, boozy voice. Jittery, self-pitying and rambling, a broken man living rough.",
              "You know, I used to run this whole territory. Had an office and everything. A real desk! And now look at me. You got anything to drink? No? Figures. Nobody ever does.", 'jittery and rambling'),
    'Lagos': ('m', 48, "A 50-year-old man with a thin, slightly raspy, mature voice. Intense, quick and obsessive, but controlled.",
              "Listen to me very carefully. Everything I've been telling you is connected. Don't you see it? The pattern has been there for thousands of years, and we are running out of time.", 'intense and rapid'),
    'MetaCop 2': ('m', 28, "A 28-year-old American rent-a-cop with a cocky, sneering, slightly nasal voice. Mocking, smug and juvenile.",
                  "Well, well, look what we got here. You think you're pretty fast, huh? That's cute. Go ahead, try it again. I got all night, and I'm getting paid by the hour.", 'sneering'),
    'Jason': ('m', 27, "A 27-year-old ambitious young American franchise manager with a tight, eager, slightly nasal tenor. Smug, self-important and anxious to impress.",
              "I run the most profitable franchise in the whole district. Did you know that? Top five percent, three quarters running. People notice that kind of thing. Important people.", 'smug and eager'),
    'Falabala': ('f', 34, "A 34-year-old American woman in a blissful trance, with a soft, airy, dreamy voice. Serene, vacant and gently smiling, speaking slowly.",
                 "Oh, it's so wonderful here. Everyone is so happy. I used to worry about so many things, but I can't really remember them now. You should stay with us for a while.", 'dreamy and blissful'),
    'Interrogator': ('m', 40, "An unnaturally calm, smooth, liquid male computer voice. Perfectly even, impartial and emotionless, with no inflection.",
                     "Please answer each question clearly and without delay. This session will continue until all responses have been recorded. Do you understand these instructions? We will now begin.", 'flat and emotionless'),
    # ---------------------------------------------------------------- smaller parts
    'MetaCop': ('m', 38, "A 38-year-old American private security officer with a stiff, clipped, officious voice. Humorless and by-the-book.", WORK, 'stiff and officious'),
    'Swordsman': ('m', 35, "A 35-year-old Japanese businessman speaking precise, formal English with a Japanese accent. Cold, haughty and proud, with a hard, controlled voice.",
                  "I have studied this art for many years. Do you understand what it is that you carry? I do not think so. Perhaps it is time someone showed you.", 'cold and formal'),
    'Sushi K': ('m', 25, "A 25-year-old man from Japan with a clear tenor voice and a Japanese accent, cheerful and enthusiastic.",
                "Hello everybody, thank you for coming tonight. I am very happy to be here. Are you ready for the show? We have prepared something special for all of you.", 'exuberant'),
    'Caruso': ('m', 60, "A 60-year-old Italian American neighborhood boss with a warm, gravelly, fatherly voice and a New York accent. Jovial on the surface, hard underneath.",
               "Come here, kid, sit down. You want some advice from an old man? Family comes first. Always. You take care of your own people, and your own people take care of you.", 'fatherly'),
    'Priest': ('m', 45, "A 45-year-old bearded cult leader with a soothing, oily, overly reasonable voice. Soft-spoken, coaxing and unsettling.",
               "I understand. I know how this looks. But there's really no need to be afraid, is there? Why don't you come inside and rest with us for a little while?", 'oily and soothing'),
    'Clem': ('m', 35, "A 35-year-old American army major with an ordinary, straightforward, even voice. Businesslike and unflappable.", WORK, 'businesslike'),
    'Usher': ('f', 20, "A 20-year-old American woman with a thin, airy, vacant voice. Dreamy, dazed and faintly sad, speaking slowly.", DREAM, 'dazed and dreamy'),
    'Dealer': ('m', 42, "A wiry 42-year-old street dealer with a scratchy, cigarette-roughened voice. Cocky, sneering and twitchy.", SALES, 'cocky hustler'),
    'Brawler': ('m', 38, "A big, heavy 38-year-old American redneck with a thick, slow, deep voice. Elaborately, falsely polite, with menace underneath.",
                "Well now, I'm awful sorry to disturb you, friend. Me and my buddies were just wondering about something. You wouldn't mind helping us out for a second, would you?", 'falsely polite'),
    'Proconsul': ('m', 55, "A crusty 55-year-old Chinese American official with a sharp, harried, gravelly voice. Impatient, fussy and overworked.", WORK, 'harried and impatient'),
    'Livio': ('m', 40, "A heavyset middle-aged man with an Italian American accent, gruff, low male voice.", TALK, 'gruff and excitable'),
    'Vic': ('m', 45, "A 45-year-old American sniper with a low, quiet, flat voice. Reticent, terse and utterly calm.",
            "Wind's picking up from the west. Give it a minute. You see that ridge over there? That's where I'd be. Keep your head down and let me work.", 'terse and quiet'),
    'Guide': ('m', 12, "A little boy, ten years old, child voice",
              "Come this way, mister. I know the path through the boats. If you stay close to me, we will get there before it gets dark.", 'earnest and cautious'),
    'Roadkill': ('m', 16, "A sixteen-year-old American teenage boy with a youthful, cracking voice. Laid-back, cocky skater dude.", TEEN, 'laid-back'),
    'Vitaly': ('m', 24, "A 24-year-old Ukrainian rock musician speaking English with a light Eastern European accent. Sleepy, drawling, deadpan and cool.",
               "Yeah, we play tonight. Or tomorrow. I don't know, man, what time is it? Wake me up when the van gets here. And bring my guitar.", 'sleepy and deadpan'),
    'Babbler': ('m', 35, "A 35-year-old man in a trance with a hollow, droning, placid voice, murmuring steadily.", DREAM, 'droning in a trance'),
    'Lagerquist': ('m', 35, "A 35-year-old American motorcycle salesman with a loud, eager, overly friendly voice. Pushy and a little awkward.", SALES, 'eager salesman'),
    'Marietta': ('f', 52, "A prim 52-year-old American office manager with a clipped, nasal, condescending voice. Bureaucratic and passive-aggressive.",
                 "As I explained in my previous memorandum, all staff are expected to comply fully with the new procedures. Is there something about that you find unclear?", 'prim and condescending'),
    'Fed': ('m', 45, "A stern 45-year-old American federal agent with a low, controlled, humorless voice.", WORK, 'stern and controlled'),
    'Ritchie': ('m', 60, "A 60-year-old American politician with a polished, bland, slightly pompous baritone. Eager to please and a little deflated.",
                "It's wonderful to be here with all of you today. Truly wonderful. I've just come from a very productive meeting, and I think we can all be proud of what we've accomplished.", 'bland politician'),
    'Lieutenant': ('m', 40, "A loyal 40-year-old Italian American mafia lieutenant with a measured, respectful, low voice.", TALK, 'respectful and measured'),
    'Manager': ('m', 40, "A 40-year-old harried franchise manager from the Caucasus, speaking English with an Eastern European accent. Flustered, nervous, heavy voice.", NERVE, 'flustered'),
    'Cowboy': ('m', 50, "A 50-year-old Western cowboy with a deep, lazy, slow drawl.", "Well, shoot, folks, I'm afraid we're all booked up for the night. You might try that place down the road a piece. Or you could just turn around and head on home.", 'lazy drawl'),
    'T-Bone': ('m', 25, "A 25-year-old young man from Los Angeles with a tough, strained, indignant voice.", TOUGH, 'indignant'),
    'Crip': ('m', 32, "A 32-year-old Los Angeles gang leader with a cold, low, deliberate, hard-edged voice.", TOUGH, 'cold and hard'),
    'YoMa': ('m', 19, "A 19-year-old young Italian American man with a brash, cocky, self-important voice.", TEEN, 'brash'),
    'Nun': ('f', 62, "An elderly woman in her late sixties with a mature, low, gentle and compassionate voice.", "Come in and sit down, my dear. You've had a long day, I can tell. Let me bring you something warm to drink. There's no need to hurry now.", 'gentle'),
    'UKOD': ('m', 60, "A heavyset older man with a deep, gravelly bass voice, gruff and amused.",
             "Now that's the funniest thing I've heard all week. You've got nerve, I'll give you that. So tell me, what brings you all the way down to my little corner of the world?", 'gruff and amused'),
    'Fed 2': ('m', 40, "A bored 40-year-old American customs guard with a dull, curt, bureaucratic voice.", WORK, 'bored and curt'),
    'Lee': ('m', 70, "A dignified 70-year-old Chinese elder statesman speaking fluent English with almost no accent. Soft, wise, measured and shrewd.",
            "Gentlemen, please. There is no need for raised voices. We all want the same thing here, I believe. So let us consider the situation calmly, and decide what is to be done.", 'wise and measured'),
    'Tony': ('m', 45, "A bulky 45-year-old African American security chief with a deep, hard, clipped voice. Polite but immovable.", WORK, 'hard and clipped'),
    'Pilot': ('m', 45, "A 45-year-old Russian helicopter pilot speaking English with a Russian accent. Deep, steady, stoic voice.", TALK, 'stoic'),
    'Ky': ('m', 32, "A 32-year-old surveillance technician with a quick, alert, focused voice. Crisp and professional.", TALK, 'alert and focused'),
    'Recruiter': ('m', 35, "A slick 35-year-old fast-talking salesman with a smooth, ingratiating voice.", SALES, 'slick'),
    'Clerk': ('m', 40, "A 40-year-old Central Asian motel manager speaking English with a heavy accent. Gruff, blunt, indifferent.", WORK, 'gruff'),
    'Screenwriter': ('m', 35, "A 35-year-old Hollywood screenwriter with an animated, exasperated, slightly whiny voice.", TALK, 'exasperated'),
    'Producer': ('m', 55, "A 55-year-old Hollywood producer with a deep, smug, ponderous voice.", TALK, 'smug'),
    'Security': ('f', 30, "A cheerful, polished, automated female announcer voice, bright and perfectly enunciated.",
                 "Welcome, valued guest. Please proceed to the main entrance and have your identification ready. We hope you enjoy your visit, and thank you for choosing us.", 'cheerful announcer'),
    'Reporter': ('m', 40, "A 40-year-old American television reporter with a polished, resonant broadcast voice.", TALK, 'broadcast polish'),
    'Handler': ('m', 35, "A 35-year-old Japanese aide speaking English with a Japanese accent, in a rapid, hushed, hissing voice.", NERVE, 'rapid and hushed'),
    'Guard': ('m', 40, "A burly 40-year-old Italian American gate guard with a deep, bored, dismissive voice.", WORK, 'dismissive'),
    'Dispatch': ('f', 28, "A brisk, efficient 28-year-old female dispatcher with a quick, businesslike voice.", WORK, 'brisk'),
    'Techie': ('m', 30, "A 30-year-old computer technician with a placid, smooth, liquid voice. Calm and detached.", TALK, 'placid'),
    'Butler': ('m', 30, "A sleepy 30-year-old Central American attendant speaking English with a Spanish accent. Groggy and obliging.", NERVE, 'groggy and obliging'),
    'Worshipper': ('f', 40, "A 40-year-old woman murmuring in fervent prayer, with a wavering, breathy voice.", DREAM, 'fervent murmuring'),
    'Thorpe': ('m', 50, "A 50-year-old small-town preacher with a harsh, strained, impatient voice.", TOUGH, 'harsh and impatient'),
    'Proctor': ('f', 40, "A cold, harsh 40-year-old female government proctor with a hard, clipped voice.", WORK, 'cold and harsh'),
    'Client': ('m', 45, "A careful 45-year-old man with a trace of a Texan accent. Measured, probing and guarded.", WORK, 'guarded and probing'),
    'Bonnie': ('f', 22, "A relentlessly perky 22-year-old American woman with a bright, bubbly, high voice.", WARM, 'relentlessly perky'),
    'Steward': ('f', 30, "A 30-year-old Chinese waitress speaking English with a Chinese accent. Quick, polite and urgent.", NERVE, 'urgent and polite'),
    'Bruce Lee': ('m', 35, "A man in his thirties with a rough, swaggering, jovial baritone voice.", SALES, 'boisterous'),
    'Waiter': ('m', 30, "A timid 30-year-old waiter with a soft, nervous, tentative voice.", NERVE, 'timid'),
    'Eunice': ('f', 45, "A warm 45-year-old Filipino woman speaking English with a Filipino accent. Kind and hospitable.", WARM, 'warm and hospitable'),
    'Old man': ('m', 75, "A cranky 75-year-old Filipino man speaking English with a Filipino accent. Creaky, blunt and irritable.", TALK, 'cranky'),
    'Clerk 2': ('m', 30, "A deferential 30-year-old hotel receptionist with an eager, overly respectful voice.", NERVE, 'deferential'),
    'Receptionist': ('f', 30, "A polished 30-year-old corporate receptionist with a crisp, courteous voice.", WORK, 'crisp and courteous'),
    'Frost': ('m', 50, "A gaunt 50-year-old American engineer with a thin, dry, fussy voice and a faint Texas accent.", TALK, 'fussy and dry'),
    'Kourier': ('m', 16, "A sixteen-year-old American teenage boy with a flat, unimpressed, deadpan voice.", TEEN, 'deadpan'),
    'Radio': ('m', 50, "A 50-year-old Russian officer barking orders in English with a Russian accent. Stern and commanding.", TOUGH, 'barking orders'),
}


def role(line):
    """Which cast member speaks a line."""
    w, ch = line['who'], line['ch']
    if w == 'Card': return 'Narrator'
    if w == 'Stranger': return 'Raven'
    if w == 'Voice': return 'Interrogator' if ch == 38 else 'Babbler'
    if w == 'Pirate': return 'Babbler'
    if w == 'Falabala' and ch == 23: return 'Babbler'
    if w == 'Clerk' and ch == 54: return 'Clerk 2'
    return w
