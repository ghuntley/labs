# blender -b --python stars.py : decode the NASA SVS star map for tex.py.
import bpy, os, numpy as np
c = os.environ.get('RAMA_CACHE', '/tmp/rama/src')
im = bpy.data.images.load(os.path.join(c, 'stars.exr')); w, h = im.size
a = np.zeros(w * h * 4, np.float32); im.pixels.foreach_get(a)
np.save(os.path.join(c, 'stars.npy'), a.reshape(h, w, 4)[::-1, :, :3].astype(np.float16))
