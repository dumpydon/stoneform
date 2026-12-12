import * as THREE from 'three';
import { outlineBounds } from '../editor/geometry';
import { buildKitchen } from '../showroom/kitchen';
import { inch, locateKitchen } from '../showroom/placement';
import { createShowroomScene, setOverhead } from '../showroom/scene';
import type { PrintableQuote } from './quotePrint';

export interface QuoteViews {
  hero: string;
  gallery: { caption: string; image: string }[];
}

export async function renderQuoteViews(quote: PrintableQuote): Promise<QuoteViews> {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  } catch {
    throw new Error('This browser could not render the quote’s 3D images.');
  }

  const manager = new THREE.LoadingManager();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ready = new Promise<boolean>(resolve => {
    timer = setTimeout(() => resolve(false), 20000);
    manager.onLoad = () => resolve(true);
    manager.onError = () => resolve(false);
  });
  let studio: ReturnType<typeof createShowroomScene> | undefined;

  try {
    studio = createShowroomScene(renderer, manager);
    const { scene, textures, setRightCorner } = studio;
    const { design, preview } = quote;
    const location = locateKitchen(preview.runs, design.placement ?? 'back-wall');
    const rightCorner = location.placement === 'right-corner';
    setRightCorner(rightCorner);
    const kitchen = buildKitchen(design, preview, textures, location);
    kitchen.position.set(location.x, 0, location.z);
    scene.add(kitchen);

    if (!await ready) throw new Error('The showroom images could not load. Try printing again.');

    const centerX = location.x + location.width / 2;
    const frontZ = Math.min(7.38, location.z + Math.max(location.depth + 1.15, location.width * .68 + 1.37));
    const targetZ = location.z + location.depth * .35;
    const heroEye: THREE.Vector3Tuple = [rightCorner ? Math.min(4.55, centerX - .96) : Math.min(7.05, centerX + .96), 1.75, frontZ];
    const target: THREE.Vector3Tuple = [centerX, 1.25, targetZ];
    const clampX = (x: number) => THREE.MathUtils.clamp(x, -3.2, 7.02);

    function capture(camera: THREE.Camera, width: number, height: number, overhead = false) {
      setOverhead(scene, overhead);
      renderer.setSize(width, height, false);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      const jpeg = renderer.domElement.toDataURL('image/jpeg', .90);
      if (!jpeg.startsWith('data:image/jpeg')) throw new Error('A showroom view could not be captured.');
      return jpeg;
    }

    function view(eye: THREE.Vector3Tuple, lookAt: THREE.Vector3Tuple, fov: number, width: number, height: number) {
      const camera = new THREE.PerspectiveCamera(fov, width / height, .045, 60);
      camera.position.set(...eye);
      camera.lookAt(...lookAt);
      return capture(camera, width, height);
    }

    const hero = view(heroEye, target, 48, 1440, 768);
    const width = 836, height = 376;
    const fromLeft: THREE.Vector3Tuple = [clampX(centerX - Math.max(.92, location.width * .55)), 1.70, Math.min(7.35, frontZ - .19)];
    const fromRight: THREE.Vector3Tuple = [clampX(centerX + Math.max(1.22, location.width * .57)), 1.72, rightCorner ? Math.min(2.77, frontZ - .28) : Math.min(7.35, frontZ - .28)];
    const margin = .34;
    const aspect = width / height;
    const bounds = outlineBounds(preview.outline);
    const planX = location.x + (bounds.x + bounds.width / 2) * inch;
    const planZ = location.z + (bounds.y + bounds.depth / 2) * inch;
    const halfHeight = Math.max(bounds.depth * inch / 2 + margin, (bounds.width * inch / 2 + margin) / aspect);
    const halfWidth = halfHeight * aspect;
    const above = new THREE.OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, .025, 9);
    above.position.set(planX, 1.59, planZ);
    above.up.set(0, 0, -1);
    above.lookAt(planX, .6, planZ);

    const gallery = [
      { caption: 'Showroom overview', image: view([2.05, 1.76, 7.39], [2.00, 1.24, 2.45], 57, width, height) },
      { caption: 'Counter from the left', image: view(fromLeft, [centerX, .99, targetZ], 50, width, height) },
      { caption: 'Counter from the right', image: view(fromRight, [centerX, .99, targetZ], 50, width, height) },
      { caption: 'Counter and cutouts from above', image: capture(above, width, height, true) },
    ];
    return { hero, gallery };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    studio?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
