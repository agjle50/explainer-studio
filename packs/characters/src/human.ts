/* eslint-disable @typescript-eslint/no-explicit-any */
import * as THREE from "three";
import { chainmailTextures, fabricTexture, skinTexture, steelTextures, woodTexture } from "@kit/three/textures";

/**
 * Poseable cartoon human (~1.8 m tall, built in METRES — wrap it with scale ≈ 100 in our cm studio).
 * Port of claude-animation-skills zach-d-films human.js (MIT, Artem Novitckii), typed, with extra
 * outfits for everyday explainers: 'casual' (t-shirt + jeans) and 'hoodie', recolourable.
 */

export type Outfit = "casual" | "hoodie" | "vest" | "chainmail" | "plate" | "knight" | "archer";
export type HumanColors = { shirt?: string; pants?: string; skin?: string; hair?: string; shoes?: string };
export type Joint =
  | "pelvis"
  | "spine"
  | "chest"
  | "neck"
  | "head"
  | "lSh"
  | "lEl"
  | "lWr"
  | "rSh"
  | "rEl"
  | "rWr"
  | "lHip"
  | "lKn"
  | "lAn"
  | "rHip"
  | "rKn"
  | "rAn";
export type Pose = Partial<Record<Joint, [number, number, number]>> & { drop?: number };
export const JOINTS: Joint[] = [
  "pelvis",
  "spine",
  "chest",
  "neck",
  "head",
  "lSh",
  "lEl",
  "lWr",
  "rSh",
  "rEl",
  "rWr",
  "lHip",
  "lKn",
  "lAn",
  "rHip",
  "rKn",
  "rAn",
];

const matCache = new Map<string, any>();
const materials = (c: HumanColors = {}) => {
  const key = JSON.stringify(c);
  if (matCache.has(key)) return matCache.get(key);
  const steel = steelTextures(3);
  const steel2 = steelTextures(9);
  const fab = fabricTexture(11);
  const skinN = skinTexture(5);
  const cm = chainmailTextures([14, 9]);
  const M: any = {
    skin: new THREE.MeshPhysicalMaterial({
      color: c.skin ?? 0xd99b7a,
      roughness: 0.52,
      sheen: 0.6,
      sheenColor: new THREE.Color(0xffc8b0),
      sheenRoughness: 0.5,
      bumpMap: skinN,
      bumpScale: 0.6,
      clearcoat: 0.08,
    }),
    lip: new THREE.MeshStandardMaterial({ color: 0xa85e52, roughness: 0.45 }),
    hair: new THREE.MeshStandardMaterial({ color: c.hair ?? 0x3a2618, roughness: 0.85, bumpMap: fab, bumpScale: 2 }),
    beard: new THREE.MeshStandardMaterial({ color: 0x5c4434, roughness: 0.95, bumpMap: fab, bumpScale: 3 }),
    eyeWhite: new THREE.MeshPhysicalMaterial({ color: 0xf2eee8, roughness: 0.15, clearcoat: 1 }),
    iris: new THREE.MeshPhysicalMaterial({ color: 0x4a3322, roughness: 0.2, clearcoat: 1 }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x2a0d0b, roughness: 0.9 }),
    teeth: new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.4 }),
    cloth: new THREE.MeshStandardMaterial({ color: c.shirt ?? 0x1d1d20, roughness: 0.92, bumpMap: fab, bumpScale: 1.2 }),
    pants: new THREE.MeshStandardMaterial({ color: c.pants ?? 0x23314a, roughness: 0.9, bumpMap: fab, bumpScale: 1.4 }),
    shoes: new THREE.MeshStandardMaterial({ color: c.shoes ?? 0xeeeeee, roughness: 0.6 }),
    clothGrey: new THREE.MeshStandardMaterial({ color: 0x3e4044, roughness: 0.9, bumpMap: fab, bumpScale: 1.2 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.6 }),
    steel: new THREE.MeshPhysicalMaterial({
      color: 0xc4c6ca,
      map: steel.color,
      metalness: 1,
      roughness: 0.42,
      roughnessMap: steel.rough,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    }),
    steelDark: new THREE.MeshPhysicalMaterial({ color: 0x4a4c50, map: steel2.color, metalness: 1, roughness: 0.28, roughnessMap: steel2.rough }),
    steelBright: new THREE.MeshPhysicalMaterial({ color: 0xd0d2d6, metalness: 1, roughness: 0.22, roughnessMap: steel2.rough }),
    rivet: new THREE.MeshStandardMaterial({ color: 0x8b5a2b, metalness: 0.8, roughness: 0.35 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTexture(7), roughness: 0.75 }),
    chainmail: new THREE.MeshPhysicalMaterial({
      color: 0xb8b8bc,
      map: cm.color,
      metalness: 1,
      metalnessMap: cm.bump,
      roughness: 0.42,
      bumpMap: cm.bump,
      bumpScale: 6,
      clearcoat: 0.3,
    }),
  };
  matCache.set(key, M);
  return M;
};

// ---------- torso profile ----------
const KEYS: [number, number][] = [
  [-0.16, 0.15],
  [-0.08, 0.165],
  [0.0, 0.16],
  [0.1, 0.148],
  [0.2, 0.16],
  [0.3, 0.178],
  [0.4, 0.188],
  [0.46, 0.18],
  [0.51, 0.15],
  [0.55, 0.1],
  [0.58, 0.055],
];
export const torsoR = (y: number) => {
  if (y <= KEYS[0][0]) return KEYS[0][1];
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [y0, r0] = KEYS[i];
    const [y1, r1] = KEYS[i + 1];
    if (y <= y1) {
      const t = (y - y0) / (y1 - y0);
      return r0 + (r1 - r0) * t * t * (3 - 2 * t);
    }
  }
  return KEYS[KEYS.length - 1][1];
};
const TORSO_SX = 1.13;
const TORSO_SZ = 0.66;

export const torsoShell = (y0: number, y1: number, offset: number | ((y: number) => number), { ridge = 0, segs = 72, rows = 40, flare = 0 } = {}) => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= rows; i++) {
    const y = y0 + (y1 - y0) * (i / rows);
    const off = typeof offset === "function" ? offset(y) : offset;
    const f = flare ? flare * Math.max(0, (y0 + 0.12 - y) / 0.12) ** 2 : 0;
    pts.push(new THREE.Vector2(torsoR(y) + off + f, y));
  }
  const g = new THREE.LatheGeometry(pts, segs, Math.PI, Math.PI * 2);
  g.scale(TORSO_SX, 1, TORSO_SZ);
  if (ridge) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i);
      if (z > 0) {
        const k = Math.exp(-((x / 0.045) ** 2)) * Math.min(1, z / 0.08);
        const yk = Math.min(1, Math.max(0, (y - y0) / 0.1)) * Math.min(1, Math.max(0, (y1 - y) / 0.08));
        p.setZ(i, z + ridge * k * yk);
      }
    }
  }
  g.computeVertexNormals();
  return g;
};

const rim = (y: number, offset: number, tube: number, mat: THREE.Material) => {
  const g = new THREE.TorusGeometry(torsoR(y) + offset, tube, 8, 72);
  g.rotateX(Math.PI / 2);
  g.scale(TORSO_SX, 1, TORSO_SZ);
  const m = new THREE.Mesh(g, mat);
  m.position.y = y;
  return m;
};
const cap = (r: number, len: number, mat: THREE.Material, seg = 20) => {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, seg), mat);
  m.position.y = -len / 2;
  return m;
};
const sph = (r: number, mat: THREE.Material, pos: [number, number, number] = [0, 0, 0], scl: [number, number, number] = [1, 1, 1], seg = 32) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), mat);
  m.position.set(...pos);
  m.scale.set(...scl);
  return m;
};
const shadowAll = (o: THREE.Object3D) =>
  o.traverse((c: any) => {
    if (c.isMesh) c.castShadow = c.receiveShadow = true;
  });

function buildHead(M: any, { helmet = false, hood = false } = {}) {
  const head = new THREE.Group();
  const jaw = new THREE.Group();
  jaw.position.set(0, 0.06, 0);
  head.add(jaw);
  const parts: any = {};
  if (helmet) {
    head.add(sph(0.128, M.steel, [0, 0.1, 0], [0.92, 1.12, 1.02], 48));
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.131, 48, 24, -0.9, 1.8, 0.9, 1.3), M.steelDark);
    plate.scale.set(0.92, 1.12, 1.04);
    plate.position.y = 0.1;
    head.add(plate);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.012, 0.03), M.mouth);
    slit.position.set(0, 0.12, 0.128);
    head.add(slit);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.26), M.steel);
    crest.position.set(0, 0.235, -0.01);
    head.add(crest);
    for (let i = 0; i < 7; i++) head.add(sph(0.005, M.mouth, [-0.04 + i * 0.013, 0.06, 0.135]));
    shadowAll(head);
    return { head, jaw, setMouth: (v: number) => void v };
  }
  head.add(sph(0.1, M.skin, [0, 0.095, 0], [0.88, 1.1, 1.0], 48));
  head.add(sph(0.08, M.skin, [0, 0.06, 0.022], [1.05, 0.85, 1.0], 40));
  jaw.add(sph(0.05, M.skin, [0, -0.04, 0.06], [1.0, 0.9, 0.85], 32));
  jaw.add(sph(0.07, M.skin, [0, -0.02, 0.02], [1.08, 0.75, 1.0], 32));
  head.add(sph(0.018, M.skin, [0, 0.083, 0.104], [0.85, 2.0, 1.15]));
  head.add(sph(0.019, M.skin, [0, 0.064, 0.111], [1.25, 0.95, 1.1]));
  head.add(sph(0.009, M.skin, [-0.012, 0.064, 0.1], [1, 0.8, 1]));
  head.add(sph(0.009, M.skin, [0.012, 0.064, 0.1], [1, 0.8, 1]));
  for (const s of [-1, 1]) {
    head.add(sph(0.0158, M.eyeWhite, [s * 0.035, 0.11, 0.079]));
    head.add(sph(0.0085, M.iris, [s * 0.035, 0.11, 0.0915], [1, 1, 0.5]));
    head.add(sph(0.0042, M.mouth, [s * 0.035, 0.11, 0.0948], [1, 1, 0.4]));
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0168, 24, 12, 0, Math.PI * 2, 0, 1.25), M.skin);
    lid.position.set(s * 0.035, 0.11, 0.079);
    lid.rotation.x = 0.25;
    head.add(lid);
    parts["lid" + s] = lid;
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.032, 4, 8), M.hair);
    brow.scale.z = 0.6;
    brow.rotation.z = Math.PI / 2 + s * 0.12;
    brow.position.set(s * 0.036, 0.134, 0.093);
    head.add(brow);
    parts["brow" + s] = brow;
    head.add(sph(0.024, M.skin, [s * 0.087, 0.098, -0.005], [0.38, 1, 0.7]));
  }
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.106, 48, 24, 0, Math.PI * 2, 0, 1.45), M.hair);
  hair.scale.set(0.9, 1.1, 1.02);
  hair.position.set(0, 0.103, -0.006);
  hair.rotation.x = -0.42;
  head.add(hair);
  const quiff = sph(0.07, M.hair, [0.01, 0.19, 0.035], [1.1, 0.55, 0.9]);
  quiff.rotation.z = -0.2;
  head.add(quiff);
  for (const s of [-1, 1]) head.add(sph(0.02, M.hair, [s * 0.083, 0.118, -0.002], [0.32, 1.3, 0.9]));
  const mst = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.042, 4, 8), M.beard);
  mst.scale.z = 0.6;
  mst.rotation.z = Math.PI / 2;
  mst.position.set(0, 0.043, 0.104);
  head.add(mst);
  parts.mst = mst;
  const mouth = sph(0.02, M.mouth, [0, 0.026, 0.097], [1.1, 0.1, 0.45]);
  head.add(mouth);
  const lipU = sph(0.02, M.lip, [0, 0.031, 0.099], [1.1, 0.16, 0.42]);
  head.add(lipU);
  const lipL = sph(0.019, M.lip, [0, 0.019, 0.096], [1.0, 0.2, 0.42]);
  jaw.add(lipL);
  lipL.position.y -= 0.06;
  const teeth = sph(0.016, M.teeth, [0, 0.03, 0.093], [1.2, 0.3, 0.4]);
  head.add(teeth);
  if (hood) {
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.135, 48, 24, 0, Math.PI * 2, 0, 2.0), M.cloth);
    hd.scale.set(0.95, 1.12, 1.08);
    hd.position.set(0, 0.095, -0.025);
    hd.rotation.x = -0.75;
    head.add(hd);
  }
  shadowAll(head);
  const setMouth = (v: number) => {
    jaw.rotation.x = v * 0.22;
    mouth.scale.set(1.1 + v * 0.4, 0.1 + v * 1.7, 0.45);
    mouth.position.y = 0.026 - v * 0.012;
    teeth.visible = v > 0.15;
    lipU.position.y = 0.032 + v * 0.004;
    parts.mst.position.y = 0.043 + v * 0.004;
    parts["brow-1"].position.y = parts["brow1"].position.y = 0.136 - v * 0.006;
    parts["brow-1"].rotation.z = Math.PI / 2 - 0.18 - v * 0.25;
    parts["brow1"].rotation.z = Math.PI / 2 + 0.18 + v * 0.25;
    for (const s of [-1, 1]) parts["lid" + s].rotation.x = 0.25 + v * 0.9;
  };
  return { head, jaw, setMouth };
}

const fist = (mat: THREE.Material, side: number) => {
  const g = new THREE.Group();
  g.add(sph(0.045, mat, [0, -0.055, 0.005], [0.85, 1.05, 0.62]));
  for (let i = 0; i < 4; i++) g.add(sph(0.014, mat, [-0.027 + i * 0.018, -0.1, 0.022], [1, 1, 1.2]));
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.03, 4, 8), mat);
  th.position.set(side * -0.03, -0.06, 0.03);
  th.rotation.set(0.6, 0, side * 0.5);
  g.add(th);
  return g;
};

export type Human = {
  root: THREE.Group;
  j: Record<Joint | "root", THREE.Object3D>;
  armor: { plate?: THREE.Mesh };
  setMouth: (v: number) => void;
  setPose: (p?: Pose) => void;
};

export function makeHuman(outfit: Outfit = "casual", colors: HumanColors = {}): Human {
  const M = materials(colors);
  const knight = outfit === "knight";
  const everyday = outfit === "casual" || outfit === "hoodie";
  const limbMat = knight ? M.steel : outfit === "archer" ? M.clothGrey : M.cloth;
  const legMat = knight ? M.steel : everyday ? M.pants : M.cloth;
  const handMat = knight ? M.steelDark : M.skin;
  const thick = knight ? 0.014 : 0;
  const root = new THREE.Group();
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.95;
  root.add(pelvis);
  const spine = new THREE.Group();
  pelvis.add(spine);
  const chest = new THREE.Group();
  chest.position.y = 0.2;
  spine.add(chest);
  const j: any = { root, pelvis, spine, chest };
  const bodyMat = knight ? M.steel : M.cloth;
  spine.add(new THREE.Mesh(torsoShell(-0.18, 0.2, 0), bodyMat));
  const upperG = torsoShell(0.18, 0.58, 0);
  upperG.translate(0, -0.2, 0);
  chest.add(new THREE.Mesh(upperG, bodyMat));
  const neck = new THREE.Group();
  neck.position.y = 0.36;
  chest.add(neck);
  const neckM = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.12, 24), knight ? M.steelDark : M.skin);
  neckM.position.y = 0.04;
  neck.add(neckM);
  const H = buildHead(M, { helmet: knight, hood: outfit === "archer" || outfit === "hoodie" });
  H.head.position.y = 0.085;
  neck.add(H.head);
  j.neck = neck;
  j.head = H.head;
  for (const s of [1, -1]) {
    const k = s > 0 ? "l" : "r";
    const sh = new THREE.Group();
    sh.position.set(s * 0.205, 0.26, -0.005);
    chest.add(sh);
    sh.add(sph(0.062 + thick, limbMat, [0, -0.01, 0]));
    // casual: short sleeve then bare forearm
    sh.add(cap(0.052 + thick, 0.24, outfit === "casual" ? M.cloth : limbMat));
    const el = new THREE.Group();
    el.position.y = -0.3;
    sh.add(el);
    el.add(sph(0.046 + thick, outfit === "casual" ? M.skin : limbMat));
    el.add(cap(0.043 + thick, 0.21, outfit === "casual" ? M.skin : limbMat));
    const wr = new THREE.Group();
    wr.position.y = -0.27;
    el.add(wr);
    wr.add(fist(handMat, s));
    j[k + "Sh"] = sh;
    j[k + "El"] = el;
    j[k + "Wr"] = wr;
    const hip = new THREE.Group();
    hip.position.set(s * 0.095, -0.06, 0);
    pelvis.add(hip);
    hip.add(cap(0.078 + thick, 0.34, legMat));
    const kn = new THREE.Group();
    kn.position.y = -0.44;
    hip.add(kn);
    kn.add(sph(0.06 + thick, legMat));
    kn.add(cap(0.056 + thick, 0.36, legMat));
    const an = new THREE.Group();
    an.position.y = -0.45;
    kn.add(an);
    const footMat = knight ? M.steel : everyday ? M.shoes : outfit === "archer" ? M.cloth : M.skin;
    const ank = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.11, 20), everyday ? legMat : footMat);
    an.add(ank);
    if (!knight) {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20), legMat);
      cuff.position.y = 0.045;
      an.add(cuff);
    }
    an.add(sph(0.05, footMat, [0, -0.035, 0.05], [0.95, 0.62, 2.3]));
    j[k + "Hip"] = hip;
    j[k + "Kn"] = kn;
    j[k + "An"] = an;
  }
  const armor: Human["armor"] = {};
  if (outfit === "vest") {
    const g = torsoShell(0.02, 0.5, (y) => 0.022 + 0.01 * Math.max(0, (0.1 - y) / 0.1), { ridge: 0.006 });
    g.translate(0, -0.2, 0);
    const v = new THREE.Mesh(g, M.steel);
    chest.add(v);
    armor.plate = v;
    spine.add(new THREE.Mesh(torsoShell(-0.14, 0.2, 0.026), M.steel));
    spine.add(rim(-0.14, 0.026, 0.006, M.leather));
  }
  if (outfit === "chainmail") {
    const cm = new THREE.Mesh(
      torsoShell(-0.26, 0.54, (y) => 0.028 + Math.max(0, -y) * 0.12),
      M.chainmail,
    );
    spine.add(cm);
    armor.plate = cm;
  }
  if (outfit === "plate" || knight) {
    const g = torsoShell(-0.02, 0.52, (y) => 0.034 + 0.015 * Math.sin(Math.max(0, Math.min(1, (y - 0.02) / 0.45)) * Math.PI), { ridge: 0.022 });
    g.translate(0, -0.2, 0);
    const bp = new THREE.Mesh(g, M.steel);
    chest.add(bp);
    armor.plate = bp;
    const r1 = rim(0.52, 0.036, 0.01, M.steel);
    r1.position.y = 0.32;
    chest.add(r1);
    for (let i = 0; i < 3; i++) {
      const y0 = 0.08 - i * 0.075;
      spine.add(new THREE.Mesh(torsoShell(y0 - 0.085, y0 + 0.02, 0.05 + i * 0.008, { rows: 6 }), M.steel));
      spine.add(rim(y0 - 0.085, 0.05 + i * 0.008, 0.005, M.steelDark));
    }
  }
  if (outfit === "archer") {
    spine.add(
      new THREE.Mesh(
        torsoShell(-0.3, 0.5, (y) => 0.025 + Math.max(0, -y) * 0.15),
        M.cloth,
      ),
    );
    spine.add(rim(0.0, 0.03, 0.02, M.leather));
  }
  if (outfit === "hoodie") {
    // hoodie: loose shell + front pocket + drawstrings
    const g = torsoShell(-0.16, 0.56, (y) => 0.02 + Math.max(0, -y) * 0.05);
    g.translate(0, 0, 0);
    spine.add(new THREE.Mesh(g, M.cloth));
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.01), M.cloth);
    pocket.position.set(0, -0.06, torsoR(-0.06) * TORSO_SZ + 0.03);
    spine.add(pocket);
    for (const s of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.1, 6), M.shoes);
      st.position.set(s * 0.03, 0.12, torsoR(0.32) * TORSO_SZ + 0.02);
      chest.add(st);
    }
  }
  shadowAll(root);
  const human: Human = {
    root,
    j,
    armor,
    setMouth: H.setMouth,
    setPose(p: Pose = {}) {
      for (const k of JOINTS) {
        const v = p[k] ?? [0, 0, 0];
        j[k].rotation.set(v[0], v[1], v[2], "YXZ");
      }
      j.pelvis.position.y = 0.95 + (p.drop ?? 0);
    },
  };
  human.setPose({});
  H.setMouth(0);
  return human;
}

export const lerpPose = (a: Pose, b: Pose, t: number): Pose => {
  const o: Pose = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Pose>;
  for (const k of keys) {
    if (k === "drop") {
      o.drop = (a.drop ?? 0) + ((b.drop ?? 0) - (a.drop ?? 0)) * t;
      continue;
    }
    const va = (a[k] as number[]) ?? [0, 0, 0];
    const vb = (b[k] as number[]) ?? [0, 0, 0];
    (o as any)[k] = [0, 1, 2].map((i) => va[i] + (vb[i] - va[i]) * t);
  }
  return o;
};

/** Handy poses (radians, YXZ order per joint). */
export const POSES: Record<string, Pose> = {
  stand: { lSh: [0, 0, -0.08], rSh: [0, 0, 0.08], lEl: [0.12, 0, 0], rEl: [0.12, 0, 0] },
  wave: { rSh: [0, 0, 2.5], rEl: [0, 0, 0.6], lSh: [0, 0, -0.1] },
  point: { rSh: [-1.45, 0.25, 0.1], rEl: [0, 0, 0], lSh: [0, 0, -0.1] },
  think: { rSh: [-0.9, 0, 0.3], rEl: [-2.1, 0, 0], head: [0.08, -0.15, 0.06], lSh: [0, 0, -0.1] },
  shrug: { lSh: [0, 0, -0.6], rSh: [0, 0, 0.6], lEl: [-1.4, 0, 0], rEl: [-1.4, 0, 0], head: [0, 0, 0.12] },
  typing: { lSh: [-0.55, 0, -0.1], rSh: [-0.55, 0, 0.1], lEl: [-1.2, 0, 0], rEl: [-1.2, 0, 0], head: [0.25, 0, 0] },
  surprised: { lSh: [-0.2, 0, -0.9], rSh: [-0.2, 0, 0.9], lEl: [-0.8, 0, 0], rEl: [-0.8, 0, 0], head: [-0.15, 0, 0] },
};

// ---------- 2-bone arm IK (port of anim.js ikArm/aimNegY, MIT) ----------
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _pq = new THREE.Quaternion(),
  _x = new THREE.Vector3(),
  _y = new THREE.Vector3(),
  _z = new THREE.Vector3();
const clamp1 = (x: number) => Math.min(1, Math.max(-1, x));
/** orient `group` so its local -Y points along `dir` (world), local +Z as close as possible to `hint`. */
export const aimNegY = (group: THREE.Object3D, dir: THREE.Vector3, hint: THREE.Vector3) => {
  _y.copy(dir).normalize().negate();
  _z.copy(hint).addScaledVector(_y, -hint.dot(_y));
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  _z.normalize();
  _x.crossVectors(_y, _z).normalize();
  _m.makeBasis(_x, _y, _z);
  _q.setFromRotationMatrix(_m);
  group.parent!.getWorldQuaternion(_pq);
  group.quaternion.copy(_pq.invert().multiply(_q));
  group.updateMatrixWorld(true);
};
/** Put a hand on `target` (world, metres in the human's space × its scale): elbow bends toward `pole`. Call after setPose. */
export const ikArm = (h: Human, side: "l" | "r", target: THREE.Vector3, pole: THREE.Vector3, hint = new THREE.Vector3(0, 0, 1), a = 0.3, b = 0.335) => {
  const sh = h.j[`${side}Sh`],
    el = h.j[`${side}El`],
    wr = h.j[`${side}Wr`];
  h.root.updateMatrixWorld(true);
  const S = sh.getWorldPosition(new THREE.Vector3());
  const scale = h.root.getWorldScale(new THREE.Vector3()).x;
  const A = a * scale,
    B = b * scale;
  const D = target.clone().sub(S);
  const d = Math.min(D.length(), A + B - 1e-3);
  const dir = D.normalize();
  const cosA = clamp1((A * A + d * d - B * B) / (2 * A * d));
  const sinA = Math.sqrt(1 - cosA * cosA);
  const p = pole.clone().sub(S);
  p.addScaledVector(dir, -p.dot(dir)).normalize();
  const E = S.clone()
    .addScaledVector(dir, A * cosA)
    .addScaledVector(p, A * sinA);
  aimNegY(sh, E.clone().sub(S), hint);
  const T = S.clone().addScaledVector(dir, d);
  aimNegY(el, T.clone().sub(E), hint);
  wr.rotation.set(0, 0, 0);
  wr.updateMatrixWorld(true);
};
