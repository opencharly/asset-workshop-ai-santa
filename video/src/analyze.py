"""MP3 -> music.wav + music.json. Pure measurement; every threshold is relative to the track itself."""
import subprocess, warnings
import numpy as np, librosa, soundfile as sf
from scipy.signal import find_peaks
from scipy.ndimage import uniform_filter1d
from common import *
warnings.filterwarnings("ignore")
SR, HOP = 24000, 240                 # 10 ms steps
VERSION = 5

def decode(src, wav):
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", str(wav)], capture_output=True, text=True)
    if r.returncode: fail(f"ffmpeg cannot read {src}: {r.stderr.strip()[:200]}")

def rank(x): return np.argsort(np.argsort(x)) / max(1, len(x) - 1)

def analyze(y):
    dur = len(y) / SR
    if dur < 25: fail(f"the track is {dur:.1f} s long; at least 25 s are needed")
    n = len(y) // HOP
    c = np.concatenate([[0], np.cumsum(y.astype(np.float64) ** 2)])
    def power(a, b):                 # mean power between two times (arrays, seconds)
        a = np.clip((np.asarray(a) * SR).astype(int), 0, len(y)); b = np.clip((np.asarray(b) * SR).astype(int), 0, len(y))
        return (c[b] - c[a]) / np.maximum(1, b - a)
    t = np.arange(n) * HOP / SR
    P = power(t - .01, t + .01)
    if P.max() < 1e-9: fail("the track is silent")
    med = 10 * np.log10(np.median(P[P > P.max() * 1e-6]))
    dB = lambda p: np.maximum(10 * np.log10(np.asarray(p) + 1e-12) - med, -40)
    loud = dB(P)
    smooth = dB(power(t - .5, t + .5))
    audible = np.flatnonzero(smooth > -30)
    start, end = max(0, t[np.flatnonzero(loud > -30)[0]] - .3), min(dur, t[audible[-1]] + .5)

    # change in loudness, short and sustained; edges of the track don't count as change
    def change(x):
        x = np.asarray(x, float); out = 0
        for w in (1, 4):
            out = out + .5 * (dB(power(x + .02, np.minimum(x + w, dur))) - dB(power(np.maximum(x - w, 0), x - .02)))
        return np.where((x < start + 1) | (x > end - .5), 0, out)
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP * 5))
    mel = librosa.feature.melspectrogram(S=S**2, sr=SR, n_mels=64)
    F = np.vstack([librosa.util.normalize(librosa.feature.mfcc(S=librosa.power_to_db(mel), sr=SR, n_mfcc=13)[1:], axis=1),
                   .5 * librosa.feature.chroma_stft(S=S**2, sr=SR)])      # 50 ms steps
    fc = np.cumsum(np.pad(F, ((0, 0), (1, 0))), axis=1)
    def tone(x):
        i = np.clip((np.asarray(x) * 20).astype(int), 0, F.shape[1]); a = np.maximum(i - 40, 0); b = np.minimum(i + 40, F.shape[1])
        l = (fc[:, i] - fc[:, a]) / np.maximum(1, i - a); r = (fc[:, b] - fc[:, i]) / np.maximum(1, b - i)
        return np.linalg.norm(l - r, axis=0)

    env = librosa.onset.onset_strength(y=y, sr=SR, hop_length=HOP, n_fft=1024)[:n]
    def refine(x):                   # exact start of the sound: steepest rise within 60 ms
        g = x + np.arange(-.06, .06, .0025)
        g = g[g > .02]
        d = dB(power(g, g + .012)) - dB(power(g - .012, g))
        i = int(np.argmax(d)); return float(g[i]), float(d[i])
    pk, _ = find_peaks(env, distance=20, prominence=np.percentile(env, 60) * .5 + 1e-6)
    pk = pk[(t[pk] >= start) & (t[pk] <= end)]
    events = []
    if len(pk):
        R = [refine(t[i]) for i in pk]; T = np.array([r[0] for r in R]); J = change(T); O = env[pk]; Q = tone(T)
        part = lambda v, floor=1e-9: .5 * rank(v) + .5 * v / max(v.max(), floor)
        up = np.maximum(J, 0)            # one entrance = one event: neighbours of a bigger rise count less
        up = np.array([u if u >= up[abs(T - x) <= 1.5].max() - 1e-9 else .3 * u for u, x in zip(up, T)])
        s = .5 * part(up, 3) + .3 * part(O) + .2 * part(Q)
        s = s / s.max()
        keep = set(np.argsort(-s)[:max(12, int(dur / 2))])
        for a in np.arange(start, end, 8):                          # quiet passages need moments too
            i = np.flatnonzero((T >= a) & (T < a + 8)); keep |= set(i[np.argsort(-s[i])[:4]])
        lim = max(3, .35 * up.max())
        last = 0
        for k in range(len(T)):
            if k in keep: events.append(dict(t=T[k], type="rise" if up[k] >= lim else "hit", strength=s[k], sharp=R[k][1] >= 6))
        big = [k for k in range(len(T)) if s[k] >= np.median(s)]
        last = T[big[-1]]
    hits = np.array([e["t"] for e in events]) if events else np.array([])
    power_of = np.array([e["strength"] for e in events])
    def near(x, d):                  # the strongest hit within d seconds
        i = np.flatnonzero(abs(hits - x) <= d) if len(hits) else []
        return float(hits[i[np.argmax(power_of[i])]]) if len(i) else None

    g = np.arange(start + 1, end - 1, .1); jc = change(g)
    dp, _ = find_peaks(-jc, height=3, distance=30)
    if len(dp):
        m = jc[dp].min()
        for i in dp: events.append(dict(t=g[i], type="drop", strength=.4 + .6 * jc[i] / m, sharp=False))

    q = (loud < -20).astype(int); e = np.flatnonzero(np.diff(np.r_[0, q, 0]))
    for a, b in zip(e[::2], e[1::2]):
        if (b - a) * .01 >= .3 and t[a] > start + .5 and t[min(b, n - 1)] < end - 1:
            u = refine(b * .01)[0]
            events.append(dict(t=a * .01, end=u, type="silence", strength=.8, sharp=True))
            ev = [x for x in events if x["type"] in ("hit", "rise") and abs(x["t"] - u) < .15]
            if ev: ev[0]["after_silence"] = True
            else: events.append(dict(t=u, type="hit", strength=.8, sharp=True, after_silence=True))

    # sections: similar harmony and tone colour, half-second blocks
    B = np.stack([F[:, i:i + 10].mean(1) for i in range(0, F.shape[1] - 10, 10)], 1)
    B = np.vstack([B, smooth[np.clip((np.arange(B.shape[1]) * 50), 0, n - 1)][None] / 20])
    k = int(np.clip(round(dur / 12), 3, 30))
    bounds = [i * .5 for i in librosa.segment.agglomerative(uniform_filter1d(B, 5, axis=1), k)]
    bounds = [near(x, 1) or x for x in bounds if start + 2 < x < end - 2]
    bounds = [start] + [x for i, x in enumerate(sorted(set(bounds))) if i == 0 or x - sorted(set(bounds))[i - 1] > 2] + [end]
    sections = []
    for a, b in zip(bounds, bounds[1:]):
        i = (t >= a) & (t < b); sections.append(dict(start=a, end=b, loudness=float(dB(P[i].mean()))))
        if a > start: events.append(dict(t=a, type="section", strength=.5, sharp=near(a, .02) is not None))
        m = uniform_filter1d(P[i], 10); x = t[i][int(np.argmax(m))]
        events.append(dict(t=near(x, .3) or x, type="peak", strength=0, _p=float(m.max()), sharp=near(x, .3) is not None))
    top = max(x["_p"] for x in events if "_p" in x)
    for x in events:
        if "_p" in x: x["strength"] = float(np.clip(1 + (10 * np.log10(x.pop("_p") / top)) / 20, 0, 1))

    # ending
    g = np.arange(start, min(end, dur - .5), .1); s1 = dB(power(g - .5, g + .5)); tail = np.flatnonzero(s1 >= -6)
    f0 = g[tail[-1]] if len(tail) else end
    seg = s1[g >= f0]
    if len(seg) >= 20 and seg[0] - seg[-1] >= 18 and np.corrcoef(np.arange(len(seg)), seg)[0, 1] < -.8:
        ending = dict(type="fade", start=float(near(f0, .5) or f0)); events.append(dict(t=ending["start"], type="fade", strength=.8, sharp=False))
    else:
        ending = dict(type="hard", start=float(last if len(pk) else end)); events.append(dict(t=ending["start"], type="last_hit", strength=.8, sharp=True))

    # beats, following tempo changes
    beats = []
    if len(pk) > 8:
        tempo = librosa.feature.tempo(onset_envelope=env, sr=SR, hop_length=HOP, aggregate=None, ac_size=6)
        tempo = uniform_filter1d(np.asarray(tempo, float), 300)
        _, bf = librosa.beat.beat_track(onset_envelope=env, sr=SR, hop_length=HOP, bpm=tempo, tightness=80, trim=False)
        bt = t[np.clip(bf, 0, n - 1)]; pt = t[pk]; on = np.zeros(len(bt), bool)
        for i, x in enumerate(bt):
            j = np.argmin(abs(pt - x))
            if abs(pt[j] - x) <= .07: bt[i] = refine(pt[j])[0]; on[i] = True
        for i, x in enumerate(bt):
            w = abs(bt - x) <= 4; d = np.diff(bt[w])
            ok = len(d) >= 4 and np.mean(abs(d / np.median(d) - 1) < .1) >= .8 and on[w].mean() >= .6 and start <= x <= end
            beats.append(dict(t=float(x), reliable=bool(ok)))
    events.sort(key=lambda x: x["t"])
    out = []
    for i, x in enumerate(events):
        z = dict(id=f"e{i}", t=round(float(x["t"]), 3), type=x["type"], strength=round(float(np.clip(x["strength"], 0, 1)), 3), precision="sharp" if x["sharp"] else "soft")
        if "end" in x: z["end"] = round(x["end"], 3)
        if x.get("after_silence"): z["after_silence"] = True
        out.append(z)
    return dict(version=VERSION, duration=round(dur, 3), start=round(float(start), 3), end=round(float(end), 3), ending=ending, events=out,
                sections=[{k: round(float(v), 3) for k, v in s.items()} for s in sections], beats=[dict(t=round(b["t"], 3), reliable=b["reliable"]) for b in beats])

def run(p):
    out, wav = p.path("music.json"), p.path("music.wav")
    if out.exists() and wav.exists() and load(out).get("version") == VERSION: return load(out)
    decode(p.music, wav)
    y = librosa.load(wav, sr=SR, mono=True)[0]
    m = dict(id=p.id, file=p.music.name, **analyze(y)); save(out, m); return m

def go():
    p = Project(); m = run(p); b = m["beats"]
    print(f"analyze: {p.music.name} ({p.id}), {m['duration']:.1f} s, {len(m['events'])} events, {len(m['sections'])} sections, "
          f"{sum(x['reliable'] for x in b)}/{len(b)} reliable beats, {m['ending']['type']} ending")
if __name__ == "__main__": main(go)
