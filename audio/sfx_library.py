"""Import a sound-effects pack into the studio library (assets/sfx/lib/<category>/<name>.wav).

Every file is converted to 48 kHz 16-bit WAV, leading/trailing silence trimmed, and peak-normalised to -3 dBFS so
sounds from different packs sit at the same level (mixing is done with the Sfx `volume` prop). Then the index is
rebuilt from everything in assets/sfx/lib: assets/sfx/lib/index.json, the TypeScript name list kit/src/sfxLibrary.ts
(so `<Sfx name="lib/ui-click/switch-07">` is type-checked) and docs/reference/SFX-CATALOG.md (what each category is for).

  python audio/sfx_library.py --pack <unzipped dir> --source "Kenney Interface Sounds (CC0)"   import one pack
  python audio/sfx_library.py --index                                                          rebuild index only

Categories come from the original file names (RULES below). Unknown names go to "misc" and are reported.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIB = ROOT / "assets" / "sfx" / "lib"
EXTS = {".wav", ".ogg", ".mp3", ".flac"}

# (category, regex on the camelCase-split lower-case base name). First match wins.
RULES: list[tuple[str, str]] = [
    ("ui-error", r"^(error|glitch|scratch)"),
    ("ui-confirm", r"^(confirmation|bong|glass|pluck)"),
    ("ui-notify", r"^question"),
    ("ui-window", r"^(open|close|maximize|minimize|back|drop)"),
    ("ui-click", r"^(click|mouse ?click|mouse ?release|tick|select|switch|toggle|rollover|scroll)"),
    ("laser", r"^laser"),
    ("impact", r"^(impact|explosion|low frequency explosion)"),
    ("machine", r"^(computer noise|engine|space engine|thruster|force field|door|slime)"),
    ("data", r"^(high|low|three tone|two tone|tone|pep sound|power up|phase|phaser|zap|space trash)"),
]

ABOUT = {
    "ui-click": "clicks, switches, ticks, selects, toggles: buttons, typing, labels appearing, UI state changes",
    "ui-window": "open / close / maximise / minimise / drop: panels, windows, zoom-in and zoom-out of UI",
    "ui-confirm": "confirmations, bongs, glass, plucks: success, message delivered, a fact landing",
    "ui-error": "errors, glitches, scratches: failures, packet loss, wrong answers",
    "ui-notify": "short questioning tones: prompts, \"what happens next?\" beats",
    "data": "digital tones, sweeps, power-ups, zaps, phasers: bits, signals, data moving, things powering on",
    "laser": "lasers: light pulses in fibre, beams, fast signals (use sparingly)",
    "machine": "computer noise, engines, thrusters, doors, force fields: hardware, servers, machines running",
    "impact": "metal impacts, crunches, low explosions: breaks, cuts, heavy hits (anchors, cable breaks)",
    "misc": "not yet categorised",
}
try:  # the generated motion pack's categories (audio/sfx_presets.py)
    from sfx_presets import ABOUT as _MOTION

    ABOUT.update(_MOTION)
except ImportError:
    pass


def words(base: str) -> str:
    base = re.sub(r"[_\-]+", " ", base)
    base = re.sub(r"([a-z])([A-Z])", r"\1 \2", base)
    return re.sub(r"\s+", " ", base).strip().lower()


def categorise(base: str) -> str:
    w = words(base)
    for cat, rx in RULES:
        if re.search(rx, w):
            return cat
    return "misc"


def kebab(base: str) -> str:
    w = words(re.sub(r"[\s_]*\d+$", "", base))
    return re.sub(r"[^a-z0-9]+", "-", w).strip("-") or "sound"


def ffmpeg_peak(path: Path) -> float:
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True)
    m = re.search(r"max_volume:\s*(-?[\d.]+) dB", r.stderr)
    return float(m.group(1)) if m else 0.0


def duration(path: Path) -> float:
    if path.suffix.lower() == ".wav":  # fast path: read the header, no process per file
        import soundfile as sf

        return sf.info(str(path)).duration
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def convert(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(".tmp.wav")
    trim = "silenceremove=start_periods=1:start_threshold=-60dB,areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(src), "-af", trim, "-ar", "48000", "-sample_fmt", "s16", str(tmp)], check=True)
    gain = -3.0 - ffmpeg_peak(tmp)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(tmp), "-af", f"volume={gain:.2f}dB", "-ar", "48000", "-sample_fmt", "s16", str(dst)], check=True)
    tmp.unlink()


def import_pack(pack: Path, source: str) -> None:
    files = sorted(p for p in pack.rglob("*") if p.suffix.lower() in EXTS)
    if not files:
        sys.exit(f"no audio files under {pack}")
    sources = json.loads((LIB / "sources.json").read_text("utf8")) if (LIB / "sources.json").exists() else {}
    misc = []
    for src in files:
        cat = categorise(src.stem)
        name = kebab(src.stem)
        # number within category+name, skipping ones already present (several packs share names like "click")
        n = 1
        while (LIB / cat / f"{name}-{n:02d}.wav").exists():
            n += 1
        dst = LIB / cat / f"{name}-{n:02d}.wav"
        convert(src, dst)
        sources[f"{cat}/{dst.stem}"] = {"source": source, "file": src.name}
        if cat == "misc":
            misc.append(src.name)
    (LIB / "sources.json").write_text(json.dumps(sources, indent=1, sort_keys=True), "utf8", newline="\n")
    print(f"✔ {len(files)} sound(s) from {pack.name} → assets/sfx/lib" + (f" · uncategorised: {misc}" if misc else ""))


def build_index() -> None:
    entries = []
    for f in sorted(LIB.rglob("*.wav")):
        rel = f.relative_to(LIB).with_suffix("").as_posix()
        entries.append({"name": f"lib/{rel}", "category": rel.split("/")[0], "seconds": round(duration(f), 3)})
    (LIB / "index.json").write_text(json.dumps(entries, indent=1), "utf8", newline="\n")
    cats: dict[str, list[dict]] = {}
    for e in entries:
        cats.setdefault(e["category"], []).append(e)
    names = "\n".join(f'  | "{e["name"]}"' for e in entries)
    pools = ",\n".join(f'  "{c}": [{", ".join(json.dumps(e["name"]) for e in es)}]' for c, es in cats.items())
    ts = (
        "// GENERATED by audio/sfx_library.py --index. Do not edit by hand.\n"
        "/** Every sound in the studio library (assets/sfx/lib), usable as <Sfx name=…>. */\n"
        f"export type LibSfxName =\n{names};\n\n"
        "/** Library sounds by category, for automatic foley and random-but-stable picks. */\n"
        f"export const SFX_POOLS = {{\n{pools},\n}} as const satisfies Record<string, readonly LibSfxName[]>;\n"
        "export type SfxCategory = keyof typeof SFX_POOLS;\n"
    )
    (ROOT / "kit" / "src" / "sfxLibrary.ts").write_text(ts, "utf8", newline="\n")
    # match the repo's formatting (es check runs prettier --check on kit/): the pinned prettier, when installed
    pr = ROOT / "showcase" / "studio" / "node_modules" / ".bin" / ("prettier.cmd" if sys.platform == "win32" else "prettier")
    if pr.exists():
        subprocess.run([str(pr), "--write", "--log-level", "warn", str(ROOT / "kit" / "src" / "sfxLibrary.ts")], cwd=ROOT)
    sources = json.loads((LIB / "sources.json").read_text("utf8")) if (LIB / "sources.json").exists() else {}
    md = [
        "# Sound library catalog (generated)",
        "",
        f"{len(entries)} sounds in `assets/sfx/lib`, generated by `python audio/sfx_library.py --index`. **Don't edit by hand.**",
        "Use: `<Sfx name=\"lib/ui-confirm/confirmation-01\" at={f} />`, or let automatic foley pick from a category",
        "(`docs/guide/SOUND.md`). All sounds are 48 kHz WAV, trimmed and peak-normalised to −3 dBFS.",
        "",
        "Sources: " + ", ".join(sorted({v["source"] for v in sources.values()})) + ". Plus the house sounds in `assets/sfx/*.wav` (own work).",
        "",
    ]
    for c, es in cats.items():
        md += [f"## `{c}` ({len(es)})", ABOUT.get(c, ""), "", ", ".join(f"`{e['name'].split('/', 1)[1]}` {e['seconds']}s" for e in es), ""]
    (ROOT / "docs" / "reference" / "SFX-CATALOG.md").write_text("\n".join(md), "utf8", newline="\n")
    print(f"✔ index: {len(entries)} sounds in {len(cats)} categories → kit/src/sfxLibrary.ts, docs/reference/SFX-CATALOG.md")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles default to cp1252
    ap = argparse.ArgumentParser()
    ap.add_argument("--pack", type=Path)
    ap.add_argument("--source", default="")
    ap.add_argument("--index", action="store_true")
    a = ap.parse_args()
    if a.pack:
        if not a.source:
            sys.exit("--source is required (name + licence), it goes into sources.json")
        import_pack(a.pack, a.source)
    build_index()
    return 0


if __name__ == "__main__":
    sys.exit(main())
