# Speak one reference clip per cast member for Drama 3 to perform with.
# Each clip is rendered from the role's fixed ZONOS3 embedding (see audition.py), so the
# shaping chosen at casting carries over. python refs.py WORK [names...]
import json, os, sys
import numpy as np, soundfile as sf
import judge as J, zonos as Z
from cast import CAST

W = sys.argv[1]; only = sys.argv[2:]
OUT = f'{W}/refs'; os.makedirs(OUT, exist_ok=True)

# In-character passages with a statement, a question and some lift, so the clip shows the voice's range.
SAY = {
 'wade': "Okay, so here's how it started. Nobody believed a broke kid from the stacks had a chance. And honestly? Neither did I. But I kept looking anyway.",
 'art3mis': "Look, I've been chasing this thing for years. You think I'm going to hand it over now? Not a chance. Still, I have to admit, that was pretty clever.",
 'aech': "Man, you should have been there last night. Three against one, and guess who walked out on top? That's right. Now grab a seat and tell me what's up.",
 'helen': "Hey, it's good to see you. I wasn't sure how this was going to go, you know? But here we are. Come on, we've got a long drive ahead of us.",
 'daito': "We have traveled far to reach this place. Do you understand what is at stake? Then stand beside us, and we will see this through together.",
 'shoto': "I have waited a long time for this day. Is it true that you found the way inside? Please, tell me everything. I want to hear the whole story.",
 'halliday': "Oh, hi. I wasn't really expecting anyone. Do you like games? I spent most of my life making them. Some of them even turned out pretty well.",
 'anorak': "Welcome, traveler. Few have come this far, and fewer still will pass beyond. Are you prepared for what awaits you? Then let the trial begin.",
 'jim': "Guess what I got for my birthday? A brand new game! There's a secret hidden inside it, and I'm going to find it. Do you want to play with me?",
 'og': "Well, come on in and make yourself at home! Did you have any trouble finding the place? Good, good. Now sit down. I've got a story for you.",
 'sorrento': "Please, sit down. I believe we can help each other. Surely a young man of your talents wants more than this? Think it over. But don't take too long.",
 'sys': "Welcome back. Your account has been verified and all systems are ready. Would you like to continue from where you left off? Please make a selection.",
 'arcade': "Challenger, step forward! Only the worthy may pass beyond this gate. Do you dare to face the final trial? Then prepare yourself for battle!",
 'news': "Good evening. We begin tonight with breaking news from around the globe. What happens next remains unclear, but millions are watching closely.",
 'avenovich': "Now gather round, everyone. Today we're going somewhere remarkable. Can anyone guess where? That's right, straight into the heart of ancient Rome.",
 'ciders': "All right, everyone, settle down. Open your books to chapter four. Who can tell me what happened next? Anyone? I thought so. Let's begin.",
 'rank': "Please open your books to page forty. Today we will review the third conjugation once more. Are there any questions? Very well. Repeat after me.",
 'gilmore': "Well, good morning, sweetheart! Did you sleep all right? Come on in and sit yourself down. I made you some breakfast, so eat up while it's warm.",
 'alice': "Don't you look at me like that. Who do you think pays for this place? You live under my roof, and you do what I tell you. Now hand it over.",
 'rick': "You heard the lady, boy. You want me to get up off this couch? I didn't think so. Do as you're told and there won't be any trouble.",
 'miller': "Watch your step up there, son. Wind's been picking up all week. You hear that creaking? These old scaffolds weren't built to last forever.",
 'irok': "Please. You amateurs wouldn't last five minutes where I've been. You seriously don't know who I am? I'm the best player on this whole server.",
 'todd': "Nice gear. Where'd you get that, the bargain bin? Some of us actually know how to play. Try not to embarrass yourself out there, okay?",
 'acererak': "Who dares to enter my tomb? Many have come before you, and all of them remain. Speak now, mortal, before the darkness claims you forever.",
 'max': "Good evening! And how are we feeling today? Terrible, I expect. Don't worry, I've already taken care of everything. You're welcome, by the way.",
 'wopr': "Greetings. The simulation is complete. All possible outcomes have been calculated. Would you like to play another game?",
 'cop': "This is your final notice. We have the paperwork, and we have the authority. Are you going to cooperate? Open the door and step outside.",
 'nash': "Well, having studied this subject for many years, I can speak with some authority. What does it all mean? Frankly, nobody has the faintest idea.",
 'recept': "Good afternoon, and welcome. It's a pleasure to have you with us. May I offer you something to drink? He'll be with you in just a moment.",
 'nancy': "Your application has been processed. Please review the terms of your employment and sign where indicated. Next question. Take your time.",
 'johnny': "Congratulations, and welcome aboard! Are you ready for the first day of an exciting new chapter in your career? Of course you are! Let's get started!",
 'recruiter': "Hey, got a minute? I think you'd be a great fit for our team. We've got the best gear and the best people. So what do you say? Interested?",
 'sponsor': "We love what you're doing, and our customers will too. Imagine your face on every screen in the country. Sounds exciting, doesn't it? Let's talk.",
 'cook': "Hey there, welcome in! What can I get for you today? The special is fresh out of the oven, and trust me, you're going to love it.",
 'doorman': "Hold it right there. What's your name? You're on the list. Go on in, keep your hands to yourself, and don't start any trouble.",
 'neighbour': "Well, hey there, neighbor! Beautiful day, isn't it? If you need anything at all, you just come on over and holler. Take care now.",
 'klingon': "You have come a long way, stranger. Do you have the courage to face what lies ahead? Then drink, and show me that you are worthy.",
 'clerk': "Welcome in. We've got rooms available. Prices are on the screen. You pay first. Anything else? Okay. Have a nice stay or whatever.",
 'trevor': "Are you kidding me right now? I've been waiting on hold for an hour! This is completely unacceptable. Just fix my account already!",
 'guard': "Halt! Who goes there? Nobody crosses this bridge without answering my questions. Those are the rules, and I didn't make them. Well, I did, actually.",
 'ni': "We are the keepers of this ancient forest! None shall pass through here without our leave. Will you pay the price? Then bring us what we demand!",
 'wizard': "Come closer, traveler. Dark things stir in these lands. Will you lend your blade to an old man's cause? The road is long, but the reward is great.",
 'herald': "Gather round, hunters! There's fresh work on the board today, and the pay is better than ever. Who's brave enough to take the first contract?",
 'merchant': "Ah, come in, come in! Looking for something special today? I've got the finest blades this side of the mountains, and the prices are almost fair.",
 'sixer': "Sector secure. All units hold position and await further orders. Report any unauthorized movement immediately. Command out.",
 'guntera': "That was awesome! Did you see that last jump? Stick with me and we'll clear this whole dungeon before lunch. Come on, let's go!",
 'gunterb': "Oh, that was brilliant! Are you heading to the next zone? I could use a hand with this quest, if you've got a minute. Thanks a million.",
}
LEAD = list(SAY)[:11]
LEVEL = {'sys', 'wopr', 'clerk', 'nancy', 'sixer', 'rank', 'doorman'}

def trim(x, sr=Z.SR):
    h = sr // 100; n = len(x) // h
    e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)); on = np.where(e > max(e.max() * 0.02, 1e-4))[0]
    return x[max(0, on[0] - 8) * h:min(n, on[-1] + 20) * h]

def render(job):
    v, seed = job; c = CAST[v]
    ctl = {} if v in LEVEL else {'expressive.expressive': 2.0, 'pitch.pitch_range': 0.4, 'delivery.conversational': 1.0}
    ctl.update(c.get('style', {}))
    x = Z.gen(SAY[v], np.load(f'{W}/cast/{v}.npy'), ctl, seed=seed, decoder='full_mr' if v in LEAD else 'keep2_plain', laci=True, max_tokens=400,
              condition_values={'fmax': 20000, 'loudness': -20, 'speaking_rate': 15 * c.get('pace', 1.0)})
    return trim(x)

book = json.load(open(f'{OUT}/refs.json')) if os.path.exists(f'{OUT}/refs.json') else {}
todo = [v for v in SAY if (v in only if only else v not in book)]

def judge(v, x, best):
    y = J.to16(x); base = J.spk(J.load(f'{W}/cast/{v}.wav'))
    ok, q, sim, g = J.match(SAY[v], J.asr(y)), J.mos(y), float(J.spk(y) @ base), J.gap(y)
    sc = 8 * ok + q + 4 * sim - 2 * max(0, g - 1)
    if v not in best or sc > best[v][0]: best[v] = (sc, x, dict(text=SAY[v], ok=round(ok, 3), mos=q, sim=round(sim, 3), **J.pros(y)))
    return ok > 0.95 and q > CAST[v].get('qmin', 3.9) and sim > 0.75 and g < 1.3

for i in range(0, len(todo), 4):
    vs = todo[i:i + 4]; jobs = [(v, s) for v in vs for s in ((7, 19) if v in LEAD else (7,))]
    best, weak = {}, []
    for (v, s), x in zip(jobs, Z.many(render, jobs, 6)):
        if not judge(v, x, best) and v not in LEAD: weak += [(v, 19), (v, 31)]
    for (v, s), x in zip(weak, Z.many(render, weak, 6)): judge(v, x, best)
    for v, (_, x, m) in best.items():
        sf.write(f'{OUT}/{v}.wav', x / np.abs(x).max() * 0.8, Z.SR, subtype='PCM_16'); book[v] = m
        print(v, round(len(x) / Z.SR, 1), {k: m[k] for k in ('ok', 'mos', 'sim', 'f0', 'rng')}, flush=True)
    json.dump(book, open(f'{OUT}/refs.json', 'w'), indent=1)
