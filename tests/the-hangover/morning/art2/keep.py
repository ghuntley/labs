"""Keeps a generated source picture in gen/ so that builds can be repeated: keep.py <file> <name> [max side]"""
import sys, os
from PIL import Image
src, name = sys.argv[1], sys.argv[2]; mx = int(sys.argv[3]) if len(sys.argv) > 3 else 1280
im = Image.open(src).convert('RGB'); im.thumbnail((mx, mx), Image.LANCZOS)
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen'); os.makedirs(d, exist_ok=True)
p = f'{d}/{name}.webp'; im.save(p, quality=80, method=6); print(name, im.size, os.path.getsize(p) // 1024, 'KB')
