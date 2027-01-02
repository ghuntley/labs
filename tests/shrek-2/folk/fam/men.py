"""Shared heads and hair for the men of Far Far Away."""
from bases import *

c = man().pack('men', 1024)
c.common()
st = dict(stubble=True, stubbleA=0.16)
c.head('plain', FACES_M['plain'], skin=st)
c.head('square', FACES_M['square'], brows=dict(w=0.0046, arch=0.002), extra=lambda fp, o: beard(fp, 0.010, cheek=0.8))
c.head('long', FACES_M['long'], brows=dict(w=0.0034, arch=0.005), extra=lambda fp, o: moustache(fp, 1.3, 0.0055, 0.004, curl_=0.012, point=0.15))
c.head('round', FACES_M['round'], skin=dict(blushA=0.45), ears=1.1, ear_out=24)
c.head('sharp', FACES_M['sharp'], brows=dict(w=0.0036, tilt=0.002), extra=lambda fp, o: (goatee(fp, 0.008, 0.022, 0.6, stache=False), moustache(fp, 1.2, 0.005, 0.008)))
c.head('broad', FACES_M['broad'], skin=dict(stubble=True, stubbleA=0.25), brows=dict(w=0.0048))
c.head('old', FACES_M['old'], age=1.1, ears=1.2, ear_out=26, brows=dict(w=0.005, th=0.003), extra=lambda fp, o: moustache(fp, 1.35, 0.008, 0.016, fat=1.3, point=0.5))

c.wear('crop', lambda o: put_hair(o, h_crop(o.fp, 0.012, 0.008)))
c.wear('slick', lambda o: put_hair(o, h_slick(o.fp, 0.012, 0.018)))
c.wear('part', lambda o: put_hair(o, h_part(o.fp)))
c.wear('bob', lambda o: put_hair(o, h_bob(o.fp, 0.10, 0.016, 0.014, flip=0.012, wave=0.004)))
c.wear('bowl', lambda o: put_hair(o, h_bowl(o.fp, 0.016, 0.05)))
c.wear('curls', lambda o: put_hair(o, h_curls(o.fp, 0.016, 24, 0.026)))
c.wear('shag', lambda o: put_hair(o, h_crop(o.fp, 0.02, 0.015, seed=8, n=60, lift=0.012, over=0.02, wave=0.04)))
c.emit()
