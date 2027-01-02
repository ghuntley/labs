"""Lighting presets: sun, sky, exposure and look that belong together.

Intensities are in render's scale (clear noon sun about 4). With exposure 'auto' the bake is
normalised afterwards, so what matters is the ratio between sun, sky and lamps.
"""
import copy


def _sun(az, el, temp, i, **k):
    return {'dir': {'azimuthDeg': az, 'elevationDeg': el}, 'temp': temp, 'intensity': i, **k}


PRESETS = {
    # outdoors
    'noon': dict(sun=_sun(140, 62, 5800, 4.5), sky='clear', look='filmic', indoor=False),
    'morning': dict(sun=_sun(100, 28, 5000, 3.8), sky='clear', look='filmic', indoor=False),
    'golden_hour': dict(sun=_sun(250, 10, 3200, 4.0), sky='golden', look='golden', indoor=False),
    'dawn': dict(sun=_sun(80, 7, 3600, 2.5), sky='dawn', look='filmic', indoor=False),
    'dusk': dict(sun=_sun(260, 3, 2600, 0.8), sky='dusk', look='filmic', indoor=False, bake={'exposureBias': -0.7}),
    'overcast': dict(sun=False, sky='overcast', look='overcast', indoor=False),
    'storm': dict(sun=False, sky='storm', look='cold', indoor=False, bake={'exposureBias': -0.5}),
    'moonlit': dict(sun=_sun(200, 40, 9000, 0.35), sky='moonlit', look='moonlit', indoor=False, bake={'exposureBias': -1.5}),
    'night_city': dict(sun=False, sky='city_night', look='night', indoor=False, bake={'exposureBias': -1.0}),
    'space': dict(sun=_sun(120, 25, 6000, 5.0), sky={'color': [0.004, 0.005, 0.008]}, look='neutral', indoor=False),
    # indoors
    'daylight_interior': dict(sun=_sun(150, 40, 5600, 6.0), sky={'preset': 'clear', 'intensity': 2.0}, look='filmic', indoor=True),
    'afternoon': dict(sun=_sun(230, 24, 4300, 7.0), sky={'preset': 'clear', 'intensity': 2.0}, look='warm', indoor=True),
    'overcast_interior': dict(sun=False, sky={'preset': 'overcast', 'intensity': 3.0}, look='neutral', indoor=True),
    'evening_interior': dict(sun=_sun(250, 9, 3000, 5.0), sky={'preset': 'golden', 'intensity': 1.5}, look='warm', indoor=True, bake={'exposureBias': -0.3}),
    'night_interior': dict(sun=_sun(200, 35, 9000, 0.6), sky={'preset': 'moonlit', 'intensity': 3.0}, look='filmic', indoor=True, bake={'exposureBias': -1.5}),
    'lamplit': dict(sun=False, sky=False, look='warm', indoor=True, bake={'exposureBias': -1.0}),
    'office': dict(sun=False, sky=False, look='neutral', indoor=True),
    'dungeon': dict(sun=False, sky=False, look='horror', indoor=True, bake={'exposureBias': -2.0, 'ambient': [0.004, 0.004, 0.005]}),
    'studio': dict(sun=_sun(40, 45, 6000, 2.0), sky='studio', look='neutral', indoor=False),
}

# Typical practical lights: s.light(**PRACTICALS['table_lamp'], pos=...)
PRACTICALS = {
    'candle': dict(type='point', temp=1900, intensity=0.6, radius=0.01, range=6, flicker='candle'),
    'torch': dict(type='point', temp=2000, intensity=6, radius=0.08, flicker='fire'),
    'campfire': dict(type='point', temp=2000, intensity=18, radius=0.3, flicker='fire'),
    'hearth': dict(type='point', temp=2100, intensity=12, radius=0.25, flicker='fire'),
    'table_lamp': dict(type='point', temp=2700, intensity=5, radius=0.08),
    'bulb': dict(type='point', temp=2900, intensity=10, radius=0.04),
    'pendant': dict(type='spot', temp=3000, intensity=16, angle=1.0, penumbra=0.6, radius=0.06),
    'downlight': dict(type='spot', temp=3500, intensity=20, angle=0.6, penumbra=0.5),
    'fluorescent': dict(type='tube', temp=4500, intensity=14, length=1.2, radius=0.02),
    'ceiling_panel': dict(type='area', temp=4200, intensity=12, size=[1.2, 0.6], dir=[0, -1, 0]),
    'screen': dict(type='area', temp=7500, intensity=3, size=[0.55, 0.32]),
    'street': dict(type='spot', temp=2400, intensity=120, angle=1.2, penumbra=0.7, radius=0.15),
    'neon': dict(type='tube', color=[1.0, 0.15, 0.5], intensity=10, length=1.5, radius=0.02),
    'worklight': dict(type='spot', temp=5000, intensity=80, angle=0.8, penumbra=0.4, radius=0.1),
}


def practical(name, **kw):
    return {**copy.deepcopy(PRACTICALS[name]), **kw}


def expand(name, over=None):
    if name not in PRESETS:
        raise KeyError(f'unknown lighting preset {name}; known: {", ".join(PRESETS)}')
    out = copy.deepcopy(PRESETS[name])
    for k, v in (over or {}).items():
        if k == 'azimuth' or k == 'elevation':
            if isinstance(out.get('sun'), dict):
                out['sun']['dir'][k + 'Deg'] = v
        elif isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = {**out[k], **v}
        else:
            out[k] = v
    return out
