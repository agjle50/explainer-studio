import { Environment, Lightformer } from "@react-three/drei";
import React, { useMemo } from "react";
import * as THREE from "three";

/**
 * The bright "3D cartoon short" studio (port of claude-animation-skills /zach-d-films main.js, MIT):
 * a gradient blue sky dome that follows the camera, a shadow-only ground, soft daylight key with real
 * shadows, a cool rim, and softbox reflections so metal reads as metal.
 * `unit`: world units per metre — 100 for the kit's cm world (CartoonHuman, packs), 1 for raw makeHuman scenes.
 * Use: <Stage3D lighting={false} shadows grain={0.06} …><SkyStudio unit={100}/>…
 */
const SKY_VERT = `varying vec3 vDir; void main(){ vDir = (modelMatrix*vec4(position,1.)).xyz - cameraPosition; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`;
const SKY_FRAG = `uniform vec3 top, mid, horizon, floorC; varying vec3 vDir;
  void main(){ vec3 d = normalize(vDir); float y = d.y;
    vec3 c = y > 0.0 ? mix(mix(horizon, mid, smoothstep(0.0,0.12,y)), top, smoothstep(0.1,0.8,y)) : mix(horizon, floorC, smoothstep(0.0,-0.08,y));
    gl_FragColor = vec4(c,1.0);
    #include <colorspace_fragment>
  }`;

export const SKY = { top: "#2b78d6", mid: "#5b9fea", horizon: "#92c3f2", floor: "#a9cdf1" };

export const skyMaterial = (c: Partial<typeof SKY> = {}) =>
  new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(c.top ?? SKY.top) },
      mid: { value: new THREE.Color(c.mid ?? SKY.mid) },
      horizon: { value: new THREE.Color(c.horizon ?? SKY.horizon) },
      floorC: { value: new THREE.Color(c.floor ?? SKY.floor) },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  });

export const SkyStudio: React.FC<{
  colors?: Partial<typeof SKY>;
  /** half-size of the shadow area in metres */
  shadowSize?: number;
  sunDir?: [number, number, number];
  sun?: number;
  shadowOpacity?: number;
  unit?: number;
}> = ({ colors, shadowSize = 3, sunDir = [-3, 6, 4], sun = 2.3, shadowOpacity = 0.32, unit = 1 }) => {
  const sky = useMemo(() => skyMaterial(colors), [colors?.top, colors?.mid, colors?.horizon, colors?.floor]);
  const key = useMemo(() => {
    const k = new THREE.DirectionalLight("#fff3e6", sun);
    k.castShadow = true;
    k.shadow.mapSize.set(1536, 1536);
    const S = shadowSize * unit;
    Object.assign(k.shadow.camera, { left: -S, bottom: -S, right: S, top: S, near: 0.5 * unit, far: 30 * unit });
    k.shadow.bias = -0.0004;
    k.shadow.normalBias = 0.02 * unit;
    k.shadow.radius = 4;
    return k;
  }, [shadowSize, sun, unit]);
  key.position.set(sunDir[0] * unit, sunDir[1] * unit, sunDir[2] * unit);
  React.useEffect(() => () => sky.dispose(), [sky]);
  React.useEffect(() => () => key.dispose(), [key]);
  return (
    <>
      {/* sky dome: huge sphere, drawn first; depth trick keeps it behind everything */}
      <mesh material={sky} renderOrder={-10} frustumCulled={false} scale={80 * unit}>
        <sphereGeometry args={[1, 48, 24]} />
      </mesh>
      <Environment resolution={256} frames={1}>
        <color attach="background" args={["#b7c2cf"]} />
        <Lightformer form="rect" intensity={3.2} position={[-6, 8, 6]} scale={[8, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.6} position={[9, 3, -2]} scale={[4, 10, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.0} position={[0, 4, -9]} scale={[10, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.5} color="#55595f" position={[0, -1.2, 0]} rotation-x={Math.PI / 2} scale={[60, 60, 1]} />
      </Environment>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[60 * unit, 60 * unit]} />
        <shadowMaterial color="#1a3a66" opacity={shadowOpacity} />
      </mesh>
      <hemisphereLight args={["#cfe4ff", "#7f93ad", 0.75]} />
      <primitive object={key} />
      <primitive object={key.target} />
      <directionalLight position={[4 * unit, 3 * unit, -5 * unit]} intensity={1.2} color="#dbe9ff" />
    </>
  );
};
