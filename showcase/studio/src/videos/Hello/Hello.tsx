import { Stage3D, TitleTag, createShot, M } from "@kit";

// Starter shot — delete once the first real video exists.
const shot = createShot(
  [
    { frame: 0, position: [-40, 30, 90], target: [0, 4, 0] },
    { frame: 96, position: [40, 22, 70], target: [0, 4, 0] },
  ],
  { aspect: 1920 / 1080 },
);

export const Hello: React.FC = () => (
  <Stage3D shot={shot} overlay={<TitleTag kicker="EXPLAINER STUDIO" title="Explainer Studio Showcase" />}>
    <mesh position={[0, 6, 0]} material={M.aluminium}>
      <boxGeometry args={[12, 12, 12]} />
    </mesh>
  </Stage3D>
);
