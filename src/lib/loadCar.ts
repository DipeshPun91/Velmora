import * as THREE from "three";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

// Each model is downloaded and decoded once. Sections get copies that share its geometry and textures.
const cache = new Map<string, Promise<GLTF>>();

export const fetchCar = (url: string) => {
  let model = cache.get(url);
  if (!model) {
    model = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    cache.set(url, model);
    model.catch(() => cache.delete(url));
  }
  return model;
};

export const carLoader = () => ({
  load(
    url: string,
    done: (g: { scene: THREE.Group }) => void,
    _progress?: undefined,
    fail?: (e: unknown) => void,
  ) {
    fetchCar(url).then(
      (g) => done({ scene: clone(g.scene) as THREE.Group }),
      (e) => fail?.(e),
    );
  },
});

// Paint is marked on the material name, or on the mesh name for hand-made models.
export const isPaint = (m: THREE.Mesh) =>
  m.name.endsWith("__paint") ||
  (m.material as THREE.Material).name.endsWith("__paint");

// One finished copy of a car, ready to add to a scene. Resolves with a stand-in-free result or rejects.
export const buildCar = (id: string) =>
  new Promise<THREE.Group>((resolve, reject) =>
    carLoader().load(
      `/cars/${id}.glb`,
      (g) => resolve(g.scene),
      undefined,
      reject,
    ),
  );
