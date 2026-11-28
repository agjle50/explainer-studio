import * as THREE from "three";
import { TM } from "@kit/three/texturedMaterials";

/**
 * Hand props for the cartoon humans (port of claude-animation-skills /zach-d-films props.js, MIT).
 * Vanilla three builders: each returns a Group (use <primitive object={...}/>), built in metres to match
 * makeHuman. Anchor points ride along as fields (muzzle, tip, head, nock). Call once (useMemo).
 */
let extra: ReturnType<typeof makeExtra> | null = null;
const makeExtra = () => ({
  gun: new THREE.MeshPhysicalMaterial({ color: 0xb8bcc2, metalness: 1, roughness: 0.3, clearcoat: 0.3 }),
  gunDark: new THREE.MeshStandardMaterial({ color: 0x2a2b2e, metalness: 0.4, roughness: 0.5 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.6 }),
  bore: new THREE.MeshStandardMaterial({ color: 0x2a0d0b, roughness: 0.9 }),
  skin: new THREE.MeshPhysicalMaterial({ color: 0xd99b7a, roughness: 0.52, sheen: 0.6, sheenColor: new THREE.Color(0xffc8b0) }),
  feather: new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.8, side: THREE.DoubleSide }),
  string: new THREE.MeshStandardMaterial({ color: 0xe0d8c0, roughness: 0.6 }),
});
const mats = () => ({ ...TM(), ...(extra ??= makeExtra()) });

const shadow = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return o;
};
type V3 = [number, number, number];
const box = (w: number, h: number, d: number, mat: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(...p);
  m.rotation.set(...r);
  return m;
};

/** Pistol, barrel along +x; `.muzzle` in local space. */
export function pistol() {
  const M = mats();
  const g = new THREE.Group() as THREE.Group & { muzzle: THREE.Vector3 };
  g.add(box(0.19, 0.036, 0.03, M.gun, [0, 0.03, 0]));
  for (let i = 0; i < 7; i++) g.add(box(0.003, 0.03, 0.031, M.gunDark, [-0.085 + i * 0.007, 0.032, 0]));
  g.add(box(0.05, 0.012, 0.031, M.gunDark, [0.02, 0.03, 0]));
  g.add(box(0.17, 0.022, 0.026, M.gunDark, [0.005, 0.003, 0]));
  g.add(box(0.04, 0.115, 0.03, M.gunDark, [-0.065, -0.052, 0], [0, 0, 0.22]));
  const tg = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 8, 20, Math.PI), M.gunDark);
  tg.rotation.z = Math.PI;
  tg.position.set(-0.012, -0.008, 0);
  g.add(tg);
  g.add(box(0.004, 0.018, 0.006, M.gunDark, [-0.014, -0.015, 0], [0, 0, 0.3]));
  g.add(box(0.008, 0.008, 0.006, M.gunDark, [0.088, 0.052, 0]));
  g.add(box(0.012, 0.008, 0.02, M.gunDark, [-0.088, 0.052, 0]));
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 16), M.bore);
  bore.rotation.z = Math.PI / 2;
  bore.position.set(0.0955, 0.03, 0);
  g.add(bore);
  g.muzzle = new THREE.Vector3(0.1, 0.03, 0);
  return shadow(g);
}

/** First-person arm holding the pistol (pistol frame = arm frame). */
export function gunArm() {
  const M = mats();
  const g = new THREE.Group() as THREE.Group & { muzzle: THREE.Vector3 };
  const gun = pistol();
  g.add(gun);
  const hand = new THREE.Group();
  g.add(hand);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 32, 24), M.skin);
  palm.scale.set(0.95, 1.1, 0.8);
  palm.position.set(-0.075, -0.06, 0);
  hand.add(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.035, 4, 10), M.skin);
    f.rotation.x = Math.PI / 2;
    f.position.set(-0.045 - i * 0.004, -0.03 - i * 0.022, 0.026);
    hand.add(f);
  }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.05, 4, 10), M.skin);
  th.rotation.set(0, 0, -1.2);
  th.position.set(-0.04, 0, -0.022);
  hand.add(th);
  const fa = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.45, 8, 20), M.skin);
  fa.rotation.z = 1.05;
  fa.position.set(-0.29, -0.2, 0);
  hand.add(fa);
  g.muzzle = gun.muzzle;
  return shadow(g);
}

/** Bullet, nose +y. `mesh.morphTargetInfluences[0]` 0→1 flattens it into a mushroom. */
export function bullet(scale = 1) {
  const M = mats();
  const A = [
    [0, 0],
    [0.0052, 0],
    [0.0057, 0.0015],
    [0.0057, 0.006],
    [0.0057, 0.0105],
    [0.0052, 0.0135],
    [0.0042, 0.016],
    [0.0026, 0.0178],
    [0, 0.0186],
  ];
  const B = [
    [0, 0.001],
    [0.0052, 0.001],
    [0.006, 0.0025],
    [0.0068, 0.006],
    [0.0095, 0.0085],
    [0.0125, 0.0098],
    [0.0118, 0.0108],
    [0.006, 0.0112],
    [0, 0.0112],
  ];
  const mk = (P: number[][]) => new THREE.LatheGeometry(new THREE.SplineCurve(P.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(28), 64);
  const ga = mk(A),
    gb = mk(B);
  const p = gb.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const rad = Math.hypot(x, z);
    if (rad > 0.0065) {
      const a = Math.atan2(z, x);
      const k = 1 + (Math.sin(a * 6) * 0.09 + Math.sin(a * 11 + 1.3) * 0.05) * ((rad - 0.0065) / 0.006);
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
  }
  ga.morphAttributes.position = [gb.attributes.position as THREE.BufferAttribute];
  ga.computeVertexNormals();
  const mat = M.copper.clone();
  mat.emissive = new THREE.Color(0x7a2408);
  const m = new THREE.Mesh(ga, mat);
  m.scale.setScalar(scale);
  m.morphTargetInfluences = [0];
  m.castShadow = true;
  return m;
}

/** Sword, blade +y, origin at the grip; `.tip`. */
export function sword() {
  const M = mats();
  const g = new THREE.Group() as THREE.Group & { tip: THREE.Vector3 };
  const bg = new THREE.BoxGeometry(0.05, 0.85, 0.008, 1, 16, 1);
  const p = bg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + 0.425) / 0.85;
    const w = t > 0.88 ? (1 - t) / 0.12 : 1 - t * 0.25;
    p.setX(i, p.getX(i) * w);
    p.setZ(i, p.getZ(i) * (Math.abs(p.getX(i)) > 0.015 ? 0.35 : 1));
  }
  bg.translate(0, 0.515, 0);
  bg.computeVertexNormals();
  g.add(new THREE.Mesh(bg, M.steelBright));
  g.add(box(0.008, 0.6, 0.0095, M.steelDark, [0, 0.4, 0]));
  g.add(box(0.2, 0.022, 0.03, M.steelDark, [0, 0.08, 0]));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 12), M.leather));
  const pm = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), M.steelDark);
  pm.position.y = -0.08;
  g.add(pm);
  g.tip = new THREE.Vector3(0, 0.94, 0);
  return shadow(g);
}

/** Heater shield, front +z, slightly curved, rivet rim. */
export function shield() {
  const M = mats();
  const s = new THREE.Shape();
  s.moveTo(-0.27, 0.32);
  s.lineTo(0.27, 0.32);
  s.bezierCurveTo(0.29, 0, 0.2, -0.25, 0, -0.42);
  s.bezierCurveTo(-0.2, -0.25, -0.29, 0, -0.27, 0.32);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.014, bevelSegments: 3, curveSegments: 32 });
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) ** 2 * 0.5);
  geo.computeVertexNormals();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, M.steel));
  const rivet = new THREE.SphereGeometry(0.008, 10, 8);
  for (const q of s.getSpacedPoints(26)) {
    const r = new THREE.Mesh(rivet, M.steelDark);
    r.position.set(q.x * 0.9, q.y * 0.9, 0.034 - q.x * q.x * 0.45);
    g.add(r);
  }
  return shadow(g);
}

/** Spiked mace, handle +y, origin at the grip; `.head`. */
export function mace() {
  const M = mats();
  const g = new THREE.Group() as THREE.Group & { head: THREE.Group };
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.62, 16), M.steelDark);
  h.position.y = 0.2;
  g.add(h);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 16), M.leather));
  const head = new THREE.Group();
  head.position.y = 0.53;
  g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.065, 32, 24), M.steel));
  const N = 22,
    cone = new THREE.ConeGeometry(0.016, 0.06, 12),
    up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2,
      rr = Math.sqrt(1 - y * y),
      th = i * 2.39996;
    const dir = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
    const c = new THREE.Mesh(cone, M.steelBright);
    c.position.copy(dir).multiplyScalar(0.085);
    c.quaternion.setFromUnitVectors(up, dir);
    head.add(c);
  }
  g.head = head;
  return shadow(g);
}

/** Arrow pointing +z, tip at the origin. */
export function arrow() {
  const M = mats();
  const g = new THREE.Group();
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.74, 10), M.wood);
  sh.rotation.x = Math.PI / 2;
  sh.position.z = -0.42;
  g.add(sh);
  const hd = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.055, 4), M.steelDark);
  hd.rotation.x = Math.PI / 2;
  hd.position.z = -0.027;
  g.add(hd);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.1), M.feather);
    const a = (i * Math.PI * 2) / 3;
    f.rotation.set(0, 0, a);
    f.rotateX(Math.PI / 2);
    f.position.set(Math.cos(a) * 0.014, Math.sin(a) * 0.014, -0.72);
    g.add(f);
  }
  return shadow(g);
}

/** Bow, vertical, faces +z, grip at origin. `bow.update(draw 0..1)` bends it; `.nock` follows the string. */
export function bow() {
  const M = mats();
  const g = new THREE.Group() as THREE.Group & { nock: THREE.Vector3; update: (draw: number) => void };
  const L = 0.72;
  const limb = new THREE.Mesh(new THREE.BufferGeometry(), M.woodDark);
  g.add(limb);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 12), M.leather));
  const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 1, 6), M.string);
  const s2 = s1.clone();
  g.add(s1, s2);
  const tmp = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  const seg = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    m.position.copy(a).add(b).multiplyScalar(0.5);
    tmp.subVectors(b, a);
    m.scale.set(1, tmp.length(), 1);
    m.quaternion.setFromUnitVectors(up, tmp.normalize());
  };
  g.nock = new THREE.Vector3();
  g.update = (draw: number) => {
    const k = 0.1 + 0.16 * draw,
      ys = L * (1 - 0.06 * draw);
    const pts = Array.from({ length: 25 }, (_, i) => {
      const t = (i / 24) * 2 - 1;
      return new THREE.Vector3(0, t * ys, -k * t * t - 0.02 * Math.abs(t) ** 4 * (1 - draw));
    });
    limb.geometry.dispose();
    limb.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.011, 8, false);
    g.nock.set(0, 0.035, -k - 0.02 - 0.58 * draw);
    seg(s1, pts[24], g.nock);
    seg(s2, pts[0], g.nock);
  };
  g.update(0);
  return shadow(g);
}

/** Wooden armour / display stand (also handy as a generic mannequin post). */
export function stand() {
  const M = mats();
  const g = new THREE.Group();
  g.add(box(0.075, 1.5, 0.075, M.wood, [0, 0.75, 0]));
  g.add(box(0.4, 0.06, 0.07, M.wood, [0, 1.38, 0]));
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.5;
    const leg = box(0.06, 0.55, 0.06, M.wood);
    leg.position.set(Math.cos(a) * 0.2, 0.2, Math.sin(a) * 0.2);
    leg.lookAt(Math.cos(a) * 2, 0.2, Math.sin(a) * 2);
    leg.rotateX(Math.PI / 2 - 0.65);
    g.add(leg);
    g.add(box(0.12, 0.05, 0.09, M.wood, [Math.cos(a) * 0.38, 0.025, Math.sin(a) * 0.38], [0, -a, 0]));
  }
  return shadow(g);
}

/** Dispose everything a builder made (geometries; materials are shared and kept). */
export const disposeProp = (o: THREE.Object3D) =>
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).geometry.dispose();
  });
