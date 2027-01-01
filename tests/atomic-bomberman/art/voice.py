# Bakes the announcer into one MP3 sprite plus an index.
# Needs kokoro-onnx, soundfile, numpy and ffmpeg.
# python voice.py <kokoro dir> <work dir> <assets dir> <index.js>
import sys, os, json, subprocess, re
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

kdir, work, assets, index = sys.argv[1:5]
os.makedirs(work, exist_ok=True)
lines = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lines.json')))
k = Kokoro(os.path.join(kdir, 'kokoro-v1.0.onnx'), os.path.join(kdir, 'voices-v1.0.bin'))
# A gravel-and-grin blend for the host; a brighter second voice heckles.
host = k.get_voice_style('am_fenrir') * 0.6 + k.get_voice_style('am_puck') * 0.4
heckler = k.get_voice_style('am_puck') * 0.5 + k.get_voice_style('af_bella') * 0.5
HECKLE = {'self', 'sick', 'slow', 'fast', 'blocked', 'leak', 'fizzle', 'hyper', 'shortfuse', 'swap', 'reverse',
          'bonk', 'jelly', 'skate', 'power', 'many', 'ghost', 'revive'}
SR = 24000
out, idx, pos = [], {}, 0
gap = np.zeros(int(SR * 0.25), np.float32)
out.append(gap); pos += len(gap)
for key, group in lines.items():
    idx[key] = []
    for i, text in enumerate(group):
        heck = key in HECKLE
        a, sr = k.create(text, voice=heckler if heck else host, speed=1.12 if heck else 1.08, lang='en-us')
        raw, fx = f'{work}/{key}{i}.raw.wav', f'{work}/{key}{i}.wav'
        # Trim silence but keep soft onsets.
        loud = np.where(np.abs(a) > 0.01)[0]
        a = a[max(0, loud[0] - int(sr * 0.04)):loud[-1] + int(sr * 0.06)]
        sf.write(raw, a, sr)
        pitch = 1.08 if heck else 1.03
        chain = (f'rubberband=pitch={pitch}:tempo=1.05,'
                 'highpass=f=80,equalizer=f=160:t=q:w=1:g=3,equalizer=f=2800:t=q:w=1.2:g=4,'
                 'acompressor=threshold=-20dB:ratio=4:attack=5:release=90:makeup=4,'
                 'volume=1.2,asoftclip=type=tanh,'
                 'apad=pad_dur=0.25,aecho=0.9:0.6:60|120:0.16|0.08')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', chain, '-ar', str(SR), '-ac', '1', fx], check=True)
        b, _ = sf.read(fx, dtype='float32')
        rms = np.sqrt(np.mean(b ** 2)) + 1e-9
        b = b * (0.2 / rms)
        b = np.tanh(b * 1.1) * 0.95
        fade = int(SR * 0.03); b[-fade:] *= np.linspace(1, 0, fade)
        idx[key].append([round(pos / SR, 3), round(len(b) / SR, 3), text])
        out += [b, gap]; pos += len(b) + len(gap)
        print(key, text, round(len(b) / SR, 2), flush=True)
sf.write(f'{work}/all.wav', np.concatenate(out), SR)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{work}/all.wav', '-c:a', 'libmp3lame', '-b:a', '32k', '-ac', '1',
                os.path.join(assets, 'voice.mp3')], check=True)
with open(index, 'w') as f:
    f.write('// Announcer clips in assets/voice.mp3: [startSec, lengthSec, caption].\n')
    f.write('export const VOICE = {\n')
    for key, v in idx.items():
        f.write(f'  {key}: {json.dumps(v)},\n')
    f.write('};\n')
