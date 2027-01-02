"""Solver runs used by the flipbook recipes."""
SIMS = {
    'puff': dict(kind='puff', res=96, frames=24, seed=3),
    'wisp': dict(kind='wisp', res=80, frames=20, seed=5),
    'dust': dict(kind='dust', res=112, frames=24, seed=2),
    'kick': dict(kind='kick', res=80, frames=20, seed=4),
    'swirl': dict(kind='swirl', res=80, frames=40, seed=6, time=3.0),
    'steam': dict(kind='steam', res=64, frames=40, seed=7, time=2.5, pre=3),
}
