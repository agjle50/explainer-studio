import React, { useMemo } from "react";
import * as THREE from "three";
import { rng, glowTexture } from "./textures";
import { useDisposable } from "./useDisposable";

/**
 * Effects, all deterministic functions of time (frame-exact renders). Ported from
 * claude-animation-skills zach-d-films props.js / anim.js (MIT, Artem Novitckii) as R3F components.
 */

/** Spark burst. `t` = seconds since the burst (negative = not yet). Positions are local to `position`. */
export const Sparks: React.FC<{
  t: number;
  position?: [number, number, number];
  count?: number;
  speed?: number;
  spread?: number;
  gravity?: number;
  life?: number;
  color?: [number, number, number];
  size?: number;
  seed?: number;
  dir?: [number, number, number];
}> = ({
  t,
  position = [0, 0, 0],
  count = 60,
  speed = 25,
  spread = 1,
  gravity = -60,
  life = 0.6,
  color = [1, 0.75, 0.3],
  size = 0.6,
  seed = 9,
  dir = [0, 0, 1],
}) => {
  const seedData = useMemo(() => {
    const r = rng(seed);
    const d = new THREE.Vector3(...dir).normalize();
    return Array.from({ length: count }, () => ({
      v: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5)
        .normalize()
        .multiplyScalar(spread)
        .add(d)
        .normalize()
        .multiplyScalar(speed * (0.3 + r() * 0.9)),
      life: life * (0.4 + r() * 0.8),
    }));
  }, [seed, count, speed, spread, life, dir[0], dir[1], dir[2]]);
  // geometry is created once per particle count; positions/colours are rewritten in place each frame
  const geo = useDisposable(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    return g;
  }, [count]);
  const pos = geo.attributes.position.array as Float32Array;
  const col = geo.attributes.color.array as Float32Array;
  const tt = Math.max(0, t);
  seedData.forEach(({ v, life: L }, i) => {
    pos[i * 3] = v.x * tt;
    pos[i * 3 + 1] = v.y * tt + 0.5 * gravity * tt * tt;
    pos[i * 3 + 2] = v.z * tt;
    const a = t < 0 ? 0 : Math.max(0, 1 - tt / L);
    col[i * 3] = color[0] * a * 3;
    col[i * 3 + 1] = color[1] * a * 3;
    col[i * 3 + 2] = color[2] * a * 3;
  });
  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
  if (t < 0) return null;
  return (
    <points geometry={geo} position={position} frustumCulled={false}>
      <pointsMaterial size={size} map={glowTexture()} vertexColors blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
    </points>
  );
};

/** Glowing tracer between two points. */
export const Streak: React.FC<{ a: THREE.Vector3; b: THREE.Vector3; radius?: number; opacity?: number; color?: THREE.ColorRepresentation }> = ({
  a,
  b,
  radius = 0.3,
  opacity = 0.7,
  color = "#fff2dd",
}) => {
  const d = b.clone().sub(a);
  const L = d.length();
  if (L < 1e-4 || opacity < 0.001) return null;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return (
    <mesh position={a.clone().add(b).multiplyScalar(0.5)} quaternion={q} scale={[radius, L, radius]}>
      <cylinderGeometry args={[1, 1, 1, 8, 1, true]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
};

/** Additive glow sprite (flash, bulb, hot spot). */
export const GlowSprite: React.FC<{ position: [number, number, number]; size?: number; color?: THREE.ColorRepresentation; intensity?: number }> = ({
  position,
  size = 10,
  color = "#ffffff",
  intensity = 1,
}) => (
  <sprite position={position} scale={[size, size, size]}>
    <spriteMaterial
      map={glowTexture()}
      color={new THREE.Color(color).multiplyScalar(intensity)}
      blending={THREE.AdditiveBlending}
      transparent
      depthWrite={false}
      toneMapped={false}
    />
  </sprite>
);

const NOISE = `
float h3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

/**
 * Force ripple drawn on top of a surface (rings spreading from `center`, local coords of `geometry`).
 * Render it as a sibling mesh with the SAME geometry + transform as the target.
 */
export const ForceRipple: React.FC<{
  geometry: THREE.BufferGeometry;
  center: THREE.Vector3;
  radius: number;
  amp: number;
  time: number;
  color?: [number, number, number];
  rings?: number;
  scale?: number;
}> = ({ geometry, center, radius, amp, time, color = [0.9, 0.05, 0.06], rings = 160, scale = 1 }) => {
  const mat = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uCenter: { value: new THREE.Vector3() },
          uRadius: { value: 0 },
          uAmp: { value: 0 },
          uTime: { value: 0 },
          uRings: { value: rings / scale },
          uSpot: { value: 0.04 * scale },
          uColor: { value: new THREE.Vector3(...color) },
        },
        vertexShader: "varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader:
          NOISE +
          `uniform vec3 uCenter, uColor; uniform float uRadius,uAmp,uTime,uRings,uSpot; varying vec3 vPos;
          void main(){
            float d = distance(vPos,uCenter);
            float front = 1.0 - smoothstep(uRadius*0.75, uRadius, d);
            float rings = pow(0.5+0.5*sin(d*uRings - uTime*9.0), 7.0);
            float fall = mix(1.0, 0.45, clamp(d/max(uRadius,1e-3),0.,1.));
            float core = exp(-d*d/(uSpot*uSpot));
            float a = clamp((rings*0.85*fall)*front*uAmp + core*uAmp, 0., 1.);
            gl_FragColor = vec4(mix(uColor, vec3(1.0,0.45,0.42), core*0.6 + rings*0.25)*(1.0+core*0.8), a*0.88);
          }`,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
    [rings, scale, color[0], color[1], color[2]],
  );
  mat.uniforms.uCenter.value.copy(center);
  mat.uniforms.uRadius.value = radius;
  mat.uniforms.uAmp.value = amp;
  mat.uniforms.uTime.value = time;
  if (amp <= 0.001) return null;
  return <mesh geometry={geometry} material={mat} renderOrder={5} />;
};
