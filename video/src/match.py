"""music.json + scene plan -> slots.json: which role starts at which moment of this track."""
import numpy as np
from common import *

def candidates(m, step):
    c = {}
    for e in m["events"]:
        x = c.setdefault(round(e["t"], 2), dict(t=e["t"], types=set(), strength=0, precision=e["precision"], ids=[]))
        x["types"].add(e["type"]); x["strength"] = max(x["strength"], e["strength"]); x["ids"].append(e["id"])
        if e.get("after_silence"): x["types"].add("after_silence")
    beats = [b["t"] for b in m["beats"] if b["reliable"]]; t = m["start"] + step
    while t < m["end"]:
        near = min(beats, key=lambda b: abs(b - t), default=None); u = near if near and abs(near - t) < step / 5 else t
        c.setdefault(round(u, 2), dict(t=u, types=set(), strength=0, precision="soft", ids=[])); t += step
    return sorted(c.values(), key=lambda x: x["t"])

def fit(role, x):
    want = ROLES[role][2]; got = [want[k] for k in x["types"] if k in want]
    return max(got) if got else (.5 if x["types"] else 0)

def place(roles, needs, cand, a, b, pins):
    """Best increasing set of start times between a and b (dynamic programming)."""
    L = b - a; n = len(roles)
    sh = np.array([ROLES[r][0] / (roles.count("step") if r == "step" else 1) for r in roles]); sh = sh / sh.sum()
    ideal = a + L * np.r_[0, np.cumsum(sh)[:-1]]
    C = [x for x in cand if a < x["t"] < b] + [dict(t=t, types={"pinned"}, strength=0, precision="sharp", ids=["override"]) for t in pins.values()]
    T = np.array([x["t"] for x in C])
    def gain(i):
        g = np.array([.6 * fit(roles[i], x) + .4 * x["strength"] for x in C]) * ROLES[roles[i]][3] - 8 * ((T - ideal[i]) / L) ** 2
        g[T + sum(needs[i:]) > b + .1] = -np.inf
        if i in pins: g[:] = -np.inf; g[len(C) - len(pins) + list(pins).index(i)] = 0
        return g
    def link(i, d):                   # lasting d seconds: too short is impossible, over twice the ideal costs points
        return np.where(d < needs[i] - .05, -np.inf, -np.maximum(0, d / max(sh[i] * L, needs[i]) - 2) * 1.5)
    G = [None] + [gain(i) for i in range(1, n)]
    best = G[1] + link(0, T - a); back = [None, None]
    for i in range(2, n):
        M = best[:, None] + link(i - 1, T[None] - T[:, None]); back.append(M.argmax(0)); best = M.max(0) + G[i]
    best = best + link(n - 1, b - T)
    if not np.isfinite(best).any(): return None
    j = int(best.argmax()); score = float(best[j]); pick = [j]
    for i in range(n - 1, 1, -1): j = int(back[i][j]); pick.append(j)
    pick = pick[::-1]; out = [dict(role=roles[0], t=a, why="start", precision="sharp", strength=1, runner_up=None)]
    for i, j in enumerate(pick, 1):
        before = out[-1]["t"]; after = T[pick[i]] if i < n - 1 else b
        alt = G[i] + link(i - 1, T - before) + link(i, after - T); alt[abs(T - T[j]) < .3] = -np.inf
        x = C[j]; out.append(dict(role=roles[i], t=x["t"], why="+".join(sorted(x["types"])) or "even spacing", precision=x["precision"], strength=x["strength"],
                                  runner_up=round(float(T[alt.argmax()]), 3) if np.isfinite(alt).any() else None))
    return score, out

def match(m, story, ov=None):
    scenes = story["scenes"]; ov = ov or {}; full = m["end"] - m["start"]; notes = []
    screens = {s["screen"] for c in scenes for s in c["shots"] if s.get("screen")}
    want = story.get("video", {}).get("length", "auto")
    L = min(full, 240, 10 * len(screens) + 20) if want == "auto" else full if want == "full" else min(full, float(want))
    keep = list(range(len(scenes)))
    need = lambda: sum(scene_need(scenes[i]["role"], scenes[i]["shots"]) for i in keep)
    for r in DROP_ORDER:
        if need() <= L * .95: break
        gone = [i for i in keep if scenes[i]["role"] == r]
        if gone: keep = [i for i in keep if i not in gone]; notes.append(f"scene '{r}' removed: the music is too short for it")
    while need() > L * .95:
        st = [i for i in keep if scenes[i]["role"] == "step"]
        if len(st) < 2: fail(f"the essential shots need {need():.0f} s but only {L:.0f} s of music are available. Use longer music or fewer priority 1 shots")
        i = min(st, key=lambda i: (sum(s.get("priority", 2) == 1 for s in scenes[i]["shots"]), -i))
        keep.remove(i); notes.append(f"step scene {i + 1} removed: the music is too short for it")
    roles = [scenes[i]["role"] for i in keep]; needs = [scene_need(scenes[i]["role"], scenes[i]["shots"]) for i in keep]
    names, count = [], 0
    for r in roles:
        if r == "step": count += 1; names.append(f"step_{count}")
        else: names.append(r)
    for k in ov:
        if k not in names: fail(f"overrides.yaml names '{k}', which is not in this video ({', '.join(names)})")
    pins = {names.index(k): float(v["at"]) for k, v in ov.items() if "at" in v}
    wins = [(m["start"], m["end"])] if L >= full * .97 else []
    if not wins:
        for a in [s["start"] for s in m["sections"]]:
            if a + L <= m["end"]: wins.append((a, a + L))
            if .85 * L <= m["end"] - a <= 1.15 * L: wins.append((a, m["end"]))
        wins = wins or [(m["end"] - L, m["end"])]
    res = []
    for step in (1, .5, .1):                                    # finer even points only if nothing fits
        cand = candidates(m, step)
        for a, b in wins:
            r = place(roles, needs, cand, a, b, pins)
            if r: res.append((r[0] + (.3 if b == m["end"] else 0), a, b, r[1]))
        if res: break
    if not res: fail("the roles cannot be placed on this track with these overrides and minimum lengths")
    score, a, b, slots = max(res, key=lambda r: (round(r[0], 6), -r[1]))
    for i, s in enumerate(slots):
        off = ov.get(names[i], {}).get("offset_ms", 0) / 1000 if i else 0
        s.update(name=names[i], scene=keep[i], music_t=round(s["t"] + off, 3), t=round(s["t"] + off - a, 3), strength=round(float(s["strength"]), 3))
    if max((e["strength"] for e in m["events"] if e["type"] == "rise"), default=0) < .5: notes.append("few strong moments in this music: the sync will feel loose")
    return dict(music=m["id"], excerpt=[round(a, 3), round(b, 3)], ending="natural" if b == m["end"] else "faded", length=round(b - a, 3), score=round(float(score), 3), slots=slots, notes=notes)

def go():
    from compile import check
    p = Project(); check(p.story(), p)                         # mistakes in the plan are reported before anything else
    s = match(load(p.path("music.json")), p.story(), p.overrides()); save(p.path("slots.json"), s)
    print(f"match: {s['length']:.1f} s from {s['excerpt'][0]:.1f} s, score {s['score']}")
    for x in s["slots"]: print(f"  {x['name']:9s} {int(x['t']//60)}:{x['t']%60:05.2f}  music {x['music_t']:7.2f}  {x['why']} ({x['precision']})" + (f", else {x['runner_up']}" if x["runner_up"] else ""))
    for n in s["notes"]: print("  note:", n)
if __name__ == "__main__": main(go)
