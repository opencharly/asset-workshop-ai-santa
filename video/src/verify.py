"""Opens the finished MP4 and checks picture and sound against the timeline."""
import subprocess
import numpy as np, soundfile as sf
from scipy.signal import correlate
from common import *
from render import Renderer, Q

def grab(f, frames, w, h):
    frames = sorted(set(frames)); sel = "+".join(f"eq(n\\,{n})" for n in frames)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-vf", f"select='{sel}',scale=in_color_matrix=bt709:in_range=tv:out_range=pc,format=rgb24", "-fps_mode", "passthrough", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8)
    if a.size != len(frames) * w * h * 3: fail("the video does not contain every frame it should")
    return dict(zip(frames, a.reshape(-1, h, w, 3)))
def psnr(a, b): e = np.mean((a.astype(np.float32) - b) ** 2); return 99. if e < 1e-6 else float(10 * np.log10(65025 / e))

def verify(p, f):
    r = Renderer(p, Q[p.quality][0]); t = r.t; bad = []; rows = []
    n = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", str(f)], capture_output=True, text=True).stdout.strip().strip(","))
    if n != t["frames"]: bad.append(f"the video has {n} frames instead of {t['frames']}")
    cues = [c for c in t["cues"] if c["frame"] > 0]; got = grab(f, [x for c in cues for x in (c["frame"] - 1, c["frame"])], r.W, r.H)
    for c in cues:
        F = c["frame"]; i = r.find(F); on = psnr(got[F], r.frame(i, F)); before = psnr(got[F - 1], r.frame(r.find(F - 1), F - 1)); ok = on >= 30 and before >= 30 and r.t["shots"][i]["start"] == F
        if t["shots"][i]["enter"] == "cut" and psnr(r.frame(i, F), r.frame(r.find(F - 1), F - 1)) < 28: ok &= psnr(got[F - 1], r.frame(i, F)) < on - 1
        rows.append(dict(cue=c["name"], music=c["why"], frame=F, picture_error_ms=round((F / FPS - c["t"]) * 1000, 1), match_db=round(on, 1), ok=bool(ok)))
        if not ok: bad.append(f"cue {c['name']} is not on frame {F}")
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-vn", "-ac", "1", "-ar", "48000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    v = np.frombuffer(raw, np.float32); w = sf.read(p.path("music.wav"), dtype="float32")[0].mean(1); s = int(t["excerpt"][0] * 48000); m = int(min(20, t["frames"] / FPS / 2) * 48000)
    mid = min(len(v) - m, len(v) // 2); x, y = v[mid:mid + m], w[s + mid:s + mid + m]; k = min(len(x), len(y)); co = correlate(x[:k], y[:k], "full"); lag = (int(np.argmax(co)) - k + 1) / 48
    if abs(lag) > 33: bad.append(f"the sound is off by {lag:.0f} ms")
    rep = dict(video=f.name, passed=not bad, frames=n, sound_offset_ms=round(lag, 2), cues=rows, problems=bad, notes=t["notes"], check_by_ear=[c["name"] for c in t["cues"] if c["precision"] == "soft"])
    return rep

def go():
    p = Project(); f = p.path("video.mp4" if p.quality == "final" else "preview.mp4"); rep = verify(p, f); save(p.path("report.json"), rep)
    print(f"verify: {'PASSED' if rep['passed'] else 'FAILED'}, {len(rep['cues'])} cues, picture within {max([abs(c['picture_error_ms']) for c in rep['cues']] or [0]):.0f} ms, sound within {abs(rep['sound_offset_ms']):.1f} ms")
    if rep["check_by_ear"]: print("  check by ear:", ", ".join(rep["check_by_ear"]))
    if not rep["passed"]: fail("; ".join(rep["problems"]))
if __name__ == "__main__": main(go)
