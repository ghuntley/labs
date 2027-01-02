# Audition original voices with Qwen3-TTS 1.7B VoiceDesign (audio.cpp).
# python design.py WORK [names...]
import json, os, subprocess, sys
from cast import CAST
W = sys.argv[1]; only = sys.argv[2:]
os.makedirs(f'{W}/des', exist_ok=True)
reqs = []
for k, c in CAST.items():
    if 'd' not in c or (only and k not in only): continue
    for i in range(c['n'] + (2 if only else 0)):
        id = f'{k}-{i}'
        if not os.path.exists(f'{W}/des/{id}.wav'):
            reqs.append({'id': id, 'text': c['t'], 'instruct': c['d'] + ' Clean studio recording.', 'seed': c.get('seed', 100) + i * 7, 'language': 'English'})
for j in range(0, len(reqs), 6):
    json.dump({'requests': reqs[j:j + 6]}, open(f'{W}/des.json', 'w'))
    subprocess.run([os.environ.get('AUDIOCPP', 'audiocpp_cli'), '--task', 'vdes', '--family', 'qwen3_tts', '--model', os.environ['QWEN_DESIGN'],
                    '--backend', 'cpu', '--backend-impl', 'optimized_v1', '--threads', '4',
                    '--metrics', '--request-sequence', f'{W}/des.json', '--out-dir', f'{W}/des'], check=True)
