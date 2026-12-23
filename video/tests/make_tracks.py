"""Generates test music with known times. truth.json holds the planted moments."""
import json, subprocess, sys
from pathlib import Path
import numpy as np, soundfile as sf
SR = 44100; rng = np.random.default_rng(7)
OUT = Path(__file__).parent / "tracks"; OUT.mkdir(exist_ok=True); truth = {}

def note(f, d, a=1., harm=4):
    t = np.arange(int(d * SR)) / SR
    return a * sum(np.sin(2*np.pi*f*k*t) / k for k in range(1, harm + 1)) * np.exp(-3*t/d) * np.minimum(1, t/.004)
def drum(a=1.):
    t = np.arange(int(.18 * SR)) / SR
    return a * (np.sin(2*np.pi*(55*t + 6*(1-np.exp(-t*40)))) + .25*rng.normal(size=len(t))*np.exp(-t*60)) * np.exp(-t*22)
def put(y, x, t):
    i = int(round(t * SR)); n = min(len(x), len(y) - i)
    if n > 0: y[i:i+n] += x[:n]
def out(name, y, **tr):
    y = y / abs(y).max() * .8; w = OUT / f"{name}.wav"; sf.write(w, y, SR)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(w), "-b:a", "192k", str(OUT / f"{name}.mp3")], check=True); w.unlink()
    truth[name] = dict(duration=len(y) / SR, **tr)
CH = [[220, 277, 330], [196, 247, 294], [175, 220, 262], [262, 330, 392]]
def music(d, beats, level, chord_every=8, harm=lambda t: 4):
    y = np.zeros(int(d * SR))
    for i, t in enumerate(beats):
        a = level(t)
        if a <= 0: continue
        put(y, drum(a), t)
        for f in CH[(i // chord_every) % 4]: put(y, note(f * (1 + (i % 2)), .45, .25 * a, harm(t)), t)
    return y

b = np.arange(1, 59, .5)
out("entrance", music(60, b, lambda t: .15 if t < 37 else 1), climax=37.0, beats=b.tolist(), ending="hard")
iv, t, b = [], 1., []
while t < 68: b.append(t); t += 60 / (90 + 40 * t / 68)
y = music(70, b, lambda t: .2 if t < b[int(len(b)*.6)] else 1); g = np.ones(len(y)); k = int(60*SR); g[k:] = 10 ** (-np.linspace(0, 2.2, len(y)-k)); 
out("tempo_drift", y * g, climax=b[int(len(b)*.6)], beats=b, ending="fade")
b = np.arange(1, 59, .5)
out("silence_hit", music(60, b, lambda t: 0 if 32 <= t < 34 else .3 if t < 38 else 1), silence_hit=34.0, climax=38.0, beats=b.tolist(), ending="hard")
t = np.arange(70 * SR) / SR
out("ambient", sum(np.sin(2*np.pi*f*t + 3*np.sin(.11*t*i)) * (.6 + .4*np.sin(2*np.pi*t/(17+5*i))) for i, f in enumerate([110, 165, 220, 277, 330], 1)))
b = np.arange(.5, 71.5, .5); y = np.concatenate([music(12, np.arange(0, 12, .5), lambda t: 1, 4, lambda t, k=k: [2, 9, 4, 14, 1, 7][k]) / 1 for k in range(6)])
out("constant", np.tanh(y * 2), sections=[12, 24, 36, 48, 60])
out("short", music(26, np.arange(.5, 25.5, .5), lambda t: .2 if t < 14 else 1), climax=14.0)
out("long", music(600, np.arange(1, 598, .5), lambda t: [.2, .5, .3, 1, .4, .2, .8, .3, 1, .5][int(t // 60)]), ending="hard")
json.dump(truth, open(OUT / "truth.json", "w"))
