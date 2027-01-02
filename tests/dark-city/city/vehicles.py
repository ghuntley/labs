"""Every vehicle in assets/city/vehicles.bin."""
from cars import car40, car50
from coaches import bus, truck, train
from boats import boat, ferry

V = dict(ao_dist=0.7, lo=True)
BIG = dict(ao_dist=1.2, lo=True)
MODELS = {
    'sedan': (lambda: car40('sedan'), V),
    'sedan30': (lambda: car40('sedan30', old=True), V),
    'sedan50': (lambda: car50('sedan50'), V),
    'cab': (lambda: car50('cab', 'cab'), V),
    'police': (lambda: car50('police', 'police'), V),
    'bus': (bus, BIG),
    'truck': (truck, BIG),
    'truckFlat': (lambda: truck('truckFlat', 'flat'), BIG),
    'fireTruck': (lambda: truck('fireTruck', 'fire'), dict(ao_dist=1.0)),
    'train': (train, dict(ao_dist=1.2, lo=True)),
    'boat': (boat, dict(ao_dist=0.6, ground=False)),
    'ferry': (ferry, dict(ao_dist=3.0, ground=False, lo=True)),
}
