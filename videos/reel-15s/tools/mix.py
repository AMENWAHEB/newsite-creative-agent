"""Mix assets/sfx/*.wav at the cue times in src/beats.json -> cache/mix_raw.wav (48 kHz mono).
Then: ffmpeg -i cache/mix_raw.wav -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 48000 -ac 2 cache/mix.wav
"""
import json, wave, sys, os
import numpy as np

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
b = json.load(open(os.path.join(root, 'src', 'beats.json')))
SR = 48000
out = np.zeros(int(SR * 15.0))
cache = {}

def load(name):
    if name not in cache:
        w = wave.open(os.path.join(root, 'assets', 'sfx', name + '.wav'))
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
        if w.getnchannels() == 2:
            a = a.reshape(-1, 2).mean(1)
        cache[name] = a
    return cache[name]

def place(a, t):
    i = int(t * SR)
    n = min(len(a), len(out) - i)
    if n > 0:
        out[i:i + n] += a[:n]

for c in b['cues']:
    if c['sfx'] == 'ticks':  # a run of ticks every `every` s until `until`
        a = load('tick') * 10 ** (c['db'] / 20)
        t = c['t']
        while t < c['until'] - 1e-6:
            place(a, t)
            t += c['every']
    else:
        place(load(c['sfx']) * 10 ** (c['db'] / 20), c['t'])

out = out / np.abs(out).max() * 10 ** (-3 / 20)
os.makedirs(os.path.join(root, 'cache'), exist_ok=True)
w = wave.open(os.path.join(root, 'cache', 'mix_raw.wav'), 'wb')
w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((out * 32767).astype(np.int16).tobytes())
print('cues', len(b['cues']))
