import { useThree } from "@react-three/fiber";
import { type PackedSplats, SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import React, { useEffect, useMemo } from "react";
import { cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import type { Splat } from "./splatShapes";

// one SparkRenderer per canvas, shared by every <Splats> in it (Spark draws all splats in one sorted pass)
const renderers = new WeakMap<THREE.WebGLRenderer, { spark: SparkRenderer; users: number }>();
const acquire = (gl: THREE.WebGLRenderer, scene: THREE.Scene) => {
  let entry = renderers.get(gl);
  if (!entry) {
    entry = { spark: new SparkRenderer({ renderer: gl }), users: 0 };
    renderers.set(gl, entry);
    scene.add(entry.spark);
  }
  entry.users++;
  return entry.spark;
};
const release = (gl: THREE.WebGLRenderer, scene: THREE.Scene) => {
  const r = renderers.get(gl);
  if (!r || --r.users > 0) return;
  scene.remove(r.spark);
  r.spark.dispose();
  renderers.delete(gl);
};

export type SplatsProps = {
  /** a scan to load: staticFile("scans/room.spz") or a URL (.spz, .ply, .splat, .ksplat). Log it in assets/SOURCES.md. */
  src?: string;
  /** or splats made in code: galaxySplats(), cloudSplats() (three/splatShapes.ts) or your own list. Build it ONCE
   *  (`useMemo(() => galaxySplats({...}), [])` or a module constant): a new array every frame rebuilds the whole
   *  mesh every frame (es lint-scene flags `splats={galaxySplats(...)}`). */
  splats?: Splat[];
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  /** 0..1, animatable per frame */
  opacity?: number;
  /** ms to wait for a large scan to load before the render fails (default 120 s) */
  loadTimeoutMs?: number;
};

/**
 * Gaussian splats (Spark) in a Remotion three.js canvas: photoreal scans or procedural volumes. Spark sorts splats on
 * a worker; each frame here is captured only after the sort for THIS frame's camera has finished, so every render of a
 * frame is identical (tested 2026-12-03: byte-identical stills across runs). Put inside <Stage3D> / <ThreeCanvas>.
 */
export const Splats: React.FC<SplatsProps> = ({ src, splats, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, opacity = 1, loadTimeoutMs = 120000 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { gl, scene, camera, advance } = useThree();
  const mesh = useMemo(() => {
    if (!src && !splats) throw new Error("<Splats> needs src or splats");
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const col = new THREE.Color();
    return src
      ? new SplatMesh({ url: src })
      : new SplatMesh({
          constructSplats: (p: PackedSplats) => {
            for (const x of splats!) p.pushSplat(v.set(...x.c), s.set(...x.s), q.setFromEuler(e.set(...x.r)), x.a, col.setRGB(...x.rgb));
          },
        });
  }, [src, splats]);
  useEffect(() => {
    acquire(gl, scene);
    return () => release(gl, scene);
  }, [gl, scene]);
  useEffect(() => {
    scene.add(mesh);
    return () => {
      scene.remove(mesh);
      mesh.dispose();
    };
  }, [scene, mesh]);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.scale.setScalar(scale);
  mesh.opacity = opacity;
  useEffect(() => {
    const h = delayRender(`splats frame ${frame}`, { timeoutInMilliseconds: loadTimeoutMs });
    const spark = renderers.get(gl)!.spark; // acquired by the effect above (effects run in order)
    let live = true;
    const t = (frame * 1000) / fps; // the clock follows the frame, not the wall: chunked renders match
    (async () => {
      await mesh.initialized;
      // up to ~4 s of sort rounds; a sort normally settles in one or two
      for (let i = 0; i < 400 && live; i++) {
        await spark.update({ scene, camera });
        advance(t);
        if (!spark.sorting && !spark.sortDirty && !spark.dirty) break;
        await new Promise((done) => requestAnimationFrame(() => done(null))); // let the sort worker answer
      }
      if (live) advance(t);
      continueRender(h);
    })().catch((err) => cancelRender(err)); // a scan that fails to load fails the render, never a silent empty frame
    return () => {
      live = false;
    };
  }, [frame, fps, gl, mesh, scene, camera, advance, loadTimeoutMs]);
  return null;
};
