import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildInterior } from './interior';
import { createKitchenTextures } from './kitchen';

export function disposeMeshes(object: THREE.Object3D, disposeTextures: boolean) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  object.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    (Array.isArray(node.material) ? node.material : [node.material]).forEach(material => {
      materials.add(material);
      if (disposeTextures) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      }
    });
  });
  geometries.forEach(item => item.dispose());
  materials.forEach(item => item.dispose());
  textures.forEach(item => item.dispose());
}

export function createShowroomScene(renderer: THREE.WebGLRenderer, manager: THREE.LoadingManager) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eee5d5');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  const lightingRoom = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const lightMap = pmrem.fromScene(lightingRoom, .045);
  lightingRoom.dispose();
  pmrem.dispose();
  scene.environment = lightMap.texture;
  scene.environmentIntensity = .47;

  const loader = new THREE.TextureLoader(manager);
  const setRightCorner = buildInterior(scene, loader);
  const textures = createKitchenTextures(loader);
  return {
    scene,
    textures,
    setRightCorner,
    dispose() {
      disposeMeshes(scene, true);
      textures.oak.dispose();
      textures.walnut.dispose();
      textures.artwork.dispose();
      textures.tile.dispose();
      textures.stones.forEach(texture => texture.dispose());
      lightMap.dispose();
    },
  };
}

export function setOverhead(scene: THREE.Scene, overhead: boolean) {
  for (const name of ['Showroom ceiling', 'Showroom front wall']) {
    const item = scene.getObjectByName(name);
    if (item) item.visible = !overhead;
  }
}
