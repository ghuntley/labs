"""Which close-up model stands in for each shared car. Sizes match packs/world.py and props.py."""
from coachwork import CHROME

cp = lambda c: ('carpaint', c)
FLEET = {
    'hatch': ('family', 'steel', dict(L=3.65, W=1.6, H=1.36, belt=.88, hood=.95, boot=.22, rake=.55, rear=.42, paint='#9a2420', wr=.28, doors=2, cpil=.12, soft_=.15, cloth='#5a5048', seed=1)),
    'hatch2': ('family', 'trim', dict(L=4.0, W=1.68, H=1.4, belt=.9, hood=1.05, boot=.3, rake=.6, rear=.45, paint='#2c4a72', wr=.29, doors=4, cpil=.1, soft_=.4, cloth='#3e4450', seed=2)),
    'hatch3': ('family', 'alloy', dict(L=3.8, W=1.64, H=1.38, belt=.9, hood=1.0, boot=.25, rake=.7, rear=.5, paint='#d6d4ca', wr=.29, doors=2, drop=.2, soft_=.9, bump=cp('#d6d4ca'), spoiler=True, fog=True, cloth='#3a3a3e', bars=2, seed=3)),
    'saloon': ('family', 'trim', dict(L=4.5, W=1.74, H=1.4, belt=.9, hood=1.25, boot=.95, rake=.65, rear=.6, paint='#3a4a5c', wr=.3, doors=4, style='saloon', soft_=.35, cloth='#6a645a', seed=4)),
    'saloon2': ('family', 'alloy', dict(L=4.6, W=1.76, H=1.42, belt=.92, hood=1.3, boot=1.0, rake=.75, rear=.7, paint='#5a1a24', wr=.31, drop=.2, soft_=.95, bump=cp('#5a1a24'), style='saloon', bright=True, trim=CHROME, cloth='#8a7c68', seed=5)),
    'estate': ('family', 'steel', dict(L=4.6, W=1.72, H=1.45, belt=.92, hood=1.2, boot=.15, rake=.6, rear=.25, paint='#7a6a4a', wr=.3, rails=True, style='estate', soft_=.25, cloth='#5a4636', seed=6)),
    'cab': ('cab', 'cab', dict(L=4.58, W=1.74, wr=.33)),
    'cab_open': ('cab', 'cab', dict(L=4.58, W=1.74, wr=.33, open_=True)),
    'whitevan': ('van', 'steel', dict(L=4.9, W=1.96, wr=.33)),
    # the older parked cars
    'rover': ('family', 'trim', dict(L=4.6, W=1.78, H=1.4, hood=1.4, boot=1.0, rake=.6, rear=.55, paint='#3a4a44', wr=.31, style='saloon', soft_=.5, bright=True, trim=CHROME, cloth='#7a6a50', seed=7)),
    'car3': ('family', 'steel', dict(L=4.0, W=1.7, H=1.5, paint='#b0a080', hood=.95, boot=.4, rake=.7, rear=.4, wr=.31, soft_=.6, seed=11)),
    'renault': ('like', 'trim', ('hatch2', '#7a2a24')),
    'citizen': ('like', 'steel', ('hatch', '#3c5680')),
    'car2': ('like', 'trim', ('saloon', '#8a8c90')),
    'van2': ('van', 'steel', dict(L=4.8, W=1.9, wr=.33, paint='#a8a89e', sign=False)),
    'van': ('like', 'steel', ('van2', '#1c1d20')),
    'n_cab': ('like', 'cab', ('cab', '#0e0f12')),
    'n_hatch': ('like', 'trim', ('hatch2', '#b8b4a8')),
    'n_hatch2': ('like', 'steel', ('hatch', '#8a1c18')),
    'n_saloon': ('like', 'trim', ('saloon', '#2a3e5a')),
    'n_estate': ('like', 'steel', ('estate', '#6a5a3a')),
}
