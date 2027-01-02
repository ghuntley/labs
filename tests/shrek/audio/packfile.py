"""The pack format read by games/shrek/audio/pack.js: constant-bitrate MP3 clips end to end,
then a JSON index, its length as a little-endian uint32, and the tag SHRK.
ffmpeg reads the whole file as one MP3 stream, so `start` seconds locate a clip for offline mixing."""
import json, os, struct, subprocess
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
GAME = os.path.join(ROOT, 'games/shrek')
OUT = os.path.join(GAME, 'assets/audio')

_BR = {1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]}
_SR = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}


def mp3(a, sr=24000, kbps=40):
    a = np.asarray(a, '<f4'); ch = 1 if a.ndim == 1 else a.shape[1]
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                        '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=a.tobytes(), capture_output=True, check=True)
    return r.stdout


def unmp3(data, sr=24000, ch=1):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'mp3', '-i', '-', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-'], input=data, capture_output=True, check=True)
    a = np.frombuffer(r.stdout, '<f4').copy()
    return a if ch == 1 else a.reshape(-1, ch)


def seconds(data):
    """Length of an MP3 stream, counted in frames."""
    i, t = 0, 0.0
    while i + 4 <= len(data):
        h = int.from_bytes(data[i:i + 4], 'big')
        if h >> 21 != 0x7ff: raise ValueError(f'bad mp3 frame at {i}')
        ver = (h >> 19) & 3; one = ver == 3
        br = _BR[1 if one else 2][(h >> 12) & 15] * 1000; sr = _SR[ver][(h >> 10) & 3]; pad = (h >> 9) & 1
        n = 1152 if one else 576
        i += n // 8 * br // sr + pad; t += n / sr
    return t


class Pack:
    def __init__(s): s.data, s.t = bytearray(), 0.0

    def add(s, data):
        """-> [offset, bytes, start]"""
        e = [len(s.data), len(data), round(s.t, 3)]; s.data += data; s.t += seconds(data); return e

    def write(s, path, index):
        j = json.dumps(index, separators=(',', ':'), ensure_ascii=True).encode()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        blob = bytes(s.data) + j + struct.pack('<I', len(j)) + b'SHRK'
        if not os.path.exists(path) or open(path, 'rb').read() != blob: open(path, 'wb').write(blob)
        return len(blob)


def read(path):
    b = open(path, 'rb').read(); assert b[-4:] == b'SHRK', path
    n = struct.unpack('<I', b[-8:-4])[0]
    return json.loads(b[-8 - n:-8]), b[:-8 - n]
