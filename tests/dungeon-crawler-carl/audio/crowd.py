# Renders raw crowd chatter and creature cries for sfx.py with Kokoro.
# python crowd.py <kokoro dir> <work dir>
import sys, os
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

kdir, work = sys.argv[1:3]
os.makedirs(work, exist_ok=True)
k = Kokoro(os.path.join(kdir, 'kokoro-v1.0.onnx'), os.path.join(kdir, 'voices-v1.0.bin'))
SR = 24000
rng = np.random.default_rng(7)

def trim(a, sr=SR):
    loud = np.where(np.abs(a) > 0.01)[0]
    return a[max(0, loud[0] - int(sr * 0.03)):loud[-1] + int(sr * 0.06)]

# ---- raw material for crowds and cries
voices = ['am_adam', 'am_michael', 'am_fenrir', 'am_puck', 'am_echo', 'am_eric', 'am_liam', 'af_bella', 'af_sarah', 'af_heart', 'af_nova', 'bf_emma', 'bm_george', 'bm_daniel', 'af_sky', 'am_onyx']
shouts = ['Yaaaaay!', 'Haaaa!', 'Woooo!', 'Yeaaah!', 'Hooray!', 'Woohoo!', 'Oooooh!', 'Hey! Hey!', 'Aaaaaah!', 'Go! Go! Go!']
chat = ['Did you see the size of that one?', 'I put fifty credits on the cat.', 'I have been waiting all week for this.', 'Is that guy really not wearing pants?',
        'They say the host is in a mood today.', 'No, no, the monsters always win the first round.', 'Look at the stage, it is starting!', 'My cousin watched the whole last season.']
for i, v in enumerate(voices):
    for j in range(3):
        a, _ = k.create(shouts[(i * 3 + j) % len(shouts)], voice=v, speed=float(rng.uniform(0.7, 1.1)), lang='en-us')
        sf.write(f'{work}/shout{i}_{j}.wav', trim(a), SR)
    if i < 12:
        a, _ = k.create(chat[i % len(chat)], voice=v, speed=float(rng.uniform(0.9, 1.2)), lang='en-us')
        sf.write(f'{work}/chat{i}.wav', trim(a), SR)
carl = k.get_voice_style('am_michael') * .6 + k.get_voice_style('am_fenrir') * .4
for i, t in enumerate(['Ugh!', 'Argh!', 'Hngh!', 'Oof!']):
    a, _ = k.create(t, voice=carl, speed=1.1, lang='en-us'); sf.write(f'{work}/grunt{i}.wav', trim(a), SR)
for i, t in enumerate(['Yah!', 'Get him!', 'Hee hee!', 'Raaah!']):
    a, _ = k.create(t, voice=voices[i], speed=1.15, lang='en-us'); sf.write(f'{work}/hatk{i}.wav', trim(a), SR)
for i, t in enumerate(['Aaaargh!', 'Nooo!', 'Uaaagh!', 'Agh!']):
    a, _ = k.create(t, voice=voices[i + 2], speed=1.0, lang='en-us'); sf.write(f'{work}/hdie{i}.wav', trim(a), SR)
