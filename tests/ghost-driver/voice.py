# Bakes the narrator and police radio into one MP3 sprite plus an index.
# Needs kokoro-onnx, soundfile, numpy and ffmpeg.
# python voice.py <kokoro dir> <work dir> <assets dir> <index.js>
import sys, os, json, subprocess
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

kdir, work, assets, index = sys.argv[1:5]
os.makedirs(work, exist_ok=True)
lines = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lines.json')))
k = Kokoro(os.path.join(kdir, 'kokoro-v1.0.onnx'), os.path.join(kdir, 'voices-v1.0.bin'))
V = k.get_voice_style
SR = 24000
rng = np.random.default_rng(86)

# A grave late-night crime-show host, a clipped dispatcher, a rattled officer.
CAST = {
    'narrator': (V('am_michael') * 0.65 + V('am_onyx') * 0.35, 1.0,
                 'rubberband=pitch=0.95,highpass=f=90,lowpass=f=7500,equalizer=f=140:t=q:w=1:g=3,'
                 'equalizer=f=2400:t=q:w=1.2:g=3,acompressor=threshold=-22dB:ratio=4:attack=5:release=120:makeup=4,'
                 'apad=pad_dur=0.3,aecho=0.9:0.7:70|140:0.12|0.06', 0.2),
    'dispatch': (V('af_sarah'), 1.08,
                 'highpass=f=450,lowpass=f=3000,equalizer=f=1600:t=q:w=1:g=6,'
                 'acompressor=threshold=-26dB:ratio=10:attack=2:release=60:makeup=8,volume=2.2,asoftclip=type=hard', 0.14),
    'cop': (V('am_fenrir') * 0.7 + V('am_puck') * 0.3, 1.18,
            'highpass=f=400,lowpass=f=3200,equalizer=f=1800:t=q:w=1:g=6,'
            'acompressor=threshold=-26dB:ratio=10:attack=2:release=60:makeup=8,volume=2.6,asoftclip=type=hard', 0.14),
}
WHO = {'narrator': 'n', 'dispatch': 'd', 'cop': 'c'}

def squelch(sec, amp):
    n = int(SR * sec)
    x = rng.standard_normal(n).astype(np.float32)
    x = np.diff(x, prepend=0) * 0.5
    return x * amp * np.linspace(1, 0.2, n)

gap = np.zeros(int(SR * 0.25), np.float32)
out, idx, pos = [gap], {}, len(gap)
for cast, groups in lines.items():
    voice, speed, chain, level = CAST[cast]
    for key, group in groups.items():
        idx[key] = []
        for i, text in enumerate(group):
            a, sr = k.create(text, voice=voice, speed=speed, lang='en-us')
            loud = np.where(np.abs(a) > 0.01)[0]
            a = a[max(0, loud[0] - int(sr * 0.04)):loud[-1] + int(sr * 0.06)]
            raw, fx = f'{work}/{key}{i}.raw.wav', f'{work}/{key}{i}.wav'
            sf.write(raw, a, sr)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', chain, '-ar', str(SR), '-ac', '1', fx], check=True)
            b, _ = sf.read(fx, dtype='float32')
            b = np.tanh(b * (level / (np.sqrt(np.mean(b ** 2)) + 1e-9)) * 1.1) * 0.95
            if cast != 'narrator':
                hiss = np.diff(rng.standard_normal(len(b)).astype(np.float32), prepend=0) * 0.012
                b = np.concatenate([squelch(0.06, 0.12), b + hiss, squelch(0.14, 0.14)]).astype(np.float32)
            fade = int(SR * 0.02); b[-fade:] *= np.linspace(1, 0, fade); b[:120] *= np.linspace(0, 1, 120)
            idx[key].append([round(pos / SR, 3), round(len(b) / SR, 3), text, WHO[cast]])
            out += [b, gap]; pos += len(b) + len(gap)
            print(key, round(len(b) / SR, 2), text, flush=True)
sf.write(f'{work}/all.wav', np.concatenate(out), SR)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{work}/all.wav', '-c:a', 'libmp3lame', '-b:a', '32k', '-ac', '1',
                os.path.join(assets, 'voice.mp3')], check=True)
with open(index, 'w') as f:
    f.write('// Clips in assets/voice.mp3: [startSec, lengthSec, caption, speaker].\n')
    f.write('// Speakers: n narrator, d dispatch, c officer. Baked by tests/ghost-driver/voice.py.\n')
    f.write('export const VOICE = {\n')
    for key, v in idx.items():
        f.write(f'  {key}: {json.dumps(v)},\n')
    f.write('};\n')
