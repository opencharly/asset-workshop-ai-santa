"""make test. Everything is checked on several kinds of music; no expected time may come from src/."""
import copy, json, re, shutil, subprocess, sys
from pathlib import Path
import cv2, numpy as np, pytest, yaml
ROOT = Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT / "src")); TRACKS = ROOT / "tests" / "tracks"
import analyze, compile as comp, match as mt, render, verify
from common import *
if not (TRACKS / "truth.json").exists(): subprocess.run([sys.executable, str(ROOT / "tests/make_tracks.py")], check=True)
TRUTH = json.loads((TRACKS / "truth.json").read_text()); NAMES = list(TRUTH)
if not (ROOT / "demo/assets/screens/01_questions.png").exists(): subprocess.run([sys.executable, str(ROOT / "demo/make_screens.py")], check=True)

@pytest.fixture(scope="session")
def home(tmp_path_factory):
    d = tmp_path_factory.mktemp("project"); shutil.copytree(ROOT / "demo", d / "p", ignore=shutil.ignore_patterns("build")); return d / "p"
def project(home, track, q="preview"):
    p = Project([str(TRACKS / f"{track}.mp3" if track in TRUTH else track), "--project", str(home), "--quality", q]); p.logo = comp.logo(p); return p
def plan(home, track, story=None, ov=None):
    p = project(home, track); m = analyze.run(p); st = story or p.story(); comp.check(st, p); s = mt.match(m, st, ov); return p, m, s, comp.compile_story(m, s, st, p)
def stage(name, home, track, *a, ok=True):
    r = subprocess.run([sys.executable, str(ROOT / f"src/{name}.py"), str(TRACKS / f"{track}.mp3"), "--project", str(home), *a], capture_output=True, text=True)
    assert (r.returncode == 0) == ok, r.stdout + r.stderr; return r.stdout + r.stderr
def build(home, track):
    return [stage(n, home, track, "--quality", "preview") for n in ("analyze", "match", "compile", "layers", "render", "mux", "verify")]

# ---- music
@pytest.mark.parametrize("n", NAMES)
def test_known_moments_are_found(home, n):
    m = analyze.run(project(home, n)); t = np.array([e["t"] for e in m["events"] if e["type"] in ("hit", "rise")]); v = TRUTH[n]
    for k in ("climax", "silence_hit"):
        if k in v: assert abs(t - v[k]).min() < .05
    if "beats" in v: b = np.array([x["t"] for x in m["beats"] if x["reliable"]]); assert np.percentile([abs(b - x).min() for x in v["beats"][4:-4]], 95) < .07
    if "ending" in v: assert m["ending"]["type"] == v["ending"]
    if "sections" in v: s = np.array([x["start"] for x in m["sections"]]); assert sum(abs(s - x).min() < 1 for x in v["sections"]) >= 3
def test_too_short_is_refused():
    with pytest.raises(Stop, match="at least 25 s"): analyze.analyze(np.ones(24000 * 10))

# ---- placing the story
@pytest.mark.parametrize("n", NAMES)
def test_one_plan_fits_every_track(home, n):
    p, m, s, t = plan(home, n); sl = s["slots"]; ends = [x["t"] for x in sl[1:]] + [s["length"]]; st = p.story()["scenes"]
    for x, e in zip(sl, ends): assert e - x["t"] >= scene_need(x["role"], st[x["scene"]]["shots"]) - .11
    assert [x["role"] for x in sl][-1] == "close" and {"intro", "step", "tap", "reveal"} <= {x["role"] for x in sl}
    q = t["shots"]; assert q[0]["start"] == 0 and q[-1]["end"] == t["frames"] and all(a["end"] == b["start"] for a, b in zip(q, q[1:]))
    for x in q:
        for e in x["elements"]: assert x["start"] <= e["start"] < e["end"]
@pytest.mark.parametrize("n", ["entrance", "tempo_drift", "silence_hit"])
def test_result_lands_on_the_climax(home, n):
    s = {x["name"]: x["music_t"] for x in plan(home, n)[2]["slots"]}; assert abs(s["reveal"] - TRUTH[n]["climax"]) < .05
    if "silence_hit" in TRUTH[n]: assert abs(s["tap"] - TRUTH[n]["silence_hit"]) < .05
def test_other_music_gives_another_timeline_and_same_music_the_same(home):
    f = lambda n: [x["start"] for x in plan(home, n)[3]["shots"]]
    assert f("entrance") != f("silence_hit") and f("entrance") == f("entrance")
def test_long_music_is_cut_to_one_piece(home):
    s = plan(home, "long")[2]; assert s["length"] <= 140 and s["excerpt"][1] - s["excerpt"][0] == pytest.approx(s["length"], abs=.01)
def test_corrections_by_ear(home):
    a = {x["name"]: x["t"] for x in plan(home, "entrance")[2]["slots"]}; b = {x["name"]: x["t"] for x in plan(home, "entrance", ov={"reveal": {"offset_ms": 100}})[2]["slots"]}
    assert b["reveal"] == pytest.approx(a["reveal"] + .1, abs=.002)
    c = {x["name"]: x["music_t"] for x in plan(home, "entrance", ov={"payoff": {"at": 43.4}})[2]["slots"]}; assert c["payoff"] == 43.4
    with pytest.raises(Stop, match="not in this video"): plan(home, "entrance", ov={"revael": {"at": 1}})
def test_no_track_specific_times_in_code_or_plan():
    known = {f"{v[k]:.{d}f}" for v in TRUTH.values() for k in ("climax", "silence_hit") if k in v for d in (2, 3)}
    for f in [*ROOT.glob("src/*.py"), *ROOT.glob("theme/**/*.html"), ROOT / "theme/theme.css", ROOT / "demo/storyboard.yaml"]:
        x = f.read_text(); assert not any(re.search(rf"(?<![\d.]){re.escape(k)}(?!\d)", x) for k in known), f; assert not re.search(r"\b\d{1,2}:\d\d\.\d(?!f)", x), f
        assert not any(n + ".mp3" in x for n in NAMES), f

# ---- stamps, snow, pictures and theme from elsewhere
def stamped(home):
    st = project(home, "entrance").story(); st["video"]["snow"] = True; s = next(c for c in st["scenes"] if c["role"] == "step")["shots"][0]
    s.update(stamp=dict(text="Refused"), priority=1); return st
@pytest.mark.parametrize("n", NAMES)
def test_a_stamp_lands_on_the_strongest_moment_after_the_reading_time(home, n):
    p, m, s, t = plan(home, n, stamped(home)); a0 = s["excerpt"][0]; x = next(x for x in t["shots"] if any(e["template"] == "stamp" for e in x["elements"]))
    by = {e["template"]: e for e in x["elements"]}; hit = by["stamp"]["start"] / FPS; first = by["caption"]["start"] / FPS + read_time(by["caption"]["data"]["text"]) + 2; last = x["end"] / FPS - 1.5
    if "zoom" in x: first = max(first, x["zoom"]["end"] / FPS)
    assert first - .05 <= hit <= max(first, last) + .05
    ev = [(e["strength"], e["t"] - a0) for e in m["events"] if e["type"] in ("hit", "rise", "peak") and first <= e["t"] - a0 <= last]
    if ev: assert max(ev)[0] == max((v for v, u in ev if abs(u - hit) < .04), default=-1)
def test_the_same_zoom_is_not_done_twice(home):
    st = project(home, "entrance").story(); c = next(c for c in st["scenes"] if c["role"] == "step"); f = c["shots"][0]["screen"]; z = [200, 200, 1400, 875]; c["shots"] = [dict(screen=f, priority=1, zoom=z), dict(screen=f, priority=1, zoom=z), dict(screen=f, priority=1, zoom=[300, 200, 1400, 875])]; st["video"]["length"] = "full"
    a, b, d = [x for x in plan(home, "entrance", st)[3]["shots"] if x["name"] == "step_1"]; assert "zoom" in a and "zoom" not in b and b["crop"] == a["zoom"]["crop"] and "zoom" in d and d["crop"] == a["crop"]
def test_screens_and_theme_from_elsewhere(home):
    d = home.parent / "elsewhere"; shutil.copytree(home, d, ignore=shutil.ignore_patterns("build")); (d / "theme").mkdir(); (d / "assets/screens").rename(d / "pictures"); f = d / "storyboard.yaml"; st = yaml.safe_load(f.read_text()); st["video"]["screens"] = ["pictures"]; f.write_text(yaml.safe_dump(st))
    (d / "theme/theme.css").write_text((ROOT / "theme/theme.css").read_text().replace("url(fonts", f"url({(ROOT / 'theme/fonts').as_uri()}").replace("#38BDF8", "#F97316"))
    for x in ("analyze", "match", "compile", "layers"): stage(x, d, "short")
    assert load(next(d.glob("build/*/layers.json")))["theme"]["--accent"] == [249, 115, 22]
def test_a_video_with_a_stamp_and_snow_is_in_sync(home):
    d = home.parent / "stamped"; shutil.copytree(home, d, ignore=shutil.ignore_patterns("build")); (d / "storyboard.yaml").write_text(yaml.safe_dump(stamped(home))); assert "PASSED" in build(d, "entrance")[-1]; assert "render: 0 shots drawn" in build(d, "entrance")[4]

# ---- mistakes in the plan
def bad(role, k, **c): return role, k, c
@pytest.mark.parametrize("role,k,change,msg", [
    bad("step", 0, screen="nope.png") + ("not found",), bad("step", 0, colour="red") + ("unknown field",), bad("step", 0, caption="one two three four five six seven eight nine") + ("limit is 8",),
    bad("step", 0, label={"text": "x", "target": [9999, 0, 5, 5]}) + ("outside",), bad("step", 0, label={"text": "one two three four five", "target": [0, 0, 5, 5]}) + ("limit is 4",),
    bad("step", 0, enter="spin") + ("enter must be",), bad("step", 0, card="title") + ("exactly one",), bad("tap", 0, tap=None) + ("tap",), bad("problem", 0, text=None) + ("no text",),
    bad("step", 0, stamp="No") + ("stamp needs a text",), bad("step", 0, stamp={"text": "not at all"}) + ("limit is 2",),
    bad("reveal", 0, caption="Done") + ("large shots",), bad("step", 1, at="later") + ("cannot read the time",), bad("step", 1, at=.5) + ("shorter than",)])
def test_plan_mistakes_stop_the_build(home, role, k, change, msg):
    st = project(home, "entrance").story(); s = next(c for c in st["scenes"] if c["role"] == role)["shots"][k]; s["priority"] = 1; s.update(change)
    with pytest.raises(Stop, match=msg): plan(home, "ambient" if "at" in change else "entrance", st)
def test_unknown_role(home):
    st = project(home, "entrance").story(); st["scenes"][1]["role"] = "finale"
    with pytest.raises(Stop, match="unknown role"): plan(home, "entrance", st)

# ---- pictures
def test_zoom_puts_a_point_where_it_was_calculated(home):
    im = np.full((1500, 2400, 3), 255, np.uint8); x, y = 900, 500; cv2.rectangle(im, (x - 20, y - 20), (x + 19, y + 19), (0, 0, 0), -1); cv2.imwrite(str(home / "assets/screens/dot.png"), im)
    r = render.Renderer.__new__(render.Renderer); r.p, r.k, r.W, r.H, r.cache, r.bg, r.surface = project(home, "entrance"), 1, W, H, {}, (0, 0, 80), (255, 255, 255)
    full, z = [0, 0, 2400, 1500], [500, 200, 1200, 750]; s = dict(kind="screen", screen="dot.png", viewport=[624, 165, 1200, 750], radius=0, crop=full, zoom=dict(start=0, end=ZOOM, crop=z), start=0, end=99, elements=[])
    r.t, r.l = dict(shots=[s]), dict(shots=[dict(frame="f", elements=[], ring=None)]); r.part = lambda *a: (np.zeros((1, 1, 4), np.float32), 0, 0)
    for n, c in ((-1, full), (12, [250, 100, 1800, 1125]), (ZOOM, z)):
        v = r.shot(0, n)[165:915, 624:1824].astype(float).mean(2); w = 255 - v; w[w < 60] = 0; yy, xx = np.indices(w.shape); k = 1200 / c[2]
        assert abs((xx * w).sum() / w.sum() + .5 - (x - c[0]) * k) < 1 and abs((yy * w).sum() / w.sum() + .5 - (y - c[1]) * k) < 1
def test_unreadable_brand_colours_are_refused(home):
    build_dir = home.parent / "colours"; shutil.copytree(home, build_dir, ignore=shutil.ignore_patterns("build")); shutil.copytree(ROOT / "theme", build_dir / "theme"); f = build_dir / "theme/theme.css"; f.write_text(f.read_text().replace("--text: #F8FAFC", "--text: #26324A"))
    for n in ("analyze", "match", "compile"): stage(n, build_dir, "short")
    assert "contrast" in stage("layers", build_dir, "short", ok=False)

# ---- whole videos
@pytest.mark.parametrize("n", NAMES)
def test_finished_video_is_in_sync(home, n): assert "PASSED" in build(home, n)[-1]
def test_only_the_changed_shot_is_drawn_again(home):
    build(home, "entrance"); assert "render: 0 shots drawn" in build(home, "entrance")[4]
    f = home / "storyboard.yaml"; old = f.read_text(); f.write_text(old.replace('text: "Answered. Without searching."', 'text: "Answered. No searching."'))
    try: n = int(re.search(r"render: (\d+)", build(home, "entrance")[4])[1]); assert 1 <= n <= 2
    finally: f.write_text(old)
def test_the_check_notices_bad_sync(home):
    """A check that cannot fail proves nothing: shift the picture by two frames, then the sound by 80 ms."""
    build(home, "silence_hit"); p = project(home, "silence_hit"); f = p.path("preview.mp4"); g = p.path("late.mp4")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(f), "-vf", "tpad=start=2:start_mode=clone", "-frames:v", str(load(p.path("timeline.json"))["frames"]), "-c:a", "copy", str(g)], check=True); assert not verify.verify(p, g)["passed"]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(f), "-af", "adelay=80:all=1", "-c:v", "copy", str(g)], check=True); r = verify.verify(p, g); assert not r["passed"] and abs(abs(r["sound_offset_ms"]) - 80) < 5
