import * as THREE from "three";

/**
 * Procedural canvas textures (deterministic). Ported from claude-animation-skills zach-d-films
 * textures.js (MIT, Artem Novitckii) + new concrete / brushed / grime maps for richer sets.
 * Every generator is cached by its arguments, so calling it per render is free.
 */

export const rng = (seed = 1) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const cache = new Map<string, unknown>();
const memo = <T>(key: string, make: () => T): T => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
};

const canvas = (w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
};

const tex = (c: HTMLCanvasElement, { repeat = [1, 1] as [number, number], srgb = false } = {}) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Smudged + scratched steel: `{ rough, color }` (use as roughnessMap + map). */
export const steelTextures = (seed = 3) =>
  memo(`steel${seed}`, () => {
    const r = rng(seed);
    const S = 1024;
    const [c, g] = canvas(S);
    g.fillStyle = "#8a8a8a";
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const x = r() * S,
        y = r() * S,
        rad = 20 + r() * 120;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const v = r() < 0.5 ? 40 : 200;
      gr.addColorStop(0, `rgba(${v},${v},${v},${0.06 + r() * 0.1})`);
      gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 1400; i++) {
      const x = r() * S,
        y = r() * S,
        a = r() * Math.PI,
        l = 4 + r() * 40;
      const k = () => (r() < 0.5 ? 230 : 30);
      g.strokeStyle = `rgba(${k()},${k()},${k()},${0.08 + r() * 0.18})`;
      g.lineWidth = 0.6 + r() * 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(20,20,20,${0.1 + r() * 0.3})`;
      g.beginPath();
      g.arc(r() * S, r() * S, 0.5 + r() * 2.2, 0, 7);
      g.fill();
    }
    const rough = tex(c);
    const [c2, g2] = canvas(S);
    g2.drawImage(c, 0, 0);
    g2.globalCompositeOperation = "screen";
    g2.fillStyle = "rgba(150,150,155,1)";
    g2.fillRect(0, 0, S, S);
    return { rough, color: tex(c2, { srgb: true }) };
  });

/** Chain mail rings: `{ color, bump }`. */
export const chainmailTextures = (repeat: [number, number] = [10, 10]) =>
  memo(`chain${repeat}`, () => {
    const S = 512,
      N = 8,
      step = S / N;
    const [c, g] = canvas(S);
    const [b, gb] = canvas(S);
    g.fillStyle = "#0b0b0c";
    g.fillRect(0, 0, S, S);
    gb.fillStyle = "#000";
    gb.fillRect(0, 0, S, S);
    const rows = N * 2,
      rowH = S / rows;
    for (let row = -1; row <= rows + 1; row++)
      for (let col = -1; col <= N + 1; col++) {
        const x = col * step + (row % 2 ? step / 2 : 0);
        const y = row * rowH;
        const tilt = row % 2 ? 0.45 : -0.45;
        for (const [ctx, isBump] of [
          [g, false],
          [gb, true],
        ] as [CanvasRenderingContext2D, boolean][]) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(tilt);
          ctx.lineWidth = step * 0.17;
          if (isBump) ctx.strokeStyle = "#fff";
          else {
            const gr = ctx.createLinearGradient(-step * 0.4, -step * 0.3, step * 0.4, step * 0.3);
            gr.addColorStop(0, "#f2f2f2");
            gr.addColorStop(0.45, "#9a9a9e");
            gr.addColorStop(1, "#4a4a4e");
            ctx.strokeStyle = gr;
          }
          ctx.beginPath();
          ctx.ellipse(0, 0, step * 0.42, step * 0.3, 0, 0, Math.PI * 2);
          ctx.stroke();
          if (isBump) {
            ctx.lineWidth = step * 0.06;
            ctx.strokeStyle = "#888";
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    return { color: tex(c, { repeat, srgb: true }), bump: tex(b, { repeat }) };
  });

/** Wood grain (colour map). */
export const woodTexture = (seed = 7, base = "#9a6b3f") =>
  memo(`wood${seed}${base}`, () => {
    const r = rng(seed);
    const [c, g] = canvas(256, 1024);
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 1024);
    for (let i = 0; i < 90; i++) {
      const x = r() * 256;
      g.strokeStyle = `rgba(${r() < 0.5 ? 70 : 170},${r() < 0.5 ? 45 : 120},${r() < 0.5 ? 20 : 70},${0.15 + r() * 0.3})`;
      g.lineWidth = 1 + r() * 4;
      g.beginPath();
      g.moveTo(x, 0);
      for (let y = 0; y <= 1024; y += 64) g.lineTo(x + Math.sin(y * 0.01 + i) * 6, y);
      g.stroke();
    }
    return tex(c, { srgb: true });
  });

/** Woven fabric (bump map). */
export const fabricTexture = (seed = 11, repeat: [number, number] = [6, 6]) =>
  memo(`fabric${seed}${repeat}`, () => {
    const r = rng(seed);
    const [c, g] = canvas(256);
    for (let y = 0; y < 256; y += 2)
      for (let x = 0; x < 256; x += 2) {
        const v = 110 + ((x + y) % 4 ? 20 : -20) + r() * 30;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x, y, 2, 2);
      }
    return tex(c, { repeat });
  });

/** Skin pores (bump map). */
export const skinTexture = (seed = 5) =>
  memo(`skin${seed}`, () => {
    const r = rng(seed);
    const [c, g] = canvas(256);
    g.fillStyle = "#808080";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) {
      const v = 100 + r() * 60;
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
    return tex(c, { repeat: [3, 3] });
  });

/** Soft radial glow sprite (flashes, sparks, light bulbs). */
export const glowTexture = () =>
  memo("glow", () => {
    const [c, g] = canvas(128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.25, "rgba(255,255,255,0.6)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });

// ---------- new (2026-11-26): set dressing ----------
/** Concrete / plaster: `{ color, rough }`, mottled with pores and hairline cracks. */
export const concreteTextures = (seed = 13, base = "#5b5f66") =>
  memo(`concrete${seed}${base}`, () => {
    const r = rng(seed);
    const S = 1024;
    const [c, g] = canvas(S);
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1800; i++) {
      const x = r() * S,
        y = r() * S,
        rad = 6 + r() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const v = r() < 0.5 ? 30 : 210;
      gr.addColorStop(0, `rgba(${v},${v},${v},${0.04 + r() * 0.06})`);
      gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = `rgba(15,15,15,${0.15 + r() * 0.35})`;
      g.fillRect(r() * S, r() * S, 1 + r() * 1.5, 1 + r() * 1.5);
    }
    g.strokeStyle = "rgba(20,20,20,0.35)";
    for (let i = 0; i < 14; i++) {
      let x = r() * S,
        y = r() * S;
      g.lineWidth = 0.6 + r();
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 18; k++) {
        x += (r() - 0.5) * 40;
        y += (r() - 0.3) * 30;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    return { color: tex(c, { srgb: true }), rough: tex(c) };
  });

/** Brushed metal (anisotropic streaks): `{ color, rough }` — aluminium cases, rack panels. */
export const brushedTextures = (seed = 17, base = "#9aa0a8") =>
  memo(`brushed${seed}${base}`, () => {
    const r = rng(seed);
    const [c, g] = canvas(1024, 256);
    g.fillStyle = base;
    g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 2600; i++) {
      const y = r() * 256;
      const v = r() < 0.5 ? 60 : 230;
      g.strokeStyle = `rgba(${v},${v},${v},${0.03 + r() * 0.07})`;
      g.lineWidth = 0.5 + r() * 0.8;
      g.beginPath();
      g.moveTo(r() * 200 - 100, y);
      g.lineTo(1024 + r() * 100, y + (r() - 0.5) * 2);
      g.stroke();
    }
    return { color: tex(c, { srgb: true }), rough: tex(c) };
  });

/** Grime / dust overlay (alpha in luminance): darkens corners and edges when used as aoMap or a decal. */
export const grimeTexture = (seed = 19) =>
  memo(`grime${seed}`, () => {
    const r = rng(seed);
    const S = 512;
    const [c, g] = canvas(S);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 700; i++) {
      const x = r() * S,
        y = r() * S,
        rad = 4 + r() * 50;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(0,0,0,${0.05 + r() * 0.12})`);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    return tex(c);
  });
