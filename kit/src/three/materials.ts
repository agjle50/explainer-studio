import * as THREE from "three";

// Shared PBR materials (singletons — reuse, don't recreate per frame).
export const M = {
  aluminium: new THREE.MeshPhysicalMaterial({ color: "#7d828a", metalness: 0.9, roughness: 0.32, clearcoat: 0.15 }),
  aluminiumDark: new THREE.MeshPhysicalMaterial({ color: "#5f646c", metalness: 0.85, roughness: 0.42 }),
  graphite: new THREE.MeshPhysicalMaterial({ color: "#1d2026", metalness: 0.55, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
  glossBlack: new THREE.MeshPhysicalMaterial({ color: "#07080a", metalness: 0.2, roughness: 0.12, clearcoat: 1 }),
  matteBlack: new THREE.MeshStandardMaterial({ color: "#050506", roughness: 0.8 }),
  rubberBlack: new THREE.MeshPhysicalMaterial({ color: "#121317", roughness: 0.55, clearcoat: 0.3 }),
  keycap: new THREE.MeshStandardMaterial({ color: "#121418", roughness: 0.65 }),
  gold: new THREE.MeshStandardMaterial({ color: "#d9a845", metalness: 1, roughness: 0.25 }),
  copper: new THREE.MeshStandardMaterial({ color: "#c8794a", metalness: 1, roughness: 0.3 }),
  clearPlastic: new THREE.MeshPhysicalMaterial({ color: "#dfe9f2", transparent: true, opacity: 0.45, roughness: 0.15, clearcoat: 1 }),
  glass: new THREE.MeshPhysicalMaterial({ color: "#bfe8ff", transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1, depthWrite: false }),
};

/** Coloured, slightly glossy PVC (cable jackets, boots). Cached per colour. */
const pvcCache = new Map<string, THREE.MeshPhysicalMaterial>();
export const pvc = (color: string) => {
  let m = pvcCache.get(color);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
    pvcCache.set(color, m);
  }
  return m;
};

/** HDR colour for emissive/basic materials: values > 1 feed the bloom pass. Use with toneMapped={false}. */
export const glow = (color: THREE.ColorRepresentation, intensity = 2.5) => new THREE.Color(color).multiplyScalar(intensity);
