// @ts-nocheck — vendored canvas-2D drawing code, kept close to upstream so it stays diffable.
// Typed entry points live in ./index.ts. Port of claude-animation-skills /stick-figure web/{lib,chars,env}.js (MIT).
// Coordinates are in a 1080×1920 design space unless you set another size (setStickSize).
/* eslint-disable */

// ======================================================== lib.js
// ---------- core helpers ----------
export let W = 1080, H = 1920;
export const FPS = 30;
/** Set the drawing size (called by <StickCanvas> before each draw). */
export const setStickSize = (w, h) => { W = w; H = h; };
export const INK = '#221c22';
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, v) => clamp((v - a) / (b - a));
export const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const easeIn = t => t * t * t;
export const backOut = t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export const elastic = t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI) / 3) + 1;
export const TAU = Math.PI * 2;

// keyframes: [[t, v], ...] (v number or array), easing per segment
export function kf(t, keys, fn = ease) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t <= t1) {
      const e = (keys[i + 1][2] || fn)(inv(t0, t1, t));
      if (Array.isArray(v0)) return v0.map((x, j) => lerp(x, v1[j], e));
      return lerp(v0, v1, e);
    }
  }
  return keys[keys.length - 1][1];
}
// deterministic pseudo random
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
export function shake(t, amp, freq = 1, seed = 0) {
  return [amp * (Math.sin(t * 13.1 * freq + seed) * .6 + Math.sin(t * 7.3 * freq + 1.3 + seed) * .4),
          amp * (Math.sin(t * 11.7 * freq + 2.1 + seed) * .6 + Math.sin(t * 5.9 * freq + .4 + seed) * .4)];
}

// ---------- drawing primitives ----------
export function path(ctx, pts, close = true) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}
export function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}
export function fillStroke(ctx, fill, lw = 6, stroke = INK) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
}
export function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.01, r), 0, TAU); }
export function ellipse(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), rot, 0, TAU); }
export function line(ctx, x1, y1, x2, y2, lw, col = INK) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.stroke();
}
export function shadeShape(ctx, drawPath, side = 1, amt = .16, w = .45, bbox) {
  // darken one side of a shape (cel shading)
  ctx.save(); drawPath(); ctx.clip();
  const [x, y, bw, bh] = bbox;
  ctx.fillStyle = `rgba(30,10,40,${amt})`;
  if (side > 0) ctx.fillRect(x + bw * (1 - w), y, bw * w + 2, bh); else ctx.fillRect(x - 2, y, bw * w, bh);
  ctx.restore();
}
export function cloudShape(ctx, x, y, s, seed = 1) {
  const r = rng(seed); ctx.beginPath();
  const bumps = [[-1.1, .15, .45], [-.55, -.2, .62], [.1, -.38, .72], [.75, -.12, .55], [1.2, .18, .4]];
  bumps.forEach(([bx, by, br]) => { const k = .85 + r() * .3; ctx.moveTo(x + (bx + br * k) * s, y + by * s); ctx.arc(x + bx * s, y + by * s, br * k * s, 0, TAU); });
  ctx.rect(x - 1.3 * s, y + .05 * s, 2.6 * s, .4 * s);
}
export function drawCloud(ctx, x, y, s, seed = 1, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  // outline pass
  cloudShape(ctx, x, y, s, seed); ctx.lineWidth = Math.max(3, s * .05); ctx.strokeStyle = 'rgba(70,120,170,.55)'; ctx.stroke();
  cloudShape(ctx, x, y, s, seed); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.save(); cloudShape(ctx, x, y, s, seed); ctx.clip();
  ctx.fillStyle = '#d6e8f7'; ctx.fillRect(x - 1.5 * s, y + .12 * s, 3 * s, .5 * s);
  ctx.restore(); ctx.restore();
}
// cartoon puff (smoke / dust)
export function puff(ctx, x, y, r, t, col = '#f3efe6', seed = 3, alpha = 1) {
  if (alpha <= 0) return;
  const R = rng(seed); ctx.save(); ctx.globalAlpha = alpha;
  const blobs = [];
  for (let i = 0; i < 6; i++) { const a = R() * TAU; const d = r * (.3 + R() * .5); blobs.push([x + Math.cos(a) * d, y + Math.sin(a) * d * .7, r * (.35 + R() * .3)]); }
  ctx.beginPath(); blobs.forEach(b => { ctx.moveTo(b[0] + b[2], b[1]); ctx.arc(b[0], b[1], b[2], 0, TAU); });
  ctx.lineWidth = r * .12; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); blobs.forEach(b => { ctx.moveTo(b[0] + b[2], b[1]); ctx.arc(b[0], b[1], b[2], 0, TAU); }); ctx.fillStyle = col; ctx.fill();
  ctx.beginPath(); blobs.forEach(b => { ctx.moveTo(b[0] + b[2] * .6, b[1] - b[2] * .25); ctx.arc(b[0] - b[2] * .1, b[1] - b[2] * .25, b[2] * .5, 0, TAU); });
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  ctx.restore();
}
// comic impact star
export function burst(ctx, x, y, r, n = 11, fill = '#ffd23a', seed = 5, inner = .55) {
  const R = rng(seed); const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU; const rr = i % 2 ? r * inner * (.85 + R() * .3) : r * (.8 + R() * .4); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
  path(ctx, pts); fillStroke(ctx, fill, r * .07);
}
export function star5(ctx, x, y, r, rot = 0, fill = '#ffe14d') {
  const pts = []; for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? r * .45 : r; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
  path(ctx, pts); fillStroke(ctx, fill, r * .18);
}
export function sweat(ctx, x, y, s, a = 1) {
  ctx.save(); ctx.globalAlpha = a; ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x + s * .7, y, x, y + s * .55); ctx.quadraticCurveTo(x - s * .7, y, x, y - s);
  fillStroke(ctx, '#8fd8ff', s * .16); circle(ctx, x - s * .12, y + s * .05, s * .14); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
}
export function text(ctx, str, x, y, size, fill = '#fff', stroke = INK, sw = 0, font = 'Poppins', weight = 700, align = 'center') {
  ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (sw) { ctx.lineWidth = sw; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
  ctx.fillStyle = fill; ctx.fillText(str, x, y);
}

// ======================================================== chars.js
// ---------- stick figure character ----------
export const HEAD = '#f6f2ea', HEAD_SH = '#dcd5ca';
export const PAL = {
  red: ['#e0392f', '#f6f1e8'], blue: ['#2f63c9', '#f6f1e8'], yellow: ['#f2b52a', '#f2b52a'],
  green: ['#3fa35b', '#3fa35b'], navy: ['#2a3f8f', '#f6f1e8'], purple: ['#7a4bc4', '#7a4bc4'],
};
export function limbPts(ox, oy, side, a1, a2, l1, l2) {
  const ex = ox + side * Math.sin(a1) * l1, ey = oy + Math.cos(a1) * l1;
  const b = a1 + a2; const hx = ex + side * Math.sin(b) * l2, hy = ey + Math.cos(b) * l2;
  return [[ox, oy], [ex, ey], [hx, hy], b];
}
export function drawStick(ctx, o) {
  const s = o.s || 400, flip = o.flip || 1;
  const sil = o.sil; // silhouette colour or undefined
  const lw = .017, limbW = .028;
  const ink = sil || INK;
  const bounce = o.bob || 0;
  ctx.save();
  ctx.translate(o.x, o.y);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  // contact shadow
  if (o.shadow !== false && !sil) {
    ctx.save(); ctx.scale(s, s); ellipse(ctx, 0, 0, .2 * (o.shadowScale || 1), .035 * (o.shadowScale || 1)); ctx.fillStyle = 'rgba(40,20,30,.22)'; ctx.fill(); ctx.restore();
  }
  ctx.scale(s * flip, s * (o.squash || 1)); ctx.scale(1, 1);
  ctx.rotate(o.lean || 0);
  ctx.translate(0, bounce);
  const legs = o.legs || { L: [.12, -.05], R: [.12, -.05] };
  const arms = o.arms || { L: [.35, -.15], R: [.35, -.15] };
  const hipY = -.3, shY = -.535;
  // legs
  const legP = {};
  for (const [k, side] of [['L', -1], ['R', 1]]) {
    const [a1, a2] = legs[k];
    const p = limbPts(side * .055, hipY, side, a1, a2, .155, .155); legP[k] = p;
    ctx.beginPath(); ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.lineTo(...p[2]);
    ctx.lineWidth = limbW; ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    ellipse(ctx, p[2][0] + side * .022, p[2][1] + .004, .042, .022, 0); ctx.fillStyle = ink; ctx.fill();
  }
  // torso (bean)
  const tw = .25, tTop = -.62, tBot = -.27;
  const torso = () => { ctx.beginPath(); ctx.roundRect(-tw / 2, tTop, tw, tBot - tTop, [.1, .1, .12, .12]); };
  const cols = o.cols || PAL.red;
  if (sil) { torso(); ctx.fillStyle = sil; ctx.fill(); }
  else {
    torso(); ctx.fillStyle = cols[0]; ctx.fill();
    if (cols[1] !== cols[0]) {
      ctx.save(); torso(); ctx.clip(); ctx.fillStyle = cols[1];
      for (let i = 0; i < 6; i++) ctx.fillRect(-tw, tTop + .035 + i * .07, tw * 2, .035);
      ctx.restore();
    }
    if (o.vest) { ctx.save(); torso(); ctx.clip(); ctx.fillStyle = o.vest; ctx.fillRect(-tw / 2 - .01, tTop, .07, 1); ctx.fillRect(tw / 2 - .06, tTop, .07, 1); ctx.restore(); }
    if (o.belt !== false) { ctx.save(); torso(); ctx.clip(); ctx.fillStyle = '#4a2c1c'; ctx.fillRect(-tw, -.34, tw * 2, .035); ctx.fillStyle = '#e8c04a'; ctx.fillRect(-.022, -.343, .044, .041); ctx.restore(); }
    shadeShape(ctx, torso, 1, .18, .38, [-tw / 2, tTop, tw, tBot - tTop]);
    torso(); fillStroke(ctx, null, lw);
  }
  // arms
  const handP = {};
  for (const [k, side] of [['L', -1], ['R', 1]]) {
    const al = o.armLen || 1;
    let a1, a2;
    if (arms[k].ik) [a1, a2] = ik(side, side * .1, shY, arms[k].ik[0], arms[k].ik[1], .14 * al, .13 * al, arms[k].bend || 1);
    else [a1, a2] = arms[k];
    const p = limbPts(side * .1, shY, side, a1, a2, .14 * al, .13 * al); handP[k] = p;
    if (o.propBehind) o.propBehind(ctx, k, p[2], p[3], side);
    ctx.beginPath(); ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.lineTo(...p[2]);
    ctx.lineWidth = limbW; ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    if (o.prop) o.prop(ctx, k, p[2], p[3], side);
    circle(ctx, p[2][0], p[2][1], .03); ctx.fillStyle = ink; ctx.fill();
  }
  // head
  const hr = .19, hx = 0, hy = -.765;
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(o.headTilt || 0); ctx.translate(-hx, -hy);
  if (sil) { circle(ctx, hx, hy, hr); ctx.fillStyle = sil; ctx.fill(); }
  else {
    circle(ctx, hx, hy, hr); ctx.fillStyle = HEAD; ctx.fill();
    ctx.save(); circle(ctx, hx, hy, hr); ctx.clip(); circle(ctx, hx - .05, hy - .045, hr * 1.02); ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.beginPath(); ctx.arc(hx, hy, hr + .01, 0, TAU); ctx.arc(hx - .045, hy - .04, hr * 1.0, 0, TAU, true); ctx.fillStyle = HEAD_SH; ctx.fill(); ctx.restore();
    if (o.blush) { ellipse(ctx, hx - .1, hy + .06, .035, .02); ellipse(ctx, hx + .1, hy + .06, .035, .02); ctx.fillStyle = 'rgba(240,120,120,.35)'; ctx.fill(); }
  }
  // hat
  const hat = o.hat || 'bandana';
  if (!sil) {
    if (hat === 'bandana') drawBandana(ctx, hx, hy, hr, o.hatCol || '#d8312b', o.dotCol || '#fff', lw);
    else if (hat === 'sailor') drawSailorHat(ctx, hx, hy, hr, lw);
    else if (hat === 'captain') drawCaptainHat(ctx, hx, hy, hr, lw);
  }
  if (!sil) { circle(ctx, hx, hy, hr); fillStroke(ctx, null, lw); }
  // face
  drawFace(ctx, hx, hy, hr, o.face || {}, o, sil);
  ctx.restore();
  ctx.restore();
}
export function drawBandana(ctx, hx, hy, hr, col, dot, lw) {
  const cut = hy - hr * .18;
  const shape = () => {
    ctx.beginPath(); ctx.arc(hx, hy, hr + .006, Math.PI + .52, -.52 + 0);
    ctx.quadraticCurveTo(hx + hr * .2, cut + .05, hx, cut + .03);
    ctx.quadraticCurveTo(hx - hr * .5, cut + .02, hx - hr * .86, cut + .02); ctx.closePath();
  };
  // knot tails (left side)
  ctx.beginPath(); ctx.moveTo(hx - hr * .85, cut - .01); ctx.quadraticCurveTo(hx - hr * 1.35, cut + .02, hx - hr * 1.32, cut + .12); ctx.lineTo(hx - hr * 1.12, cut + .05); ctx.closePath(); fillStroke(ctx, col, lw);
  ctx.beginPath(); ctx.moveTo(hx - hr * .85, cut - .01); ctx.quadraticCurveTo(hx - hr * 1.45, cut - .06, hx - hr * 1.5, cut + .03); ctx.lineTo(hx - hr * 1.2, cut + .01); ctx.closePath(); fillStroke(ctx, col, lw);
  shape(); ctx.fillStyle = col; ctx.fill();
  ctx.save(); shape(); ctx.clip();
  ctx.fillStyle = dot; const r = rng(7);
  for (let i = -3; i <= 3; i++) for (let j = 0; j < 3; j++) { circle(ctx, hx + i * .055 + (j % 2) * .027, hy - hr + .03 + j * .045, .012); ctx.fill(); }
  ctx.fillStyle = 'rgba(40,0,30,.18)'; ctx.fillRect(hx + hr * .35, hy - hr - .02, hr, hr);
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ellipse(ctx, hx - hr * .35, hy - hr * .78, hr * .25, hr * .08, -.3); ctx.fill();
  ctx.restore();
  shape(); fillStroke(ctx, null, lw);
  circle(ctx, hx - hr * .9, cut + .0, .03); fillStroke(ctx, col, lw);
}
export function drawSailorHat(ctx, hx, hy, hr, lw) {
  const top = hy - hr * .78;
  ctx.beginPath(); ctx.moveTo(hx - hr * .85, top + .02); ctx.quadraticCurveTo(hx - hr * .75, top - .2, hx, top - .21); ctx.quadraticCurveTo(hx + hr * .75, top - .2, hx + hr * .85, top + .02); ctx.closePath(); fillStroke(ctx, '#f8f8f6', lw);
  rrect(ctx, hx - hr * .95, top - .015, hr * 1.9, .05, .02); fillStroke(ctx, '#2a4f9e', lw);
  ctx.save(); ctx.beginPath(); ctx.moveTo(hx - hr * .85, top + .02); ctx.quadraticCurveTo(hx - hr * .7, top - .12, hx, top - .13); ctx.quadraticCurveTo(hx + hr * .7, top - .12, hx + hr * .85, top + .02); ctx.closePath(); ctx.clip(); ctx.fillStyle = 'rgba(30,40,80,.12)'; ctx.fillRect(hx + hr * .3, top - .2, hr, .3); ctx.restore();
}
export function drawCaptainHat(ctx, hx, hy, hr, lw) {
  const top = hy - hr * .7;
  ctx.beginPath(); ctx.moveTo(hx - hr * 1.35, top + .02); ctx.quadraticCurveTo(hx - hr * .6, top - .2, hx, top - .07); ctx.quadraticCurveTo(hx + hr * .6, top - .2, hx + hr * 1.35, top + .02); ctx.quadraticCurveTo(hx, top + .06, hx - hr * 1.35, top + .02); fillStroke(ctx, '#2b2230', lw);
  ctx.beginPath(); ctx.moveTo(hx - hr * 1.2, top + .0); ctx.quadraticCurveTo(hx, top + .04, hx + hr * 1.2, top); ctx.lineWidth = .012; ctx.strokeStyle = '#e8c04a'; ctx.stroke();
}
export function drawFace(ctx, hx, hy, hr, f, o, sil) {
  const turn = f.turn || 0;
  const ex = .072, ey = hy - .005, er = f.eyeR || .042;
  const look = f.look || [0, 0];
  const patch = o.patch; // {pos:-1..1, lift:0..1}
  const kind = f.eyes || 'normal';
  const glow = sil && o.eyesGlow;
  if (sil && !glow) return;
  for (const side of [-1, 1]) {
    const x = hx + side * ex + turn * .06, y = ey;
    // covered by patch?
    if (patch && Math.abs(patch.pos - side) < .35 && (patch.lift || 0) < .35) continue;
    const blink = f.blink || 0;
    const k = (f.eyesL && side < 0) ? f.eyesL : (f.eyesR && side > 0) ? f.eyesR : kind;
    ctx.lineWidth = .015; ctx.strokeStyle = glow ? '#fff' : INK; ctx.lineCap = 'round';
    if (k === 'squint') {
      ctx.beginPath(); ctx.moveTo(x - side * .035, y - .03); ctx.lineTo(x + side * .03, y); ctx.lineTo(x - side * .035, y + .03); ctx.stroke(); continue;
    }
    if (k === 'happy') { ctx.beginPath(); ctx.arc(x, y + .015, .032, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); continue; }
    if (k === 'spiral') {
      ctx.beginPath(); const rot = (o.t || 0) * 9 * side;
      for (let a = 0; a < 14; a += .3) { const r = .004 + a * .0032; const px = x + Math.cos(a + rot) * r, py = y + Math.sin(a + rot) * r; a ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.lineWidth = .011; ctx.stroke(); continue;
    }
    if (k === 'x') { const xc = glow ? '#fff' : INK; line(ctx, x - .03, y - .03, x + .03, y + .03, .018, xc); line(ctx, x + .03, y - .03, x - .03, y + .03, .018, xc); continue; }
    let r = k === 'wide' ? er * 1.3 : er;
    const pr = k === 'wide' ? r * .3 : (f.pupil || .45) * r;
    ctx.save();
    ellipse(ctx, x, y, r, r * (1 - blink * .92)); ctx.fillStyle = glow ? '#fff' : '#fff'; ctx.fill();
    if (!glow) { ctx.lineWidth = .013; ctx.strokeStyle = INK; ctx.stroke(); }
    ellipse(ctx, x, y, r, r * (1 - blink * .92)); ctx.clip();
    const px = x + look[0] * r * .45, py = y + look[1] * r * .45;
    circle(ctx, px, py, pr); ctx.fillStyle = INK; ctx.fill();
    if (pr > .012) { circle(ctx, px - pr * .35, py - pr * .35, pr * .3); ctx.fillStyle = '#fff'; ctx.fill(); }
    if (k === 'smug' || k === 'half') { ctx.fillStyle = sil || HEAD; ctx.fillRect(x - r - .01, y - r - .01, r * 2 + .02, r * (k === 'half' ? .9 : 1.05)); line(ctx, x - r, y - r * (k === 'half' ? .1 : -.05), x + r, y - r * (k === 'half' ? .1 : -.05), .014); }
    ctx.restore();
  }
  if (glow) return;
  // brows
  if (f.brow !== false) {
    const by = ey - .07 - (f.browUp || 0) * .03; const ba = f.browAng || 0;
    for (const side of [-1, 1]) {
      const x = hx + side * ex + turn * .06; const up = (f.browOne && side === f.browOne) ? .03 : 0;
      ctx.save(); ctx.translate(x, by - up); ctx.rotate(side * ba);
      ctx.beginPath(); ctx.moveTo(-.03, .006); ctx.quadraticCurveTo(0, -.01, .03, .006); ctx.lineWidth = .014; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke(); ctx.restore();
    }
  }
  // mouth
  const mx = hx + turn * .06, my = hy + .085; const m = f.mouth || 'smile';
  ctx.lineWidth = .014; ctx.strokeStyle = INK; ctx.lineCap = 'round';
  if (m === 'smile') { ctx.beginPath(); ctx.arc(mx, my - .04, .045, .5, Math.PI - .5); ctx.stroke(); }
  else if (m === 'flat') { line(ctx, mx - .03, my, mx + .03, my, .014); }
  else if (m === 'frown') { ctx.beginPath(); ctx.arc(mx, my + .04, .04, Math.PI + .6, -.6); ctx.stroke(); }
  else if (m === 'smirk') { ctx.beginPath(); ctx.moveTo(mx - .035, my + .005); ctx.quadraticCurveTo(mx + .01, my + .02, mx + .045, my - .02); ctx.stroke(); }
  else if (m === 'o') { ellipse(ctx, mx, my + .005, .02, .026); fillStroke(ctx, '#5a1e24', .012); }
  else if (m === 'grin' || m === 'teeth') {
    const w = m === 'teeth' ? .06 : .058, h = m === 'teeth' ? .045 : .042;
    const mp = () => { ctx.beginPath(); if (m === 'grin') { ctx.moveTo(mx - w, my - .015); ctx.quadraticCurveTo(mx, my - .005, mx + w, my - .015); ctx.quadraticCurveTo(mx + w * .8, my + h * 1.5, mx, my + h * 1.3); ctx.quadraticCurveTo(mx - w * .8, my + h * 1.5, mx - w, my - .015); ctx.closePath(); } else ctx.roundRect(mx - w / 2 * 1.4, my - h / 2, w * 1.4, h, .012); };
    mp(); ctx.fillStyle = m === 'grin' ? '#7a2630' : '#fff'; ctx.fill(); ctx.save(); mp(); ctx.clip();
    if (m === 'teeth') { line(ctx, mx - w, my, mx + w, my, .008); for (let i = -2; i <= 2; i++) line(ctx, mx + i * .017, my - h, mx + i * .017, my + h, .008); }
    else { ctx.fillStyle = '#fff'; ctx.fillRect(mx - w, my - .03, w * 2, .03); ellipse(ctx, mx, my + h * 1.25, w * .5, h * .45); ctx.fillStyle = '#e8707a'; ctx.fill(); }
    ctx.restore(); mp(); ctx.lineWidth = .013; ctx.strokeStyle = INK; ctx.stroke();
  }
  // patch
  if (patch) {
    const side = patch.pos, lift = patch.lift || 0;
    const px = hx + side * ex + turn * .06, py = ey - lift * .1 - (1 - side * side) * .1;
    // strap
    ctx.beginPath(); ctx.moveTo(hx - hr * .98, hy - hr * .28 - (lift * .02)); ctx.quadraticCurveTo(px, py - .04, hx + hr * .98, hy - hr * .35 - lift * .02);
    ctx.lineWidth = .011; ctx.strokeStyle = INK; ctx.stroke();
    ellipse(ctx, px, py, .052, .046, side * .1); fillStroke(ctx, '#1e1a20', .012);
    ellipse(ctx, px - .015, py - .017, .016, .008, -.4); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
  }
}
// common poses (angle pairs)
export const POSE = {
  idle: { arms: { L: [.3, -.1], R: [.3, -.1] }, legs: { L: [.1, -.04], R: [.1, -.04] } },
  handsUp: { arms: { L: [2.5, .3], R: [2.5, .3] }, legs: { L: [.2, -.1], R: [.2, -.1] } },
  hips: { arms: { L: [.9, -2.2], R: [.9, -2.2] }, legs: { L: [.14, -.04], R: [.14, -.04] } },
};

export function ik(side, sx, sy, tx, ty, l1, l2, bend = 1) {
  let vx = tx - sx, vy = ty - sy; let d = Math.hypot(vx, vy);
  const md = (l1 + l2) * .999; if (d > md) d = md; d = Math.max(d, Math.abs(l1 - l2) + 1e-4);
  const at = Math.atan2(side * vx, vy);
  const al = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const be = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  return [at + bend * al, -bend * (Math.PI - be)];
}
export function sparkle(ctx, x, y, r, a = 1) {
  if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = r * .08; ctx.strokeStyle = 'rgba(255,230,120,.9)'; ctx.stroke(); ctx.restore();
}
export function drawChest(ctx, x, y, s, open = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  // gold pile
  if (open > 0) { ctx.beginPath(); ctx.ellipse(0, -150, 120, 50 * open, 0, Math.PI, 0); fillStroke(ctx, '#f2c230', 5); for (let i = 0; i < 9; i++) { circle(ctx, -90 + i * 22, -152 - (i % 3) * 12 * open, 13); fillStroke(ctx, '#ffd84a', 3); } }
  rrect(ctx, -140, -150, 280, 150, 10); fillStroke(ctx, '#9a5a2a', 6);
  ctx.save(); rrect(ctx, -140, -150, 280, 150, 10); ctx.clip(); ctx.fillStyle = 'rgba(40,10,0,.25)'; ctx.fillRect(40, -160, 200, 200); ctx.restore();
  for (const bx of [-110, 90]) { rrect(ctx, bx, -150, 22, 150, 4); fillStroke(ctx, '#d9a84a', 4); }
  rrect(ctx, -22, -110, 44, 46, 6); fillStroke(ctx, '#e8c04a', 4);
  // lid (open, tilted back)
  ctx.save(); ctx.translate(0, -150); ctx.scale(1, -1 + (1 - open) * 2 * 0 + 1 * 0 + 1);
  ctx.beginPath(); ctx.moveTo(-145, 0); ctx.lineTo(145, 0); ctx.lineTo(150, -70 * open - 8); ctx.quadraticCurveTo(0, -120 * open - 10, -150, -70 * open - 8); ctx.closePath(); fillStroke(ctx, '#8a4f24', 6);
  ctx.restore();
  ctx.restore();
}

// ======================================================== env.js
// ---------- environment & props ----------
export function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`; }

export function applyCam(ctx, cam, depth = 1) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const z = 1 + (cam.z - 1) * depth;
  ctx.translate(W / 2, H / 2); ctx.rotate((cam.r || 0) * depth); ctx.scale(z, z);
  ctx.translate(-(W / 2 + (cam.x - W / 2) * depth), -(H / 2 + (cam.y - H / 2) * depth)); // was 540/960 (9:16 only)
}
export function drawSky(ctx, top = '#3ea6ee', bot = '#c9ecfb', y0 = -400, y1 = 1100) {
  const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, top); g.addColorStop(1, bot);
  ctx.fillStyle = g; ctx.fillRect(-2000, y0 - 2000, 5080, y1 - y0 + 4000);
}
export function drawSun(ctx, x, y, r, t, power = 1) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, r * .2, x, y, r * 4.5);
  g.addColorStop(0, `rgba(255,250,210,${.9 * power})`); g.addColorStop(.25, `rgba(255,230,150,${.35 * power})`); g.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
  // rays
  ctx.translate(x, y); ctx.rotate(t * .15);
  for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); ctx.beginPath(); ctx.moveTo(-r * .18, r * 1.2); ctx.lineTo(r * .18, r * 1.2); ctx.lineTo(0, r * (2.6 + (i % 2) * .8)); ctx.closePath(); ctx.fillStyle = `rgba(255,240,170,${.22 * power})`; ctx.fill(); }
  ctx.restore();
  circle(ctx, x, y, r); ctx.fillStyle = '#fffbe6'; ctx.fill();
  circle(ctx, x, y, r * .82); ctx.fillStyle = '#fff6c4'; ctx.fill();
}
export function pillar(ctx, x, base, w, h, seed, haze = 0, sky = '#bfe6f8') {
  const R = rng(seed); const top = base - h;
  const pts = [];
  const n = 7;
  for (let i = 0; i <= n; i++) pts.push([x - w / 2 + (R() - .5) * w * .12 - Math.sin(i / n * Math.PI) * w * .04, top + h * i / n]);
  const rpts = [];
  for (let i = n; i >= 0; i--) rpts.push([x + w / 2 + (R() - .5) * w * .12 + Math.sin(i / n * Math.PI) * w * .03, top + h * i / n]);
  const shape = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); pts.forEach(p => ctx.lineTo(...p)); rpts.forEach(p => ctx.lineTo(...p)); ctx.closePath(); };
  const light = mix('#f7d39e', sky, haze), mid = mix('#e9a971', sky, haze), dark = mix('#c97c55', sky, haze);
  shape(); ctx.fillStyle = light; ctx.fill();
  ctx.save(); shape(); ctx.clip();
  ctx.fillStyle = mid; ctx.fillRect(x + w * .05, top, w, h);
  ctx.fillStyle = dark; ctx.fillRect(x + w * .3, top, w, h);
  // strata
  ctx.strokeStyle = mix('#a86f4e', sky, haze); ctx.lineWidth = Math.max(1.5, w * .025);
  for (let i = 1; i < 9; i++) { const yy = top + h * (i / 9) + (R() - .5) * 10; ctx.beginPath(); ctx.moveTo(x - w, yy); ctx.quadraticCurveTo(x, yy + (R() - .5) * 18, x + w, yy + 4); ctx.stroke(); }
  // vines
  ctx.strokeStyle = mix('#4c9a52', sky, haze); ctx.lineWidth = Math.max(2, w * .05);
  for (let i = 0; i < 3; i++) { const vx = x - w / 2 + R() * w; ctx.beginPath(); ctx.moveTo(vx, top); ctx.quadraticCurveTo(vx + (R() - .5) * 20, top + h * .2, vx + (R() - .5) * 10, top + h * (.15 + R() * .3)); ctx.stroke(); }
  ctx.restore();
  shape(); ctx.lineWidth = Math.max(2, w * .03); ctx.strokeStyle = mix('#6b3f2e', sky, haze * .9); ctx.stroke();
  // green top
  const gr = () => { ctx.beginPath(); for (let i = 0; i < 6; i++) { const bx = x - w * .55 + i * w * .22, br = w * (.18 + R() * .1); ctx.moveTo(bx + br, top + 4); ctx.arc(bx, top + 2 - br * .3, br, 0, TAU); } };
  const R2 = rng(seed + 9); const saved = R;
  ctx.save();
  const blobs = []; for (let i = 0; i < 6; i++) blobs.push([x - w * .55 + i * w * .22, top - w * .02 - R2() * w * .08, w * (.16 + R2() * .1)]);
  ctx.beginPath(); blobs.forEach(b => { ctx.moveTo(b[0] + b[2], b[1]); ctx.arc(b[0], b[1], b[2], 0, TAU); });
  ctx.lineWidth = Math.max(2, w * .03); ctx.strokeStyle = mix('#245e33', sky, haze); ctx.stroke();
  ctx.fillStyle = mix('#4fae5c', sky, haze); ctx.fill();
  ctx.beginPath(); blobs.forEach(b => { ctx.moveTo(b[0] + b[2] * .6, b[1] - b[2] * .2); ctx.arc(b[0] - b[2] * .15, b[1] - b[2] * .25, b[2] * .55, 0, TAU); });
  ctx.fillStyle = mix('#7fd06e', sky, haze); ctx.fill();
  ctx.restore();
}
export function drawPillars(ctx, base, set = 'A', haze = 0) {
  const sets = {
    A: [[80, 210, 560, 1, .55], [300, 150, 420, 2, .65], [930, 230, 640, 3, .5], [700, 120, 360, 4, .7], [1150, 160, 480, 5, .6], [-120, 170, 470, 6, .6]],
    B: [[160, 260, 700, 11, .45], [520, 140, 380, 12, .7], [860, 200, 560, 13, .55], [-60, 150, 420, 14, .62], [1180, 220, 520, 15, .55]],
  };
  const list = sets[set].slice().sort((a, b) => b[4] - a[4]);
  for (const [x, w, h, seed, hz] of list) pillar(ctx, x, base + 30, w, h, seed, clamp((hz - .42) * 1.1 + haze));
}
export function drawSea(ctx, horizon, t, depthTo = 2600, palette = ['#7fd3e0', '#18a3c0', '#0d7fa6']) {
  const g = ctx.createLinearGradient(0, horizon, 0, horizon + 900);
  g.addColorStop(0, palette[0]); g.addColorStop(.25, palette[1]); g.addColorStop(1, palette[2]);
  ctx.fillStyle = g; ctx.fillRect(-2000, horizon, 5080, depthTo);
  // wave dashes
  const R = rng(42);
  ctx.strokeStyle = 'rgba(210,250,255,.55)'; ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const d = R(); const y = horizon + 10 + d * d * 900; const sc = .3 + d * 1.6;
    const x = ((R() * 2400 + t * 12 * sc) % 2400) - 650;
    ctx.lineWidth = 2 + sc * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 22 * sc, y - 6 * sc, x + 44 * sc, y); ctx.stroke();
  }
  // horizon line glow
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-2000, horizon - 2, 5080, 5);
}
export function drawShip(ctx, x, y, s, t, o = {}) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 1.6 + (o.ph || 0)) * 4 * s); ctx.rotate(Math.sin(t * 1.2 + (o.ph || 0)) * .015); ctx.scale(s * (o.flip || 1), s);
  const hull = o.hull || '#7d3a22', stripe = o.stripe || '#e2b04a', lw = 5, sail = o.sail || '#f4ead4';
  // masts
  const masts = [[-150, -470], [20, -560], [170, -430]];
  for (const [mx, top] of masts) { rrect(ctx, mx - 8, top, 16, -top, 4); fillStroke(ctx, '#8a5530', lw); }
  // bow jib
  ctx.beginPath(); ctx.moveTo(185, -420); ctx.lineTo(360, -120); ctx.quadraticCurveTo(250, -140, 190, -150); ctx.closePath(); fillStroke(ctx, sail, lw);
  // square sails, billowing
  for (const [mx, top] of masts) {
    const sails = [[top + 30, 150, 120], [top + 165, 190, 150]];
    for (const [sy, sw, sh] of sails) {
      rrect(ctx, mx - sw / 2 - 10, sy - 8, sw + 20, 12, 5); fillStroke(ctx, '#7a4a2a', 4);
      ctx.beginPath(); ctx.moveTo(mx - sw / 2, sy); ctx.lineTo(mx + sw / 2, sy); ctx.quadraticCurveTo(mx + sw / 2 + 28, sy + sh * .55, mx + sw / 2 + 6, sy + sh); ctx.quadraticCurveTo(mx, sy + sh + 16, mx - sw / 2 - 6, sy + sh); ctx.quadraticCurveTo(mx - sw / 2 + 22, sy + sh * .55, mx - sw / 2, sy); ctx.closePath();
      fillStroke(ctx, sail, lw);
      ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(150,100,50,.18)'; ctx.fillRect(mx + sw * .1, sy - 10, sw, sh + 30); ctx.strokeStyle = 'rgba(150,100,50,.3)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx - sw * .2, sy); ctx.quadraticCurveTo(mx - sw * .1, sy + sh * .5, mx - sw * .2, sy + sh); ctx.stroke(); ctx.restore();
    }
  }
  // flag
  const fy = -610, fx = 20;
  ctx.beginPath(); ctx.moveTo(fx + 8, fy); for (let i = 0; i <= 6; i++) ctx.lineTo(fx + 8 + i * 16, fy + Math.sin(t * 6 + i) * 6); ctx.lineTo(fx + 104, fy + 60); for (let i = 6; i >= 0; i--) ctx.lineTo(fx + 8 + i * 16, fy + 60 + Math.sin(t * 6 + i) * 6); ctx.closePath();
  fillStroke(ctx, o.flag || '#1b1820', lw);
  if (o.skull) { circle(ctx, fx + 56, fy + 25, 13); ctx.fillStyle = '#f2efe6'; ctx.fill(); line(ctx, fx + 38, fy + 44, fx + 74, fy + 48, 6, '#f2efe6'); line(ctx, fx + 38, fy + 48, fx + 74, fy + 42, 6, '#f2efe6'); }
  // hull with raised stern castle
  ctx.beginPath(); ctx.moveTo(-330, -150); ctx.lineTo(-200, -150); ctx.lineTo(-190, -95); ctx.lineTo(260, -95); ctx.quadraticCurveTo(330, -110, 370, -160); ctx.lineTo(345, -40); ctx.quadraticCurveTo(290, 45, 170, 50); ctx.lineTo(-230, 50); ctx.quadraticCurveTo(-310, 30, -335, -60); ctx.closePath();
  fillStroke(ctx, hull, lw);
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(255,230,180,.15)'; ctx.fillRect(-400, -160, 800, 40);
  ctx.fillStyle = stripe; ctx.fillRect(-400, -45, 800, 16);
  ctx.fillStyle = '#25140f'; for (let i = 0; i < 8; i++) { rrect(ctx, -200 + i * 55, -78, 26, 22, 4); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,230,140,.8)'; for (let i = 0; i < 2; i++) { rrect(ctx, -300 + i * 50, -135, 26, 28, 4); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-400, 10, 800, 50); ctx.restore();
  // rail
  line(ctx, -190, -95, 270, -95, 8, '#c88b52');
  // water foam
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ellipse(ctx, 0, 50, 360, 12); ctx.fill();
  ctx.restore();
}
// deck floor in perspective. returns geometry helper
export function deckGeom(back, vx = 540, vy = -900) { return { back, vx, vy }; }
export function drawDeckFloor(ctx, back, vx = 540, vy = -1100, x0 = -600, x1 = 1680, bottom = 2400, tint = 0) {
  const g = ctx.createLinearGradient(0, back, 0, bottom);
  g.addColorStop(0, mix('#b8763f', '#1a0f12', tint)); g.addColorStop(1, mix('#d89a5a', '#1a0f12', tint));
  ctx.fillStyle = g; ctx.fillRect(x0, back, x1 - x0, bottom - back);
  // planks: lines from vanishing point
  ctx.strokeStyle = mix('#7a4521', '#000000', tint * .8); ctx.lineWidth = 4;
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const bx = -1600 + i * (4300 / n);
    const k = (back - vy) / (bottom - vy); const tx = vx + (bx - vx) * k;
    ctx.beginPath(); ctx.moveTo(tx, back); ctx.lineTo(bx, bottom); ctx.stroke();
    // alternate plank tint
    if (i % 3 === 0 && i < n) {
      const bx2 = -1600 + (i + 1) * (4300 / n), tx2 = vx + (bx2 - vx) * k;
      path(ctx, [[tx, back], [tx2, back], [bx2, bottom], [bx, bottom]]); ctx.fillStyle = 'rgba(255,220,170,.07)'; ctx.fill();
    }
  }
  // seams across
  ctx.lineWidth = 2.5;
  for (let j = 1; j < 14; j++) { const y = back + Math.pow(j / 14, 1.7) * (bottom - back); ctx.beginPath(); for (let i = 0; i < 9; i++) { const xx = -600 + i * 300 + (j % 2) * 150; ctx.moveTo(xx, y); ctx.lineTo(xx, y + 6 + j * 2); } ctx.stroke(); }
  ctx.fillStyle = 'rgba(60,30,10,.25)'; ctx.fillRect(x0, back, x1 - x0, 14);
}
export function drawBulwark(ctx, back, h = 150, x0 = -600, x1 = 1680, col = '#a9412c') {
  rrect(ctx, x0, back - h, x1 - x0, h + 10, 0); fillStroke(ctx, col, 5);
  ctx.fillStyle = 'rgba(60,10,10,.25)'; ctx.fillRect(x0, back - h * .45, x1 - x0, 6);
  for (let x = x0 + 40; x < x1; x += 160) { rrect(ctx, x, back - h - 6, 26, h + 10, 4); fillStroke(ctx, '#8a3423', 4); }
  rrect(ctx, x0, back - h - 26, x1 - x0, 30, 8); fillStroke(ctx, '#c88b52', 5);
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x0, back - h - 22, x1 - x0, 6);
}
export function drawBarrel(ctx, x, y, s, tint = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const body = () => { ctx.beginPath(); ctx.moveTo(-50, -150); ctx.quadraticCurveTo(-68, -75, -50, 0); ctx.lineTo(50, 0); ctx.quadraticCurveTo(68, -75, 50, -150); ctx.closePath(); };
  body(); ctx.fillStyle = mix('#c07a3d', '#120a0c', tint); ctx.fill();
  ctx.save(); body(); ctx.clip();
  ctx.strokeStyle = mix('#8a4f24', '#000', tint); ctx.lineWidth = 3; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 15, -160); ctx.quadraticCurveTo(i * 20, -75, i * 15, 10); ctx.stroke(); }
  ctx.fillStyle = mix('#3f3a3c', '#000', tint); ctx.fillRect(-80, -128, 160, 12); ctx.fillRect(-80, -34, 160, 12);
  ctx.fillStyle = 'rgba(40,10,10,.25)'; ctx.fillRect(15, -160, 70, 170);
  ctx.fillStyle = 'rgba(255,230,190,.18)'; ctx.fillRect(-40, -160, 18, 170);
  ctx.restore(); body(); fillStroke(ctx, null, 5);
  ellipse(ctx, 0, -150, 50, 13); fillStroke(ctx, mix('#d9995a', '#120a0c', tint), 5);
  ctx.restore();
}
export function drawCrate(ctx, x, y, w, h, tint = 0, label) {
  rrect(ctx, x - w / 2, y - h, w, h, 6); fillStroke(ctx, mix('#c28a4e', '#120a0c', tint), 5);
  ctx.save(); rrect(ctx, x - w / 2, y - h, w, h, 6); ctx.clip();
  ctx.strokeStyle = mix('#8a5a2c', '#000', tint); ctx.lineWidth = 3; for (let i = 1; i < 4; i++) line(ctx, x - w / 2, y - h + i * h / 4, x + w / 2, y - h + i * h / 4, 3, mix('#8a5a2c', '#000', tint));
  ctx.fillStyle = 'rgba(40,10,10,.2)'; ctx.fillRect(x + w * .2, y - h, w, h); ctx.restore();
  rrect(ctx, x - w / 2 - 4, y - h - 4, w + 8, 18, 4); fillStroke(ctx, mix('#9a6232', '#120a0c', tint), 4);
  rrect(ctx, x - w / 2 - 4, y - 16, w + 8, 18, 4); fillStroke(ctx, mix('#9a6232', '#120a0c', tint), 4);
  if (label) text(ctx, label, x, y - h / 2, h * .2, mix('#5a2e16', '#000', tint), null, 0, 'Lora', 700);
}
export function drawCannon(ctx, x, y, s, ang = -.08, flip = 1, tint = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * flip, s);
  // carriage
  path(ctx, [[-120, -10], [110, -10], [90, -90], [-40, -110], [-120, -80]]); fillStroke(ctx, mix('#b9462f', '#100a0c', tint), 5);
  ctx.save(); ctx.rotate(ang); ctx.translate(0, -120);
  ctx.beginPath(); ctx.moveTo(-150, -38); ctx.lineTo(230, -26); ctx.lineTo(240, -32); ctx.lineTo(250, -32); ctx.lineTo(250, 32); ctx.lineTo(240, 32); ctx.lineTo(230, 26); ctx.lineTo(-150, 38); ctx.quadraticCurveTo(-190, 0, -150, -38); ctx.closePath();
  fillStroke(ctx, mix('#555b66', '#08080a', tint), 5);
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-140, -26, 360, 9);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-140, 10, 370, 18);
  for (const bx of [-90, 40, 170]) { rrect(ctx, bx, -40, 14, 80, 4); fillStroke(ctx, mix('#454a54', '#08080a', tint), 4); }
  ctx.restore();
  for (const wx of [-80, 70]) { circle(ctx, wx, -12, 34); fillStroke(ctx, mix('#8b3a26', '#100a0c', tint), 5); circle(ctx, wx, -12, 10); fillStroke(ctx, '#3a3034', 4); }
  ctx.restore();
}
export function drawMast(ctx, x, top, bottom, w = 60) {
  rrect(ctx, x - w / 2, top, w, bottom - top, 10); fillStroke(ctx, '#b47a43', 5);
  ctx.save(); rrect(ctx, x - w / 2, top, w, bottom - top, 10); ctx.clip(); ctx.fillStyle = 'rgba(60,20,0,.25)'; ctx.fillRect(x + w * .1, top, w, bottom - top); ctx.fillStyle = 'rgba(255,240,200,.25)'; ctx.fillRect(x - w * .3, top, w * .15, bottom - top); ctx.restore();
  for (let y = top + 200; y < bottom - 100; y += 380) { rrect(ctx, x - w / 2 - 8, y, w + 16, 22, 6); fillStroke(ctx, '#5a4a48', 4); }
}
export function drawRigging(ctx, x0, y0, x1, y1, rungs = 10, w = 120) {
  ctx.strokeStyle = '#6d5236'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  line(ctx, x0 - w / 2, y0, x1 - w / 4, y1, 6, '#5d4630'); line(ctx, x0 + w / 2, y0, x1 + w / 4, y1, 6, '#5d4630');
  for (let i = 1; i < rungs; i++) { const t = i / rungs; line(ctx, lerp(x0 - w / 2, x1 - w / 4, t), lerp(y0, y1, t), lerp(x0 + w / 2, x1 + w / 4, t), lerp(y0, y1, t), 4, '#5d4630'); }
}
export function drawSailCorner(ctx, x, y, w, h, t) {
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + Math.sin(t) * 6); ctx.quadraticCurveTo(x + w * .6 + Math.sin(t * 1.3) * 10, y + h * .6, x, y + h); ctx.closePath();
  fillStroke(ctx, '#f1e5c9', 6); ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(150,110,60,.18)'; ctx.fillRect(x + w * .4, y, w, h); ctx.restore();
}
export function drawHatch(ctx, cx, cy, w, h, depthCol = '#0b0709') {
  // perspective trapezoid hole: top edge narrower
  const tl = [cx - w * .42, cy - h / 2], tr = [cx + w * .42, cy - h / 2], br = [cx + w / 2, cy + h / 2], bl = [cx - w / 2, cy + h / 2];
  path(ctx, [[tl[0] - 22, tl[1] - 14], [tr[0] + 22, tr[1] - 14], [br[0] + 28, br[1] + 18], [bl[0] - 28, bl[1] + 18]]); fillStroke(ctx, '#8a5428', 5);
  path(ctx, [tl, tr, br, bl]); fillStroke(ctx, depthCol, 5);
  // inner wall hint
  path(ctx, [tl, tr, [tr[0] - 4, tl[1] + h * .3], [tl[0] + 4, tl[1] + h * .3]]); ctx.fillStyle = '#3a2216'; ctx.fill();
  // ladder top
  line(ctx, cx - 40, tl[1] + h * .3, cx - 46, br[1], 8, '#5a3a22'); line(ctx, cx + 40, tl[1] + h * .3, cx + 46, br[1], 8, '#5a3a22');
  return { tl, tr, br, bl, front: br[1] };
}
export function drawPan(ctx, x, y, s, ang, tint = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
  rrect(ctx, -8, -170, 16, 120, 6); fillStroke(ctx, mix('#6a3d22', '#000', tint), 5);
  ellipse(ctx, 0, -230, 70, 72); fillStroke(ctx, mix('#3d4048', '#000', tint), 6);
  ellipse(ctx, 0, -232, 52, 54); ctx.fillStyle = mix('#5a5f6a', '#000', tint); ctx.fill();
  ellipse(ctx, -16, -250, 14, 22, .4); ctx.fillStyle = `rgba(255,255,255,${.35 * (1 - tint)})`; ctx.fill();
  ctx.restore();
}
export function drawLantern(ctx, x, y, s, lit = 0, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  line(ctx, 0, -120, 0, -60, 4);
  if (lit > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 520); const fl = .9 + Math.sin(t * 23) * .05 + Math.sin(t * 9) * .05;
    g.addColorStop(0, `rgba(255,190,90,${.55 * lit * fl})`); g.addColorStop(.4, `rgba(255,140,50,${.18 * lit * fl})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g; ctx.fillRect(-600, -600, 1200, 1200); ctx.restore();
  }
  ctx.beginPath(); ctx.moveTo(-26, -60); ctx.lineTo(26, -60); ctx.lineTo(36, 40); ctx.lineTo(-36, 40); ctx.closePath(); fillStroke(ctx, lit > 0 ? mix('#5a4a2a', '#ffcf6a', lit) : '#2c2a2e', 5);
  if (lit > 0) { ellipse(ctx, 0, 6, 10, 18); ctx.fillStyle = '#fff3c0'; ctx.fill(); }
  rrect(ctx, -40, -76, 80, 18, 6); fillStroke(ctx, '#3b3236', 4); rrect(ctx, -44, 36, 88, 16, 6); fillStroke(ctx, '#3b3236', 4);
  line(ctx, -30, -58, -36, 38, 4); line(ctx, 30, -58, 36, 38, 4); line(ctx, 0, -58, 0, 38, 3);
  ctx.restore();
}
export function drawBelowDeck(ctx, tint = 0, lightX = 540, t = 0) {
  // back wall
  const wall = mix('#7a4a2c', '#08060a', tint), floor = mix('#5e3a22', '#08060a', tint);
  ctx.fillStyle = wall; ctx.fillRect(-800, -600, 2700, 2000);
  ctx.strokeStyle = mix('#4a2a18', '#000', tint); ctx.lineWidth = 4;
  for (let y = -560; y < 1400; y += 70) line(ctx, -800, y, 1900, y, 4, mix('#4a2a18', '#000', tint));
  // ribs
  for (let x = -700; x < 1900; x += 330) { rrect(ctx, x, -600, 58, 2000, 0); fillStroke(ctx, mix('#5a3420', '#060406', tint), 5); }
  // ceiling beams
  rrect(ctx, -800, -40, 2700, 70, 0); fillStroke(ctx, mix('#4e2c1a', '#060406', tint), 5);
  // floor
  ctx.fillStyle = floor; ctx.fillRect(-800, 1330, 2700, 1400);
  for (let i = 0; i < 30; i++) { const bx = -1600 + i * 170; line(ctx, 540 + (bx - 540) * .3, 1330, bx, 2600, 4, mix('#3e2414', '#000', tint)); }
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-800, 1330, 2700, 20);
}
export function darkness(ctx, a, col = '#050407') { if (a <= 0) return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = clamp(a); ctx.fillStyle = col; ctx.fillRect(0, 0, W, H); ctx.restore(); }
export function lightShaft(ctx, x0, y0, wTop, wBot, len, a) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, y0, 0, y0 + len); g.addColorStop(0, `rgba(255,236,190,${.5 * a})`); g.addColorStop(1, 'rgba(255,230,180,0)');
  path(ctx, [[x0 - wTop / 2, y0], [x0 + wTop / 2, y0], [x0 + wBot / 2, y0 + len], [x0 - wBot / 2, y0 + len]]); ctx.fillStyle = g; ctx.fill();
  ctx.restore();
}
