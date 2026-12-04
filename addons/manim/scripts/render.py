"""es manim: render one Manim scene into a clip for a Remotion video.

  es manim <scene.py> <SceneClass> --out <clip> [--res 720|1080|1440|4k] [--aspect 16:9|9:16|1:1]
           [--alpha] [--cues <voiced manifest.json> --scene <scene id>] [--fps --lead --outro] [--draft]

- Runs Manim from its own venv (addons/manim/.venv) with LaTeX from TinyTeX (~/.explainer-studio/tools/TinyTeX or
  EXPLAINER_TINYTEX), so MathTex works without a system LaTeX.
- --alpha writes a transparent ProRes 4444 .mov to lay over a Remotion scene (<OffthreadVideo transparent />);
  otherwise an H.264 .mp4.
- --cues/--scene let the scene time itself to the narration (es_manim.cue("phrase")), on the video's own timeline:
  fps, lead and outro come from the makeTimeline(...) call beside the manifest (or --fps/--lead/--outro).
- --draft renders at 480p15 for a quick look. Output is brief; Manim's own log is saved and its path printed.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent  # addons/manim
RES = {"720": 720, "1080": 1080, "1440": 1440, "4k": 2160}
ASPECT = {"16:9": (16, 9), "9:16": (9, 16), "1:1": (1, 1)}


def tinytex_bin() -> Path | None:
    root = Path(os.environ.get("EXPLAINER_TINYTEX") or Path.home() / ".explainer-studio" / "tools" / "TinyTeX")
    for sub in ("bin/windows", "bin/win32", "bin/x86_64-linux", "bin/universal-darwin"):
        b = root / sub
        if b.is_dir():
            return b
    return None


def size_for(res: str, aspect: str) -> tuple[int, int]:
    """Pixel size: the short side is the resolution (1080 → 1920×1080, or 1080×1920 for 9:16), even numbers."""
    short = RES[res]
    a, b = ASPECT[aspect]
    w, h = (short * a / b, short) if a >= b else (short, short * b / a)
    return int(round(w / 2) * 2), int(round(h / 2) * 2)


def timeline_opts(manifest: Path) -> dict:
    """fps, lead and outro of the video whose manifest this is: read from the makeTimeline(...) call in the .ts/.tsx
    files beside it, exactly as es cues does (tools/lib/cues.mjs videosOf). Missing values are the kit's defaults."""
    import re

    src, name = "", None
    for f in sorted(manifest.parent.glob("*.ts*")):
        t = f.read_text(encoding="utf8", errors="replace")
        if "makeTimeline(" in t:
            src, name = t, f.name
            break
    opt = lambda k, d: float(m.group(1)) if (m := re.search(rf"{k}:\s*([\d.]+)", src)) else d  # noqa: E731
    return {"fps": opt("fps", 24.0), "lead": opt("lead", 1.5), "outro": opt("outro", 4.0), "from": name}


def build_cmd(py: str, scene_file: Path, scene: str, media: Path, w: int, h: int, fps: int, alpha: bool, draft: bool) -> list[str]:
    cmd = [py, "-m", "manim", "render", str(scene_file), scene, "--media_dir", str(media), "--disable_caching", "--progress_bar", "none"]
    if draft:  # 480p15 in the clip's own aspect (-ql alone is always 854x480 landscape)
        k = 480 / min(w, h)
        w, h, fps = round(w * k / 2) * 2, round(h * k / 2) * 2, 15
    cmd += ["-r", f"{w},{h}", "--fps", str(fps)]
    if alpha:
        cmd += ["--transparent", "--format", "mov"]
    return cmd


def to_prores(src: Path, dst: Path) -> subprocess.CompletedProcess:
    """Manim's transparent .mov is QuickTime Animation; Remotion reads alpha from ProRes 4444 (or VP8/VP9)."""
    return subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(src), "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", str(dst)],
        capture_output=True,
        text=True,
    )


def main(argv=None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(prog="es manim", description=__doc__.split("\n")[0])
    ap.add_argument("scene_file")
    ap.add_argument("scene")
    ap.add_argument("--out", required=True)
    ap.add_argument("--res", default="1080", choices=list(RES))
    ap.add_argument("--fps", type=int, help="default: the video's (its makeTimeline call), else 24")
    ap.add_argument("--lead", type=float, help="seconds before the first scene; default: the video's makeTimeline")
    ap.add_argument("--outro", type=float, help="seconds after the narration; default: the video's makeTimeline")
    ap.add_argument("--aspect", default="16:9", choices=list(ASPECT))
    ap.add_argument("--alpha", action="store_true")
    ap.add_argument("--cues")
    ap.add_argument("--scene-id", "--scene", dest="scene_id")
    ap.add_argument("--draft", action="store_true")
    a = ap.parse_args(argv)

    scene_file = Path(a.scene_file).resolve()
    if not scene_file.exists():
        print(f"✖ no scene file {scene_file}")
        return 2
    out = Path(a.out).resolve()
    if a.alpha and out.suffix.lower() != ".mov":
        print("✖ --alpha writes ProRes 4444: give --out a .mov name")
        return 2
    env = dict(os.environ)
    tex = tinytex_bin()
    if tex:
        env["PATH"] = f"{tex}{os.pathsep}{env.get('PATH', '')}"
    elif "MathTex" in scene_file.read_text(encoding="utf8") or "Tex(" in scene_file.read_text(encoding="utf8"):
        print("✖ this scene uses LaTeX and TinyTeX isn't installed (es setup --manim)")
        return 2
    # es_manim.py (addons/manim) and the scene's own folder are importable from the scene
    env["PYTHONPATH"] = os.pathsep.join([str(HERE), str(scene_file.parent), env.get("PYTHONPATH", "")])
    fps = a.fps or 24
    if a.cues:
        cues = Path(a.cues).resolve()
        if not cues.is_file():
            print(f"✖ no manifest {cues}")
            return 2
        t = timeline_opts(cues)
        fps = a.fps or int(t["fps"])
        lead = a.lead if a.lead is not None else t["lead"]
        outro = a.outro if a.outro is not None else t["outro"]
        env.update(EXPLAINER_CUES=str(cues), EXPLAINER_FPS=str(fps), EXPLAINER_LEAD=str(lead), EXPLAINER_OUTRO=str(outro))
        if a.scene_id:
            env["EXPLAINER_SCENE"] = a.scene_id
        src = f"from {t['from']}" if t["from"] else "⚠ no makeTimeline beside the manifest: kit defaults; pass --lead/--outro if the video sets them"
        print(f"▶ timeline: {fps} fps · lead {lead} s · outro {outro} s ({src})")
    w, h = size_for(a.res, a.aspect)
    logs = Path.home() / ".explainer-studio" / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    log = logs / f"manim-{time.strftime('%Y-%m-%dT%H-%M-%S')}.log"
    with tempfile.TemporaryDirectory(prefix="es-manim-") as tmp:
        media = Path(tmp)
        t = time.time()
        r = subprocess.run(
            build_cmd(sys.executable, scene_file, a.scene, media, w, h, fps, a.alpha, a.draft),
            cwd=scene_file.parent,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
        )
        log.write_text(f"{r.stdout}\n{r.stderr}", encoding="utf8")
        if r.returncode != 0:
            tail = [ln for ln in (r.stderr or r.stdout).splitlines() if ln.strip()][-6:]
            print(f"✖ manim failed (exit {r.returncode}):\n  " + "\n  ".join(tail))
            print(f"  (full log: {log})")
            return 1
        ext = ".mov" if a.alpha else ".mp4"
        found = [p for p in media.rglob(f"{a.scene}{ext}") if "partial_movie_files" not in p.parts]
        if not found:
            print(f"✖ manim finished but wrote no {a.scene}{ext} (full log: {log})")
            return 1
        out.parent.mkdir(parents=True, exist_ok=True)
        if a.alpha:
            c = to_prores(found[0], out)
            if c.returncode != 0:
                print(f"✖ ffmpeg could not write ProRes 4444: {c.stderr.strip()[-300:]}")
                return 1
        else:
            shutil.copyfile(found[0], out)
    print(f"✔ {out}  {'draft 480p15' if a.draft else f'{w}×{h} {fps} fps'}{' alpha' if a.alpha else ''}  ({time.time() - t:.1f} s)")
    print(f"  (full log: {log})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
