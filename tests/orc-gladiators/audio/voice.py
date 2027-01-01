# Bakes the herald, champions and gladiators into one MP3 sprite plus an index,
# and renders raw crowd and grunt material for sfx.py.
# Needs kokoro-onnx, soundfile, numpy, scipy and ffmpeg (with rubberband).
# python voice.py <kokoro dir> <work dir> <assets dir> <index.js>
import sys, os, json, subprocess
import numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt
from kokoro_onnx import Kokoro

kdir, work, assets, index = sys.argv[1:5]
os.makedirs(work, exist_ok=True)
lines = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lines.json')))
k = Kokoro(os.path.join(kdir, 'kokoro-v1.0.onnx'), os.path.join(kdir, 'voices-v1.0.bin'))
V = k.get_voice_style
SR = 24000
rng = np.random.default_rng(7)

def arena_ir(sec=1.6):
    n = int(SR * sec); t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t * 6.5 / sec)
    ir = sosfilt(butter(2, [250, 3500], 'band', fs=SR, output='sos'), ir)
    ir[:int(SR * 0.03)] = 0
    for d, g in ((0.11, 6), (0.19, 4), (0.31, 2.5)): ir[int(SR * d)] += g
    return ir / np.sqrt((ir ** 2).sum())
IR = arena_ir()

comp = 'acompressor=threshold=-22dB:ratio=5:attack=4:release=100:makeup=5'
CAST = {
    'herald': (V('bm_george') * 0.6 + V('bm_fable') * 0.4, 1.08, 'en-gb', 'h', 0.32,
               f'rubberband=pitch=1.04,highpass=f=140,equalizer=f=2200:t=q:w=1:g=5,{comp},volume=1.6,asoftclip=type=tanh'),
    'warden': (V('bm_lewis') * 0.5 + V('am_onyx') * 0.5, 0.95, 'en-gb', 'w', 0.3,
               f'rubberband=pitch=0.84,highpass=f=70,equalizer=f=150:t=q:w=1:g=4,equalizer=f=2500:t=q:w=1:g=3,{comp},aecho=0.8:0.8:9:0.35'),
    'justicar': (V('bf_emma') * 0.7 + V('bf_isabella') * 0.3, 1.0, 'en-gb', 'j', 0.35,
                 f'rubberband=pitch=0.96,highpass=f=120,equalizer=f=3000:t=q:w=1:g=3,{comp}'),
    'ogre': (V('am_onyx') * 0.6 + V('am_fenrir') * 0.4, 0.95, 'en-us', 'g', 0.25,
             f'rubberband=pitch=0.62:formant=shifted,highpass=f=60,equalizer=f=200:t=q:w=1:g=5,{comp},volume=3,asoftclip=type=tanh'),
    'orc': (V('am_fenrir') * 0.6 + V('am_onyx') * 0.4, 1.0, 'en-us', 'o', 0.1,
            f'rubberband=pitch=0.76,highpass=f=70,equalizer=f=180:t=q:w=1:g=4,equalizer=f=1800:t=q:w=1:g=3,{comp},volume=2.2,asoftclip=type=tanh'),
}
SAY = {'gaoler': 'jailer', 'Gorrmaw': 'Gore maw', 'Skitterax': 'Skitter axe', 'Kharzul': 'Kar zool', 'Karrog': 'Karrog'}

def trim(a, sr=SR):
    loud = np.where(np.abs(a) > 0.01)[0]
    return a[max(0, loud[0] - int(sr * 0.03)):loud[-1] + int(sr * 0.06)]

def fx(a, chain):
    raw, out = f'{work}/raw.wav', f'{work}/fx.wav'
    sf.write(raw, a, SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', chain, '-ar', str(SR), '-ac', '1', out], check=True)
    return sf.read(out, dtype='float32')[0]

gap = np.zeros(int(SR * 0.2), np.float32)
out, idx, pos = [gap], {}, len(gap)
for cast, groups in lines.items():
    voice, speed, lang, who, wet, chain = CAST[cast]
    for key, group in groups.items():
        idx[key] = []
        for text in group:
            say = text
            for a_, b_ in SAY.items(): say = say.replace(a_, b_)
            a, _ = k.create(say, voice=voice, speed=speed, lang=lang)
            b = fx(trim(a), chain).astype(np.float64)
            b = b / (np.sqrt(np.mean(b ** 2)) + 1e-9) * 0.16
            tail = fftconvolve(b, IR)[:len(b) + int(SR * 0.7)]
            mix = np.zeros(len(tail)); mix[:len(b)] = b; mix += tail * wet
            mix = np.tanh(mix * 1.2) * 0.9
            f = int(SR * 0.3); mix[-f:] *= np.linspace(1, 0, f) ** 2
            idx[key].append([round(pos / SR, 3), round(len(mix) / SR, 3), text, who])
            out += [mix.astype(np.float32), gap]; pos += len(mix) + len(gap)
            print(key, round(len(mix) / SR, 2), text, flush=True)
sf.write(f'{work}/voice.wav', np.concatenate(out), SR)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{work}/voice.wav', '-c:a', 'libmp3lame', '-b:a', '40k', '-ac', '1', os.path.join(assets, 'voice.mp3')], check=True)
with open(index, 'w') as f:
    f.write('// Clips in assets/voice.mp3: [startSec, lengthSec, caption, speaker]. Baked by tests/orc-gladiators/audio/voice.py.\n')
    f.write("export const SPEAKERS = { h: 'Herald', w: 'Lord Warden Malrec', j: 'High Justicar Orsolya', g: 'Grukk', o: 'Gladiator' };\n")
    f.write('export const VOICE = {\n')
    for key, v in idx.items(): f.write(f'  {key}: {json.dumps(v, ensure_ascii=False)},\n')
    f.write('};\n')

# ---- raw material for crowds and battle cries
voices = ['am_adam', 'am_michael', 'am_fenrir', 'am_puck', 'am_echo', 'am_eric', 'am_liam', 'af_bella', 'af_sarah', 'af_heart', 'af_nova', 'bf_emma', 'bm_george', 'bm_daniel', 'af_sky', 'am_onyx']
shouts = ['Yaaaaay!', 'Haaaa!', 'Woooo!', 'Yeaaah!', 'Hooray!', 'Raaaah!', 'Oooooh!', 'Hey! Hey!', 'Aaaaaah!', 'Go! Go! Go!']
chat = ['Did you see the size of that one?', 'Ten silver on the big one with the axe.', 'I have been waiting all week for this.', 'Pass the wine down here, will you?',
        'They say the warden himself is watching today.', 'No, no, the wolves always win the first round.', 'Look at the gate, look, it is opening!', 'My cousin fought here once, long ago.']
bank = []
for i, v in enumerate(voices):
    for j in range(3):
        a, _ = k.create(shouts[(i * 3 + j) % len(shouts)], voice=v, speed=float(rng.uniform(0.7, 1.1)), lang='en-us')
        sf.write(f'{work}/shout{i}_{j}.wav', trim(a), SR)
    if i < 12:
        a, _ = k.create(chat[i % len(chat)], voice=v, speed=float(rng.uniform(0.9, 1.2)), lang='en-us')
        sf.write(f'{work}/chat{i}.wav', trim(a), SR)
orc = CAST['orc'][0]
for i, t in enumerate(['Raaaaargh!', 'Waaaaagh!', 'Hrrraaaah!']):
    a, _ = k.create(t, voice=orc, speed=0.8, lang='en-us'); sf.write(f'{work}/roar{i}.wav', trim(a), SR)
for i, t in enumerate(['Ugh!', 'Argh!', 'Hngh!', 'Oof!']):
    a, _ = k.create(t, voice=orc, speed=1.1, lang='en-us'); sf.write(f'{work}/grunt{i}.wav', trim(a), SR)
for i, t in enumerate(['Hyah!', 'Hah!', 'Take this!', 'Hup!']):
    a, _ = k.create(t, voice=voices[i], speed=1.15, lang='en-us'); sf.write(f'{work}/hatk{i}.wav', trim(a), SR)
for i, t in enumerate(['Aaaargh!', 'Nooo!', 'Uaaagh!', 'Agh!']):
    a, _ = k.create(t, voice=voices[i + 2], speed=1.0, lang='en-us'); sf.write(f'{work}/hdie{i}.wav', trim(a), SR)
