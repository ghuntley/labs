"""The voice cast. Every voice is an original synthetic voice, shaped to the
description below. None imitates an actor.

R(sex, age, pitch Hz, accent, weight, description, audition line, traits, pace)
weight: 3 lead, 2 supporting, 1 minor. accent: scot, eng, med, us.
traits: what the listener should prefer (see TRAITS in choose.py).
"""


def R(sex, age, f0, acc, w, desc, say, traits='', pace=1.0):
    return dict(sex=sex, age=age, f0=f0, acc=acc, w=w, desc=desc, say=say, traits=traits.split(), pace=pace)


SCOT = 'a strong, natural working-class Scottish accent from Edinburgh'

CAST = {
    'renton': R('m', 25, 122, 'scot', 3, f"A lean, clever 25-year-old Scottish man with {SCOT}. A clear, dry, slightly reedy medium-pitched voice. Quick-witted, sardonic and articulate, with a cynical half-smile in every sentence.",
                "Right, so here's the plan. We walk in, we ask nicely, and then we leave before anybody works out what happened. What could possibly go wrong?", 'young expr hum fast', 1.08),
    'spud': R('m', 25, 140, 'scot', 3, f"A gentle, sweet-natured 25-year-old Scottish man with {SCOT}. A soft, light, slightly breathy and loose tenor voice. Eager to please, rambling and a little nervous, warm and harmless.",
              "Oh aye, I was just round the corner, you know, having a wee look about, and I thought, why not pop in and say hello? Is that all right?", 'young soft vuln warm', 1.02),
    'sickboy': R('m', 25, 112, 'scot', 3, f"A vain, handsome 25-year-old Scottish man with {SCOT}. A smooth, silky, self-satisfied baritone. Preening and condescending, savouring the sound of his own voice like a film star.",
                 "You see, that is precisely your problem. No vision. No style. Now, if you'd listened to me in the first place, we'd all be sitting somewhere far nicer.", 'young dom hum', 1.0),
    'begbie': R('m', 27, 128, 'scot', 3, f"A hard, volatile 27-year-old Scottish hard man with a thick, harsh working-class Scottish accent. A tight, rasping, aggressive voice, clipped and menacing, always one word away from exploding.",
                "I'm telling you now, and I'm only saying it once. Nobody walks into my pub and talks to me like that. Do you understand me?", 'harsh rough dom tense', 1.05),
    'tommy': R('m', 25, 108, 'scot', 3, f"An open, decent, athletic 25-year-old Scottish man with {SCOT}. A warm, honest, rounded baritone. Friendly, earnest and straightforward, the nicest lad in the group.",
               "Come on, it'll do us all good. A bit of fresh air, a walk up the hill. When was the last time any of us actually went outside?", 'young warm full', 1.0),
    'swanney': R('m', 38, 118, 'scot', 2, f"A seedy, theatrical 38-year-old Scottish man with {SCOT}. An oily, languid, slightly husky voice with mock-genteel airs. Insincere hospitality and sly amusement.",
                 "Well, well. Look who's come back to see me. Do come in, make yourself comfortable. I always knew you'd miss the old place.", 'hum expr', 0.96),
    'allison': R('f', 24, 205, 'scot', 2, f"A tired 24-year-old Scottish woman with {SCOT}. A husky, worn, slightly flat voice. Guarded and weary, with feeling kept under the surface.",
                 "I've been sitting here since this morning waiting for somebody to show up. Is there any tea left, or did you lot drink it all again?", 'young tired', 0.97),
    'mikey': R('m', 32, 150, 'scot', 2, f"A wheedling, shifty 32-year-old Scottish man with {SCOT}. A thin, nasal, whiny tenor voice. Ingratiating and slippery, always trying to talk you into something.",
               "Now hold on a minute, just hear me out. Have I ever let you down? Don't answer that. This time it's the real thing, I promise you.", 'nasal thin', 1.03),
    'gav': R('m', 26, 132, 'scot', 2, f"An ordinary 26-year-old Scottish shop assistant with {SCOT}. A plain, chatty, slightly nasal medium voice. Gossipy, down to earth and a bit blunt.",
             "Did you not hear? Everybody down the pub's been talking about it for weeks. I thought somebody would've told you by now.", 'young nasal', 1.05),
    'lizzy': R('f', 24, 225, 'scot', 2, f"A sharp, fiery 24-year-old Scottish woman with {SCOT}. A bright, cutting, forceful voice. Quick-tempered, confident and not to be messed with.",
               "Don't you dare look at me like that. You know exactly what you did. I've had it up to here with your excuses, honestly.", 'young harsh expr', 1.05),
    'gail': R('f', 24, 240, 'scot', 2, f"A lively, sensible 24-year-old Scottish woman with {SCOT}. A clear, light, higher-pitched voice. Exasperated but fond, practical and warm.",
              "I told you seven o'clock, and look at the state of you. Come on, get yourself sorted. My mum's made a lovely dinner for us.", 'young warm', 1.03),
    'mum': R('f', 54, 195, 'scot', 2, f"A worried, loving 54-year-old Scottish mother with {SCOT}. A warm, soft, slightly strained middle-aged voice. Anxious, caring and quietly firm.",
             "Sit yourself down, son, and have something to eat. You look exhausted. Your dad and I only want what's best for you, you know that.", 'old warm vuln', 0.97),
    'dad': R('m', 56, 100, 'scot', 2, f"A gruff 56-year-old Scottish father with {SCOT}. A low, gravelly, blunt working man's voice. Stern and short on words, with love buried underneath.",
             "In my day you got up in the morning and you went to work. That's all there was to it. Now sit down and listen to your mother.", 'old rough dom', 0.97),
    'mrsmurphy': R('f', 55, 180, 'scot', 1, f"A worn, sorrowful 55-year-old Scottish mother with {SCOT}. A quiet, low, tired voice. Dignified grief and disappointment.",
                   "I always hoped he'd find his feet one day. He was such a good boy when he was wee. I don't know what else I can say.", 'old tired sad', 0.94),
    'mrshouston': R('f', 52, 215, 'scot', 1, f"A prim, house-proud 52-year-old Scottish mother with {SCOT}. A brisk, fussy, slightly sharp voice. Polite on the surface and easily scandalised.",
                    "Oh, you're up at last. I've kept some breakfast warm for you. Mind the carpet, dear, I've only just had it cleaned.", 'old expr', 1.02),
    'mrhouston': R('m', 55, 115, 'scot', 1, f"A bluff, hearty 55-year-old Scottish father with {SCOT}. A full, booming, jovial voice. Cheerful and a bit overbearing.",
                   "There he is! Come away in and grab a chair. Nothing like a proper breakfast to set you up for the day, eh?", 'old full', 1.0),
    'panel1': R('m', 56, 108, 'scot', 1, "A fussy 56-year-old Scottish chairman with a polite, educated Edinburgh accent. A dry, measured, precise baritone. Formal and particular.",
                "Thank you for coming in. I've been looking over your application, and there are one or two points I'd like you to clarify for us.", 'old auth flat', 0.98),
    'panel2': R('m', 33, 128, 'scot', 1, "A dry 33-year-old Scottish personnel officer with a mild Edinburgh accent. A light, precise, slightly clipped voice. Sceptical and a little awkward.",
                "So, tell us a bit about yourself. What is it that attracts you to this particular position? Take your time.", 'flat', 1.0),
    'panel3': R('f', 42, 200, 'scot', 1, "A crisp, professional 42-year-old Scottish manager with an educated Edinburgh accent. A cool, clear, efficient voice. Polite but unimpressed.",
                "And could you explain this gap in your employment history? We do like to have a complete picture of every candidate.", 'auth', 1.0),
    'sheriff': R('m', 62, 102, 'scot', 1, "A grave 62-year-old Scottish judge with a refined, patrician Edinburgh accent. A deep, sonorous, authoritative voice. Severe, deliberate and unhurried.",
                 "This court has heard every excuse imaginable. I am not persuaded by yours. You will listen carefully to what I have to say.", 'old auth full', 0.93),
    'doctor': R('m', 44, 115, 'scot', 1, "A calm 44-year-old Scottish doctor with a soft, educated Edinburgh accent. An even, gentle, clinical voice. Patient, careful and professional.",
                "Please, take a seat. Before we go any further, there are a few routine questions I need to ask you. Is that all right?", 'calm', 0.98),
    'host': R('m', 45, 135, 'scot', 1, "A cheesy 45-year-old Scottish television game-show host with a polished Scottish accent. A big, bright, booming announcer's voice. Relentlessly upbeat and theatrical.",
              "Welcome back to the show, everybody! Have we got a treat for you tonight. Are our contestants ready? Then let's play!", 'expr hum full', 1.05),
    'caller': R('m', 55, 120, 'scot', 1, f"A 55-year-old Scottish bingo caller with {SCOT}. A practised, sing-song, slightly hoarse voice. Rhythmic, cheerful and routine.",
                "Eyes down, everybody, for a full house. Here we go now. Two and four, twenty-four. All the sixes, sixty-six.", 'old', 1.0),
    'boss': R('m', 42, 118, 'eng', 1, "A brash 42-year-old London estate agent with an Essex and East London accent. A loud, fast, confident salesman's voice. Flashy, cheerful and pushy.",
              "Lovely stuff, mate. Shift that one by Friday and there's a bonus in it for you. Now get on the phone and make me some money.", 'dom fast', 1.08),
    'andreas': R('m', 38, 112, 'med', 1, "A 38-year-old Greek man speaking English with a noticeable Mediterranean Greek accent. A smooth, low, guarded voice. Polite, watchful and businesslike.",
                 "Good, you are here. These are your friends, yes? Please, follow me. He is waiting for you upstairs, and he does not like to wait.", 'calm', 0.97),
    'buyer': R('m', 45, 100, 'eng', 1, "An unflappable 45-year-old English businessman with a refined London accent. A low, quiet, silky and utterly composed voice. Cool, amused and in complete control.",
               "Gentlemen, please. There's no need for any excitement. I'm sure we can arrive at a figure that everyone finds acceptable.", 'calm dom', 0.95),
    'man': R('m', 34, 118, 'scot', 1, f"An ordinary 34-year-old Scottish man with {SCOT}. A plain, everyday medium baritone. Casual and unremarkable.",
             "I was down at the shops this morning and the queue was out the door. You'd think they were giving the stuff away.", '', 1.0),
    'man2': R('m', 42, 96, 'scot', 1, f"A big, heavy 42-year-old Scottish man with {SCOT}. A deep, rough, gravelly bass voice. Slow, tough and intimidating.",
              "You've had your fun, pal. Now I think it's time you finished your drink and went home. Don't make me ask twice.", 'rough full', 0.96),
    'man3': R('m', 22, 138, 'scot', 1, f"A cheeky 22-year-old Scottish lad with {SCOT}. A light, youthful, slightly scratchy voice. Casual and cocky.",
              "Here, did you see that last night? Best night out I've had in ages. We're going back on Saturday if you fancy it.", 'young', 1.05),
    'woman': R('f', 32, 210, 'scot', 1, f"A friendly 32-year-old Scottish woman with {SCOT}. A clear, pleasant, everyday voice. Practical and good-humoured.",
               "Sorry, love, we're just about to close. If you come back first thing tomorrow I can sort that out for you, no bother.", 'warm', 1.0),
    'woman2': R('f', 44, 185, 'scot', 1, f"A no-nonsense 44-year-old Scottish woman with {SCOT}. A lower, husky, matter-of-fact voice. Dry and unflappable.",
                "I've told them twice already and I'll not tell them again. If they want it done, they can come and do it themselves.", 'rough', 1.0),
    'oldman': R('m', 74, 120, 'scot', 1, f"A frail 74-year-old Scottish pensioner with {SCOT}. A thin, cracked, wavering elderly voice. Mild and a little bewildered.",
                "I remember when this whole street was full of shops. You could get anything you wanted. It's all changed now, of course.", 'old', 0.92),
    'oldwoman': R('f', 75, 200, 'scot', 1, f"A kindly 75-year-old Scottish grandmother with {SCOT}. A soft, tremulous, elderly voice. Sweet and gently fussy.",
                  "Oh, that's very good of you, dear. Would you put it up on the shelf for me? My knees aren't what they used to be.", 'old warm', 0.92),
    'londoner': R('m', 32, 120, 'eng', 1, "A 32-year-old London man with a natural South London accent. A relaxed, casual, medium voice. Easy-going and a bit laddish.",
                  "Yeah, it's just round the corner, mate. Takes about ten minutes if the traffic's not too bad. You can't miss it.", '', 1.03),
    'londoner2': R('f', 30, 215, 'eng', 1, "A 30-year-old London woman with a polished, modern London accent. A bright, crisp, confident voice. Brisk and self-assured.",
                   "It's a lovely area, actually. We looked at three other places this week, but none of them had anything like this much light.", '', 1.03),
    'guard': R('m', 38, 105, 'scot', 1, f"A burly 38-year-old Scottish security guard with {SCOT}. A heavy, gruff, forceful voice. Suspicious and impatient.",
               "Hold it right there. I saw what you put in your jacket. Empty your pockets on the counter, and be quick about it.", 'rough dom', 1.0),
    'cop': R('m', 40, 112, 'scot', 1, f"A firm 40-year-old Scottish policeman with {SCOT}. A steady, authoritative, no-nonsense voice. Calm and official.",
             "Right, that's enough. Settle down, all of you. I want names and addresses, and nobody leaves until I say so.", 'auth', 1.0),
    'tourist': R('m', 26, 125, 'us', 1, "A friendly, naive 26-year-old American tourist with a General American accent. An open, upbeat, slightly nervous voice. Eager and polite.",
                 "Oh, hey there! This city is amazing. Do you guys know where I could find a decent place to grab some lunch around here?", 'young', 1.03),
}

GANG = ['renton', 'spud', 'sickboy', 'begbie', 'tommy']

# Texture given to each role when its voice is shaped (ZONOS3 directions and doses).
TEX = {
    'renton': dict(pitch_range=0.6, shrill=0.4), 'spud': dict(soft=1.6, happy=0.2, pitch_range=0.5), 'sickboy': dict(deep=0.8, authoritative=0.8, pitch_range=0.5),
    'begbie': dict(raspy=1.6, authoritative=1.0, angry=0.35), 'tommy': dict(deep=0.8, soft=0.6, happy=0.15), 'swanney': dict(husky=1.2, pitch_range=0.8),
    'allison': dict(husky=1.4, pitch_range=-0.4, sad=0.2), 'mikey': dict(shrill=1.4, pitch_range=0.6), 'gav': dict(shrill=0.7), 'lizzy': dict(authoritative=1.0, angry=0.2, shrill=0.5),
    'gail': dict(happy=0.25, pitch_range=0.6), 'mum': dict(soft=1.0), 'dad': dict(raspy=1.2, deep=1.0, authoritative=0.6), 'mrsmurphy': dict(soft=1.0, sad=0.3),
    'mrshouston': dict(shrill=0.8, pitch_range=0.6), 'mrhouston': dict(deep=1.0, happy=0.25, authoritative=0.6), 'panel1': dict(authoritative=0.8, pitch_range=-0.3),
    'panel2': dict(pitch_range=-0.4), 'panel3': dict(authoritative=1.0), 'sheriff': dict(deep=1.4, authoritative=1.6), 'doctor': dict(soft=0.8),
    'host': dict(authoritative=1.0, pitch_range=1.0, happy=0.35), 'caller': dict(raspy=0.8, husky=0.6), 'boss': dict(authoritative=1.0, pitch_range=0.6),
    'andreas': dict(deep=0.6), 'buyer': dict(deep=1.0, soft=0.6, authoritative=0.8, pitch_range=-0.5), 'man2': dict(deep=1.5, raspy=1.3), 'man3': dict(raspy=0.5),
    'woman': dict(soft=0.5), 'woman2': dict(husky=1.2, deep=0.6), 'oldman': dict(raspy=0.8, shrill=0.5), 'oldwoman': dict(soft=1.0), 'guard': dict(deep=1.0, raspy=0.8, authoritative=0.8),
    'cop': dict(authoritative=1.2), 'tourist': dict(happy=0.2),
}
# Roles whose accent is lighter and more polished.
POSH = {'panel1', 'panel2', 'panel3', 'sheriff', 'doctor', 'host'}
