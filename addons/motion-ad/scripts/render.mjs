// Render an animation page to stills or a video. Self-contained: it serves the page's folder itself, drives headless
// Chrome frame by frame (window.renderAt(t) on canvas #c) and pipes the frames to ffmpeg.
//
//   node render.mjs stills <page.html> <outDir> <t1> <t2> ...  [--gpu] [--root <dir>]
//   node render.mjs video  <page.html> <out.mp4> [--fps 24] [--res 1080] [--gpu] [--root <dir>] [--audio <file.wav>] [--alpha]
//   node render.mjs events <page.html> <out.json> [--gpu]   (writes the page's window.EVENTS: [{name, t}], for sound sync)
//
//   --gpu    real GPU (needed for WebGL / 3D pages; without it headless Chrome has no WebGL2)
//   --res    720 | 1080 (default) | 1440 | 4k; or --scale 2 = 4K (3840x2160) from a 1920x1080 page that reads ?scale=
//   --root   folder to serve (default: the page's own folder; use the project root if the page loads ../ files)
//   --alpha  ProRes 4444 .mov with transparency (the page must leave its background clear)
//   --sheet <file.jpg>   (stills) also tile the stills into one labelled review sheet
//   --encoders N         frames encoded in parallel in the page (default: cores − 2, max 8); output is identical
// Needs: Node 18+, ffmpeg on PATH, Google Chrome or Chromium (set CHROME=/path if it isn't found; falls back to the
// headless Chrome Remotion downloaded for the showcase studio).
// Progress shows in `es jobs` (tools/render/jobs.mjs) when run inside Explainer Studio.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { resolve, dirname, relative, extname, join, sep } from "node:path";
import { tmpdir, cpus } from "node:os";
import { readdirSync, rmSync, mkdtempSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
// --res names come from the framework; outside it (the add-on copied alone) a small built-in table does the same
let resScale = (r) => (r ? { 720: 2 / 3, 1080: 1, 1440: 4 / 3, 2160: 2, "4k": 2 }[String(r).toLowerCase().replace(/p$/, "")] : undefined);
try {
  ({ resScale } = await import(new URL("../../../tools/lib/res.mjs", import.meta.url)));
} catch {
  /* not inside Explainer Studio */
}

const argv = process.argv.slice(2),
  flag = (n) => {
    const i = argv.indexOf(n);
    if (i < 0) return null;
    const v = argv[i + 1];
    argv.splice(i, 2);
    return v;
  };
const bool = (n) => {
  const i = argv.indexOf(n);
  if (i < 0) return false;
  argv.splice(i, 1);
  return true;
};
let RES_SCALE;
try {
  RES_SCALE = resScale(flag("--res"));
} catch (e) {
  console.error(`✖ ${e.message}`);
  process.exit(1);
}
const SHEET = flag("--sheet"),
  ENC = +(flag("--encoders") || 0);
const GPU = bool("--gpu"),
  ALPHA = bool("--alpha"),
  FPS = +(flag("--fps") || 24),
  SCALE = +(flag("--scale") || RES_SCALE || 1), // 1080p unless --res / --scale says otherwise
  ROOT0 = flag("--root"),
  AUDIO = flag("--audio");
const [mode, pageArg, out, ...rest] = argv;
if (!mode || !pageArg || !out) {
  console.log(
    readFileSync(new URL(import.meta.url))
      .toString()
      .split("\n")
      .slice(0, 19)
      .join("\n"),
  );
  process.exit(1);
}
const page = resolve(pageArg),
  ROOT = resolve(ROOT0 || dirname(page)),
  rel = relative(ROOT, page).split(sep).join("/");

const CHROME =
  [process.env.CHROME]
    .filter(Boolean)
    .concat([
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
    ])
    .find((p) => existsSync(p)) || remotionChrome();
if (!CHROME) {
  console.error("✖ Chrome not found: install Google Chrome or set CHROME=/path/to/chrome");
  process.exit(1);
}
/** The headless Chrome Remotion keeps in the framework's showcase studio (node_modules/.remotion), if any. */
function remotionChrome() {
  const base = resolve(
    new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
    "..",
    "..",
    "..",
    "showcase",
    "studio",
    "node_modules",
    ".remotion",
  );
  const walk = (d, depth) => {
    if (depth > 4 || !existsSync(d)) return null;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) {
        const r = walk(p, depth + 1);
        if (r) return r;
      } else if (/^chrome-headless-shell(\.exe)?$/.test(e.name)) return p;
    }
    return null;
  };
  return walk(base, 0);
}

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".wav": "audio/wav",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};
const server = createServer((req, res) => {
  // a tiny static server, so fonts / images / modules load like on a real site
  const p = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if ((p !== ROOT && !p.startsWith(ROOT + sep)) || !existsSync(p) || statSync(p).isDirectory()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(p).toLowerCase()] || "application/octet-stream" });
  res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const HTTP = `http://127.0.0.1:${server.address().port}`;

// Chrome picks a free debugging port itself (port 0) and writes it to DevToolsActivePort: no collisions between renders
const prof = mkdtempSync(join(tmpdir(), "smad-chrome-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    ...(GPU ? ["--enable-gpu", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])] : ["--disable-gpu"]),
    "--hide-scrollbars",
    "--remote-debugging-port=0",
    `--user-data-dir=${prof}`,
    "--window-size=1920,1080",
    "about:blank",
  ],
  { stdio: "ignore" },
);
let port = 0,
  tg;
for (let i = 0; i < 160 && !tg; i++) {
  try {
    if (!port) port = +readFileSync(join(prof, "DevToolsActivePort"), "utf8").split("\n")[0] || 0;
    if (port) tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  } catch {
    /* not up yet */
  }
  if (!tg) await wait(250);
}
if (!tg) {
  console.error("Chrome did not start");
  process.exit(1);
}
const ws = new WebSocket(tg.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let mid = 0;
const pend = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (pend.has(m.id)) {
    pend.get(m.id)(m);
    pend.delete(m.id);
  }
};
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++mid;
    pend.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const ev = async (x) => {
  const m = await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true });
  if (m.result?.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 500));
  return m.result.result.value;
};
let job = null;
try {
  job = (await import(new URL("../../../tools/render/jobs.mjs", import.meta.url))).startJob({ name: `ad ${mode} ${rel}`, project: ROOT.split(sep).pop() });
} catch {
  /* outside Explainer Studio */
}
const done = async (code) => {
  try {
    ws.close();
  } catch {}
  chrome.kill();
  server.close();
  if (job) code === 0 ? job.done() : job.fail();
  await new Promise((r) => {
    if (chrome.exitCode !== null || chrome.signalCode) return r();
    chrome.once("exit", r);
    setTimeout(r, 4000);
  });
  for (let k = 0; k < 5; k++) {
    try {
      rmSync(prof, { recursive: true, force: true });
      break;
    } catch {
      await wait(300);
    }
  } // Windows releases files late
  process.exit(code);
};

try {
  const sc = mode === "stills" ? 1 : SCALE;
  await send("Page.navigate", { url: `${HTTP}/${rel}?t=0&scale=${sc}` });
  for (let i = 0; i < 80; i++) {
    await wait(400);
    if (await ev('typeof window.renderAt === "function" && typeof window.ready !== "undefined"')) break;
  }
  await ev("Promise.resolve(window.ready).then(() => true)");
  if (mode === "events") {
    const evs = await ev("JSON.stringify(window.EVENTS || [])");
    writeFileSync(out, evs);
    console.log(`${JSON.parse(evs).length} events -> ${out}`);
    await done(0);
  }
  if (mode === "stills") {
    mkdirSync(out, { recursive: true });
    for (const t of rest.map(Number)) {
      const b = await ev(`(async()=>{ await renderAt(${t}); return document.getElementById('c').toDataURL('image/jpeg', 0.88).split(',')[1]; })()`);
      writeFileSync(join(out, `${t.toFixed(2)}.jpg`), Buffer.from(b, "base64"));
    }
    console.log(`✔ ${rest.length} stills -> ${out}`);
    if (SHEET) {
      const ts = rest.map(Number),
        cols = Math.min(4, ts.length),
        rows = Math.ceil(ts.length / cols);
      const ins = ts.flatMap((t) => ["-i", join(out, `${t.toFixed(2)}.jpg`)]);
      const lab = ts
        .map((t, i) => `[${i}:v]scale=960:-2,drawtext=text='${t.toFixed(2)}s':x=12:y=12:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.5[v${i}]`)
        .join(";");
      const pad = Array.from({ length: cols * rows - ts.length }, (_, i) => `color=black:s=960x540:d=1[p${i}]`).join(";");
      const all = [...ts.map((_, i) => `[v${i}]`), ...Array.from({ length: cols * rows - ts.length }, (_, i) => `[p${i}]`)].join("");
      const fc = `${lab}${pad ? ";" + pad : ""};${all}xstack=inputs=${cols * rows}:layout=${Array.from({ length: cols * rows }, (_, i) => `${i % cols ? Array.from({ length: i % cols }, () => "w0").join("+") : "0"}_${Math.floor(i / cols) ? Array.from({ length: Math.floor(i / cols) }, () => "h0").join("+") : "0"}`).join("|")}[o]`;
      const r = await new Promise((ok) => {
        const p = spawn("ffmpeg", ["-y", "-loglevel", "error", ...ins, "-filter_complex", fc, "-map", "[o]", "-frames:v", "1", "-q:v", "3", resolve(SHEET)], {
          stdio: ["ignore", "ignore", "ignore"],
        });
        p.on("close", ok);
      });
      console.log(r === 0 ? `✔ sheet -> ${SHEET}` : "✖ sheet failed");
    }
    await done(0);
  }
  const total = await ev("window.TOTAL"),
    n = Math.round(total * FPS),
    t0 = Date.now();
  const venc = ALPHA
    ? ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", "-vendor", "apl0"]
    : // yuv420p needs even sides: --res 480 gives a 853.3 px wide canvas (853 px), which libx264 refuses; drop the odd
      // last column/row, as Remotion does (an even size passes through untouched)
      ["-vf", "crop=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
  const aud = AUDIO ? ["-i", AUDIO, "-map", "0:v", "-map", "1:a", ...(ALPHA ? ["-c:a", "pcm_s16le"] : ["-c:a", "aac", "-b:a", "320k"])] : [];
  mkdirSync(dirname(resolve(out)), { recursive: true });
  const ff = spawn(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      String(FPS),
      "-c:v",
      ALPHA ? "png" : "mjpeg",
      "-i",
      "-",
      ...aud,
      ...venc,
      "-t",
      String(n / FPS),
      resolve(out),
    ],
    { stdio: ["pipe", "ignore", "pipe"] },
  );
  let err = "";
  ff.stderr.on("data", (d) => (err += d));
  const fin = new Promise((ok, no) => ff.on("close", (c) => (c === 0 ? ok() : no(new Error(err || "ffmpeg failed")))));
  // Frames are encoded by a pool of workers in the page (OffscreenCanvas.convertToBlob: the same encoder and quality
  // as toDataURL) while the main thread draws the next frame; encoding, not drawing, is what a frame costs.
  const K = Math.max(1, Math.min(ENC || cpus().length - 2, 8));
  await ev(`(() => {
    const src = \`onmessage = async (e) => { const { id, bmp, type, q } = e.data; const oc = new OffscreenCanvas(bmp.width, bmp.height);
      oc.getContext('2d').drawImage(bmp, 0, 0); bmp.close(); const b = await oc.convertToBlob(q == null ? { type } : { type, quality: q });
      const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      postMessage({ id, b64: btoa(s) }); };\`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    window.__enc = { w: Array.from({ length: ${K} }, () => new Worker(url)), done: new Map(), next: 0 };
    for (const w of window.__enc.w) w.onmessage = (e) => window.__enc.done.set(e.data.id, e.data.b64);
    window.__queue = async (f, t) => { await renderAt(t); const bmp = await createImageBitmap(document.getElementById('c'));
      const w = window.__enc.w[window.__enc.next++ % window.__enc.w.length]; w.postMessage({ id: f, bmp, type: ${ALPHA ? "'image/png'" : "'image/jpeg'"}, q: ${ALPHA ? "null" : "0.95"} }, [bmp]); return 1; };
    window.__take = (f) => { const b = window.__enc.done.get(f); if (b === undefined) return -1; window.__f = b; window.__enc.done.delete(f); return b.length; };
    return 1; })()`);
  const AHEAD = K * 2;
  let queued = 0;
  for (let f = 0; f < n; f++) {
    while (queued < n && queued < f + AHEAD) {
      await ev(`window.__queue(${queued}, ${queued / FPS})`);
      queued++;
    }
    let len;
    while ((len = await ev(`window.__take(${f})`)) < 0) await wait(4);
    let b64 = "";
    for (let o = 0; o < len; o += 4e6) b64 += await ev(`window.__f.slice(${o}, ${o + 4e6})`);
    if (!ff.stdin.write(Buffer.from(b64, "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
    if (f % (FPS * 2) === 0) {
      process.stdout.write(`\r${f}/${n} frames`);
      const el = Date.now() - t0;
      job?.update({ step: "render", percent: (100 * f) / n, detail: `frame ${f}/${n}`, etaSec: f > 0 ? ((el / f) * (n - f)) / 1000 : null });
    }
  }
  ff.stdin.end();
  await fin;
  console.log(`\n✔ ${out} (${n} frames at ${FPS} fps, ${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  await done(0);
} catch (e) {
  console.error("✖ failed:", e.message);
  await done(1);
}
