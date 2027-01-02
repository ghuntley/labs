"""Ogg Opus encoding shared by the voice, music and sound builders.

Every shipped file is an ordinary Ogg Opus stream. A pack lays many clips end to end in one
stream, each starting on a 20 ms frame boundary after a short silence, so the game can decode
one clip on its own (games/shrek-2/audio/opus.js) while ffmpeg still reads the whole file.
"""
import os, subprocess, tempfile
import numpy as np

FRAME = 960  # samples at 48 kHz in one 20 ms frame
GAP = 4      # silent frames before each clip of a pack


def encode(x, sr, kbps, kind='audio', extra=()):
    """x: (n,) or (n, channels) float. -> Ogg Opus bytes."""
    x = np.asarray(x, '<f4'); ch = 1 if x.ndim == 1 else x.shape[1]
    with tempfile.TemporaryDirectory() as d:
        out = f'{d}/a.ogg'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-i', '-', '-c:a', 'libopus', '-b:a', f'{kbps}k',
                        '-vbr', 'on', '-compression_level', '10', '-application', kind, '-frame_duration', '20', '-map_metadata', '-1', '-fflags', '+bitexact',
                        '-flags:a', '+bitexact', '-serial_offset', '1', *extra, out], input=x.tobytes(), check=True)
        return open(out, 'rb').read()


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(data)


def pack(clips, sr, kbps, kind='audio'):
    """-> (bytes, [(start, length)] in 48 kHz samples)."""
    assert 48000 % sr == 0
    k = 48000 // sr; f = FRAME // k
    shape = clips[0].shape[1:]
    parts, table, at = [np.zeros((f * GAP, *shape), np.float32)], [], f * GAP
    for c in clips:
        c = np.asarray(c, np.float32); n = len(c)
        pad = (-n) % f + f * GAP
        table.append((at * k, n * k))
        parts += [c, np.zeros((pad, *shape), np.float32)]; at += n + pad
    return encode(np.concatenate(parts), sr, kbps, kind), table


def decode(data, sr=48000, ch=1):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-'], input=data, capture_output=True, check=True)
    x = np.frombuffer(r.stdout, '<f4')
    return x if ch == 1 else x.reshape(-1, ch)
