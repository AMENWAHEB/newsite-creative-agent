"""Premium sound design for the reel: a stereo score bed plus layered hits, risers,
tuned plucks and a shared reverb, all placed from src/beats.json.

Writes cache/score_raw.wav (48 kHz stereo). Master it with ffmpeg loudnorm afterwards.
Everything is synthesized here (seeded), except the transient layer of the big hits,
which comes from assets/sfx/drop.wav (Earshot).
"""
import json, os, wave
import numpy as np
from scipy import signal

SR = 48000
DUR = 15.0
N = int(SR * DUR)
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cues = {c['id']: c for c in json.load(open(os.path.join(root, 'src', 'beats.json')))['cues']}
rng = np.random.default_rng(7)

dry = np.zeros((N, 2))   # direct sound
send = np.zeros((N, 2))  # goes to the reverb
bed = np.zeros((N, 2))   # score bed, ducked under the big hits


def hz(name):
    names = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6,
             'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
    n, o = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o + 1) - 69) / 12)


def pan(x, p):  # p in [-1, 1], constant power
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1)


def add(buf, x, t, p=0.0):
    i = int(t * SR)
    if x.ndim == 1:
        x = pan(x, p)
    j0, j1 = max(i, 0), min(i + len(x), N)
    if j1 > j0:
        buf[j0:j1] += x[j0 - i:j1 - i]


def env_ar(n, a, r):
    e = np.ones(n)
    na, nr = int(a * SR), int(r * SR)
    if na: e[:na] = np.sin(np.linspace(0, np.pi / 2, na)) ** 2
    if nr: e[-nr:] *= np.cos(np.linspace(0, np.pi / 2, nr)) ** 2
    return e


def stft_noise(dur, mask_fn, seed):
    """Noise shaped by a time-varying spectral mask: mask_fn(times, freqs) -> gain."""
    n = int(dur * SR)
    x = np.random.default_rng(seed).standard_normal(n)
    f, t, Z = signal.stft(x, SR, nperseg=1024)
    Z *= mask_fn(t[None, :] / dur, f[:, None])
    _, y = signal.istft(Z, SR, nperseg=1024)
    y = y[:n]
    return y / (np.abs(y).max() + 1e-9)


# ---------- score bed ----------
def pad(notes, t0, t1, bright, gain, attack=0.7, release=0.9):
    n = int((t1 - t0) * SR)
    t = np.arange(n) / SR
    b = np.interp(t, [0, t[-1]], bright)  # brightness: how many harmonics speak
    out = np.zeros((n, 2))
    for ni, nm in enumerate(notes):
        f0 = hz(nm)
        for vi, (det, p) in enumerate([(-0.006, -0.7), (0.0, 0.0), (0.0065, 0.7)]):
            ph0 = rng.uniform(0, 2 * np.pi)
            v = np.zeros(n)
            for k in range(1, 25):
                if f0 * k > 9000: break
                w = np.exp(-(k - 1) / b) / k
                v += w * np.sin(k * (2 * np.pi * f0 * (1 + det) * t + ph0))
            # slow breathing so the pad feels alive
            v *= 1 + 0.12 * np.sin(2 * np.pi * (0.23 + 0.05 * vi + 0.03 * ni) * t + ph0)
            out += pan(v, p * (0.6 + 0.1 * ni % 3))
    out *= env_ar(n, attack, release)[:, None]
    out /= np.abs(out).max()
    add(bed, out * gain, t0)
    add(send, out * gain * 0.5, t0)


def sub(note, t0, t1, gain):
    n = int((t1 - t0) * SR)
    t = np.arange(n) / SR
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t)  # 2nd harmonic so phones hear it
    x = np.tanh(1.6 * x) * env_ar(n, 0.8, 0.8)
    add(bed, x * gain, t0)


pad(['D3', 'F3', 'A3', 'E4'], 0.0, 2.85, [1.2, 2.6], 0.30)
sub('D2', 0.0, 2.85, 0.20)
pad(['Bb2', 'D3', 'F3', 'A3'], 2.55, 5.85, [1.8, 3.4], 0.30)
sub('Bb1', 2.55, 5.85, 0.22)
pad(['F3', 'A3', 'C4', 'E4', 'G4'], 5.55, 10.05, [3.0, 5.5], 0.30)
sub('F2', 5.55, 10.05, 0.18)
pad(['C3', 'G3', 'D4', 'E4'], 9.75, 12.85, [3.5, 7.0], 0.28, attack=0.5)
sub('C2', 9.75, 12.85, 0.22)
pad(['F3', 'C4', 'E4', 'A4', 'G4'], 12.55, 15.0, [7.0, 4.0], 0.32, attack=0.25, release=1.6)
sub('F2', 12.55, 15.0, 0.18)

# heartbeat pulse under the hook and the problem section
def thump(f_hi=95, f_lo=42, dur=0.35, gain=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    f = f_lo + (f_hi - f_lo) * np.exp(-t / 0.05)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.09)
    return np.tanh(2 * x) * gain

for t in np.arange(0.55, 5.4, 0.8):
    add(dry, thump(gain=0.30), t)
    add(dry, thump(gain=0.18), t + 0.22)


# ---------- transitions ----------
def whoosh(dur, seed, up=True):
    def m(u, f):
        c = 300 * (25 ** (u if up else 1 - u))  # centre sweeps 300 Hz -> 7.5 kHz
        return np.exp(-0.5 * (np.log(f + 1) - np.log(c)) ** 2 / 0.55 ** 2)
    y = stft_noise(dur, m, seed)
    u = np.linspace(0, 1, len(y))
    y *= np.sin(np.pi * u) ** 2.5
    # move it across the stereo field
    a = (np.linspace(-0.8, 0.8, len(y)) + 1) * np.pi / 4
    return np.stack([y * np.cos(a), y * np.sin(a)], 1)


def riser(dur, seed):
    def m(u, f):
        c = 200 * (40 ** u)
        return np.exp(-0.5 * (np.log(f + 1) - np.log(c)) ** 2 / 0.7 ** 2)
    y = stft_noise(dur, m, seed)
    u = np.linspace(0, 1, len(y))
    t = u * dur
    tone = np.sin(2 * np.pi * np.cumsum(220 * 4 ** u) / SR) * 0.25
    y = (y + tone) * u ** 3
    y[-int(0.01 * SR):] *= np.linspace(1, 0, int(0.01 * SR))  # hard stop into the hit
    return y


for i, k in enumerate(['whoosh1', 'whoosh2', 'whoosh3', 'whoosh4']):
    w = whoosh(0.7, 10 + i)
    add(dry, w * 0.30, cues[k]['t'] - 0.42)
    add(send, w * 0.18, cues[k]['t'] - 0.42)


# ---------- reverse swell + big hits ----------
def load_wav(name):
    w = wave.open(os.path.join(root, 'assets', 'sfx', name + '.wav'))
    a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
    if w.getnchannels() == 2: a = a.reshape(-1, 2).mean(1)
    return a


def ir(dur=2.8, seed=3):
    n = int(dur * SR); t = np.arange(n) / SR
    chans = []
    for s in (seed, seed + 1):
        x = np.random.default_rng(s).standard_normal(n) * np.exp(-t / 0.55)
        sos = signal.butter(2, 6500, 'low', fs=SR, output='sos')
        x = signal.sosfilt(sos, x)
        x[:int(0.02 * SR)] = 0  # pre-delay
        chans.append(x / np.sqrt(np.sum(x ** 2)))
    return np.stack(chans, 1)

IR = ir()


def big_hit(t0, gain, with_swell=True):
    n = int(1.6 * SR); t = np.arange(n) / SR
    f = 38 + 40 * np.exp(-t / 0.08)
    boom = np.tanh(2.2 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.35))
    trans = load_wav('drop')
    body = boom * 0.9
    body[:len(trans)] += trans * 0.7
    air = stft_noise(1.6, lambda u, f: (f > 4000) * np.exp(-u * 6), 99) * 0.10
    x = body + air
    add(dry, x * gain, t0)
    add(send, x * gain * 0.35, t0)
    if with_swell:  # reverse reverb swell that lands exactly on the hit
        wet = np.stack([signal.fftconvolve(x[:int(0.4 * SR)], IR[:, c])[:int(1.2 * SR)] for c in (0, 1)], 1)
        sw = wet[::-1] * np.linspace(0, 1, len(wet))[:, None] ** 2
        sw /= np.abs(sw).max()
        add(dry, sw * gain * 0.35, t0 - len(sw) / SR)


big_hit(cues['hook_slam']['t'], 0.85, with_swell=False)
add(dry, riser(1.0, 21) * 0.30, cues['price_land']['t'] - 1.0)
big_hit(cues['price_land']['t'], 1.0)
big_hit(cues['logo']['t'], 0.65)


# ---------- tuned details ----------
def pluck(note, dur=0.9, bright=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    f = hz(note)
    x = (np.sin(2 * np.pi * f * t) + 0.35 * bright * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.08)
         + 0.12 * bright * np.sin(6 * np.pi * f * t) * np.exp(-t / 0.04))
    x *= np.exp(-t / 0.22) * (1 - np.exp(-t / 0.002))
    return x


def soft_click(f=2400, dur=0.05):
    n = int(dur * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * f * t) * np.exp(-t / 0.006)


def text_in(dur=0.28, seed=0):
    y = stft_noise(dur, lambda u, f: (f > 2500) * np.exp(-0.5 * ((u - 0.6) / 0.25) ** 2), seed)
    return y * np.sin(np.pi * np.linspace(0, 1, len(y)))


def muted_strike(seed):
    n = int(0.18 * SR); t = np.arange(n) / SR
    f = 90 + 120 * np.exp(-t / 0.02)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.05)
    nz = stft_noise(0.18, lambda u, ff: (ff < 1800) * np.exp(-u * 12), seed)
    return x * 0.8 + nz * 0.25


add(dry, text_in(seed=1) * 0.18, cues['hook_line']['t'] - 0.15, -0.2)
for i, k in enumerate(['prob1', 'prob2', 'prob3']):
    add(dry, text_in(seed=2 + i) * 0.16, cues[k]['t'] - 0.16, [-0.4, 0, 0.4][i])
for i, k in enumerate(['strike1', 'strike2', 'strike3']):
    s = muted_strike(30 + i)
    add(dry, s * 0.40, cues[k]['t'], [-0.3, 0, 0.3][i])
    add(send, s * 0.12, cues[k]['t'])

p = pluck('C5', 1.2) * 0.30
add(dry, p, cues['sol_title']['t']); add(send, p * 0.6, cues['sol_title']['t'])
add(send, text_in(0.5, 40) * 0.10, cues['card_in']['t'] - 0.25)
for i, (k, nt) in enumerate(zip(['chip1', 'chip2', 'chip3', 'chip4'], ['A4', 'C5', 'E5', 'G5'])):
    p = pluck(nt) * 0.26
    add(dry, p, cues[k]['t'], [-0.5, -0.15, 0.15, 0.5][i])
    add(send, p * 0.7, cues[k]['t'])

c = cues['count_start']
ticks = np.arange(c['t'], c['until'] - 1e-6, c['every'])
for i, t in enumerate(ticks):
    u = i / max(len(ticks) - 1, 1)
    add(dry, soft_click(1400 + 1400 * u) * (0.05 + 0.07 * u), t, 0.5 * np.sin(i * 1.7))
add(dry, text_in(seed=50) * 0.12, cues['price_sub']['t'] - 0.14)

for nt, dt in (('C5', 0.0), ('G5', 0.07)):
    p = pluck(nt, 0.8, 0.6) * 0.24
    add(dry, p, cues['cta_btn']['t'] + dt, 0.2 if dt else -0.2)
    add(send, p * 0.6, cues['cta_btn']['t'] + dt)


# ---------- mix ----------
duck = np.ones(N)
for k, depth in (('hook_slam', 0.5), ('price_land', 0.6), ('logo', 0.4)):
    i = int(cues[k]['t'] * SR); n = min(int(0.9 * SR), N - i)
    duck[i:i + n] -= depth * np.exp(-np.arange(n) / SR / 0.22)
bed *= duck[:, None]

wet = np.stack([signal.fftconvolve(send[:, c], IR[:, c])[:N] for c in (0, 1)], 1)
mix = dry + bed + wet * 0.9
# gentle glue: soft saturation, then a fade at the very end
mix = np.tanh(mix * 1.1) / 1.1
fade = int(0.35 * SR)
mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
mix /= np.abs(mix).max()
mix *= 10 ** (-1.5 / 20)

os.makedirs(os.path.join(root, 'cache'), exist_ok=True)
w = wave.open(os.path.join(root, 'cache', 'score_raw.wav'), 'wb')
w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((mix * 32767).astype(np.int16).tobytes())
print('score written', mix.shape)
