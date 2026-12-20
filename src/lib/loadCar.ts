import * as THREE from "three";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

// Each model is downloaded and decoded once. Sections get copies that share its geometry and textures.
const cache = new Map<string, Promise<GLTF>>();

// "See-through" glass (transmission) makes three.js draw the whole scene a second time on every frame,
// which is far too slow for a laptop. Tinted glass looks close and costs almost nothing.
function lighten(g: GLTF) {
  g.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof THREE.MeshPhysicalMaterial)) continue;
      if (m.transmission > 0) {
        m.transmission = 0;
        m.thickness = 0;
        m.transparent = true;
        m.opacity = 0.5;
        m.depthWrite = false;
        m.color.set("#0a1016");
        m.metalness = 0;
        m.roughness = 0.05;
      }
      m.clearcoat = 0; // a second shiny layer on every part; the body paint is replaced anyway
    }
  });
  return g;
}

export const fetchCar = (url: string) => {
  let model = cache.get(url);
  if (!model) {
    model = new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync(url)
      .then(lighten);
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
      (g) => {
        try {
          done({ scene: clone(g.scene) as THREE.Group });
        } catch (e) {
          fail?.(e);
        } // never leave a caller waiting
      },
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
  new Promise<THREE.Group>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${id} took too long to load`)),
      15000,
    );
    carLoader().load(
      `/cars/${id}.glb`,
      (g) => {
        clearTimeout(timer);
        resolve(g.scene);
      },
      undefined,
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
