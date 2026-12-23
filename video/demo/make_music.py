"""Composes and synthesises the demo track. Original music, made from numbers; it has the licence of this repository."""
import subprocess
from pathlib import Path
import numpy as np, soundfile as sf
SR, BPM = 44100, 112; B = 60 / BPM; rng = np.random.default_rng(3); N = int(100 * SR); y = np.zeros((N, 2))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def add(x, t, pan=0., g=1.):
    i = int(t * SR); n = min(len(x), N - i)
    if n > 0: y[i:i+n, 0] += g * x[:n] * (1 - pan) ; y[i:i+n, 1] += g * x[:n] * (1 + pan)
def pluck(m, d=.9): t = np.arange(int(d*SR))/SR; f = hz(m); return sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(3+2.2*k))/k**1.2 for k in range(1, 8))*np.minimum(1, t/.003)
def pad(m, d): t = np.arange(int(d*SR))/SR; f = hz(m); return sum(np.sin(2*np.pi*f*(1+e)*k*t+k*e*900)/k**1.6 for k in range(1, 7) for e in (-.0025, .0025))*np.minimum(1, t/.12)*np.minimum(1, (d-t)/.25)*.3
def kick(): t = np.arange(int(.28*SR))/SR; return np.sin(2*np.pi*(48*t+5.5*(1-np.exp(-t*32))))*np.exp(-t*13)
def hat(d=30): t = np.arange(int(.12*SR))/SR; x = rng.normal(size=len(t)); return np.diff(x, prepend=0)*np.exp(-t*d*2)
def snare(): t = np.arange(int(.22*SR))/SR; return (rng.normal(size=len(t))*.6+np.sin(2*np.pi*185*t))*np.exp(-t*19)
def crash(): t = np.arange(int(2.4*SR))/SR; return np.diff(rng.normal(size=len(t)), prepend=0)*np.exp(-t*1.9)
CH = [(48, 60, 64, 67, 71), (45, 57, 60, 64, 67), (41, 57, 60, 65, 69), (43, 55, 59, 62, 67)]; ARP = [1, 3, 2, 4, 3, 2, 4, 3]
#        first bar, bars, arp, pad, bass, kick, snare+hat, lead
PARTS = [(0, 4, .22, .0, .0, 0, 0, 0), (4, 6, .32, .16, .25, .45, 0, 0), (10, 6, .36, .2, .35, .6, .16, 0), (16, 6, .4, .24, .4, .7, .24, .16), (22, 3, .16, .22, 0, 0, 0, 0),
         (26, 9, .5, .42, .62, 1., .42, .4), (35, 5, .34, .22, .3, .5, .12, .16), (40, 4, .22, .2, 0, 0, 0, 0)]
MEL = [76, 79, 83, 84, 83, 79, 76, 74]
for a, n, arp, pd, bs, kk, sn, ld in PARTS:
    for b in range(a, a + n):
        c = CH[b % 4]; t0 = .4 + b * 4 * B
        for i in range(8):
            if arp: add(pluck(c[ARP[i]] + 12), t0 + i * B / 2, .35 * (-1) ** i, arp)
        if pd: [add(pad(m, 4 * B), t0, p, pd) for m, p in zip(c[1:], (-.4, .3, -.1, .4))]
        for i in range(4):
            if bs: add(pluck(c[0] - 12 + (12 if i == 3 else 0), .7), t0 + i * B, 0, bs * 1.4)
            if kk: add(kick(), t0 + i * B, 0, kk)
            if sn: add(hat(), t0 + (i + .5) * B, .3, sn * .6)
            if sn and i % 2: add(snare(), t0 + i * B, 0, sn)
        if ld: [add(pluck(MEL[(b * 2 + i) % 8], 1.3), t0 + i * 2 * B, .15, ld) for i in range(2)]
    if arp >= .3: add(crash(), .4 + a * 4 * B, 0, .1 + .35 * (ld > .3))
hit = .4 + 25 * 4 * B + 2 * B                                        # after a short silence: one hit, then the main part
add(kick(), hit, 0, 1.); [add(pad(m, 1.6 * B), hit, 0, .4) for m in CH[3][1:]]
for a, b in ((.4 + 25 * 4 * B, hit),): y[int(a*SR):int(b*SR)] *= 0
e = .4 + 44 * 4 * B; i = int((e - 7) * SR); y[i:] *= (10 ** (-np.linspace(0, 3, N - i)))[:, None]
y = np.tanh(y / np.percentile(abs(y), 99.8) * .9); y = y[:int((e + 1.) * SR)] * .85
w = Path(__file__).parent / "music.wav"; sf.write(w, y, SR)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(w), "-b:a", "192k", "-metadata", "title=Parcelle demo track", str(w.with_suffix(".mp3"))], check=True); w.unlink()
