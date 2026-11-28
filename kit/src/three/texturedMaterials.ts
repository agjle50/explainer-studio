import * as THREE from "three";
import { brushedTextures, concreteTextures, fabricTexture, steelTextures, woodTexture } from "./textures";

/**
 * Textured PBR materials (lazy — they need a DOM canvas). The cure for "flat / bland" surfaces:
 * use these instead of plain M.* colours on anything the camera gets close to.
 *   const T = TM();  <mesh material={T.steel} />
 */
let cached: ReturnType<typeof build> | null = null;
const build = () => {
  const steel = steelTextures(3);
  const steel2 = steelTextures(9);
  const conc = concreteTextures(13);
  const concLight = concreteTextures(23, "#8a8d92");
  const brushed = brushedTextures(17);
  const fab = fabricTexture(11);
  return {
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
    brushedAluminium: new THREE.MeshPhysicalMaterial({
      color: 0xc9ced6,
      map: brushed.color,
      metalness: 0.95,
      roughness: 0.38,
      roughnessMap: brushed.rough,
      clearcoat: 0.1,
    }),
    wood: new THREE.MeshStandardMaterial({ map: woodTexture(7), roughness: 0.75 }),
    woodDark: new THREE.MeshStandardMaterial({ map: woodTexture(21), color: 0x8a6a50, roughness: 0.8 }),
    concrete: new THREE.MeshStandardMaterial({ map: conc.color, roughnessMap: conc.rough, roughness: 0.95 }),
    plaster: new THREE.MeshStandardMaterial({ map: concLight.color, roughness: 0.9 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.92, bumpMap: fab, bumpScale: 1.2 }),
    carpet: new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 1, bumpMap: fabricTexture(31, [40, 40]), bumpScale: 2 }),
    copper: new THREE.MeshPhysicalMaterial({ color: 0xd9733f, metalness: 1, roughness: 0.25, emissive: 0x6a1d05, emissiveIntensity: 0.3, clearcoat: 0.6 }),
  };
};
export const TM = () => (cached ??= build());
