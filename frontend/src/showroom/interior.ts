import { showroomRightWall } from './placement';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cushionPiping, cushionShape, curvedSeatBack, flutedProfile, foldedThrow, roundedSlab, windowDrape } from './interiorGeometry';
import windowViewUrl from './window-view.webp';

type Range = readonly [number, number];
type Surface = THREE.MeshStandardMaterial;

function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvasMap(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function wovenFiber() {
  const texture = canvasMap(128, 128, context => {
    const random = randomSequence(143);
    context.fillStyle = '#e5dfd3';
    context.fillRect(0, 0, 128, 128);
    for (let index = 0; index < 128; index++) {
      const amount = random() * 0.22;
      context.fillStyle = index % 3 === 0 ? `rgba(82,70,55,${amount})` : `rgba(255,255,255,${amount})`;
      context.fillRect(0, index, 128, 1);
      context.fillRect(index, 0, 1, 128);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

function abstractPrint(second = false) {
  return canvasMap(320, 420, context => {
    const random = randomSequence(second ? 451 : 4515);
    context.fillStyle = '#e7dbc5';
    context.fillRect(0, 0, 320, 420);
    context.fillStyle = second ? '#9a6045' : '#b58450';
    context.beginPath();
    context.ellipse(second ? 155 : 174, 139, 80, 82, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = second ? '#36625b' : '#314840';
    context.beginPath();
    context.moveTo(0, 312);
    context.bezierCurveTo(77, 171, 132, 201, 214, 272);
    context.quadraticCurveTo(287, 308, 320, 194);
    context.lineTo(320, 420);
    context.lineTo(0, 420);
    context.fill();
    context.fillStyle = second ? '#c7b998' : '#8e9a7d';
    context.beginPath();
    context.moveTo(0, 358);
    context.quadraticCurveTo(125, 237, 249, 349);
    context.quadraticCurveTo(281, 380, 320, 317);
    context.lineTo(320, 420);
    context.lineTo(0, 420);
    context.fill();
    for (let index = 0; index < 3700; index++) {
      context.fillStyle = index % 2 ? '#f3e5cb24' : '#5948391c';
      context.fillRect(random() * 320, random() * 420, 1.2, 1);
    }
  });
}

// The apartment is static. Batch opaque props so walking through it stays responsive.
function batchProps(root: THREE.Group, exclude: THREE.Group[] = []) {
  root.updateWorldMatrix(true, true);
  const batches = new Map<string, THREE.Mesh[]>();

  function visit(object: THREE.Object3D) {
    if (exclude.some(group => group === object)) return;
    if (object instanceof THREE.Mesh && !(object instanceof THREE.InstancedMesh) && !Array.isArray(object.material) && !object.material.transparent) {
      const signature = [object.material.id, !!object.geometry.index, object.castShadow, object.receiveShadow].join(':');
      const meshes = batches.get(signature) ?? [];
      meshes.push(object);
      batches.set(signature, meshes);
    }
    object.children.forEach(visit);
  }
  visit(root);

  const worldToRoot = root.matrixWorld.clone().invert();
  for (const meshes of batches.values()) {
    if (meshes.length < 3) continue;
    const copies = meshes.map(mesh => mesh.geometry.clone().applyMatrix4(worldToRoot.clone().multiply(mesh.matrixWorld)));
    const geometry = mergeGeometries(copies);
    copies.forEach(copy => copy.dispose());
    if (!geometry) continue;
    const first = meshes[0];
    const mesh = new THREE.Mesh(geometry, first.material);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    for (const item of meshes) {
      for (const detail of [...item.children]) root.attach(detail);
      item.removeFromParent();
    }
    root.add(mesh);
  }
}

export function buildInterior(scene: THREE.Scene, loader = new THREE.TextureLoader()) {
  const room = new THREE.Group();
  room.name = 'Showroom interior';
  scene.add(room);

  const soft = (color: THREE.ColorRepresentation, roughness = 0.76, map?: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ color, roughness, map: map ?? null });
  function imageTexture(path: string) {
    const texture = loader.load(path);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 6;
    return texture;
  }
  const brass = new THREE.MeshPhysicalMaterial({ color: '#bb925b', roughness: 0.29, metalness: 0.76, clearcoat: 0.18 });
  const bronze = new THREE.MeshStandardMaterial({ color: '#55473c', roughness: 0.4, metalness: 0.51 });
  const iron = new THREE.MeshStandardMaterial({ color: '#282a27', roughness: 0.43, metalness: 0.5 });
  const plaster = canvasMap(256, 256, context => {
    context.fillStyle = '#ebe3d5';
    context.fillRect(0, 0, 256, 256);
    const random = randomSequence(4337);
    for (let i = 0; i < 1900; i++) {
      context.fillStyle = i % 2 ? '#bcb3a410' : '#ffffff22';
      context.beginPath();
      context.ellipse(random() * 256, random() * 256, 0.5 + random() * 10, 1 + random() * 5, random() * Math.PI, 0, Math.PI * 2);
      context.fill();
    }
  });
  const wall = soft('#f1e8d8', 0.93, plaster);
  const trim = soft('#e9dfcc', 0.76);
  const ceiling = soft('#eae5d9', 0.88);
  const dark = soft('#393229');
  const walnutMap = imageTexture('/art/penthouse-wood.webp');
  const walnut = new THREE.MeshPhysicalMaterial({ color: '#cab697', roughness: 0.45, map: walnutMap, clearcoat: 0.18 });
  const woodLeg = soft('#5d4636', 0.5);
  const travertine = soft('#e0cbaa', 0.51, imageTexture('/art/taj-mahal.webp'));
  const fabric = wovenFiber();
  const linen = new THREE.MeshPhysicalMaterial({ color: '#dfcfb5', map: fabric, bumpMap: fabric, bumpScale: 0.0027, roughness: 0.94, sheen: 1, sheenColor: '#c6b299', sheenRoughness: 0.76 });
  const warmLinen = soft('#b4a28a', 0.89, fabric);
  const olive = soft('#4a5441', 0.91, fabric);
  const sienna = soft('#975a45', 0.86, fabric);
  const seam = soft('#b3a086', 0.9);
  const ivory = soft('#e6ded2', 0.63);
  const whiteCeramic = soft('#e8ddd0', 0.36);
  const greenCeramic = soft('#687467', 0.34);
  const lamp = new THREE.MeshStandardMaterial({
    color: '#f5e7d0', emissive: '#ffddb0', emissiveIntensity: 0.19, roughness: 0.44,
  });

  const boxGeometries = new Map<string, THREE.BufferGeometry>();
  const unitSphere = new THREE.SphereGeometry(1, 24, 16);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  function addMesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, shadows = true) {
    const value = new THREE.Mesh(geometry, material);
    value.position.set(x, y, z);
    value.castShadow = shadows;
    value.receiveShadow = true;
    parent.add(value);
    return value;
  }

  function block(parent: THREE.Object3D, x: number, y: number, z: number, width: number, height: number, depth: number, material: THREE.Material, radius = 0, shadows = true) {
    if (radius === 0) {
      const value = addMesh(parent, unitBox, material, x, y, z, shadows);
      value.scale.set(width, height, depth);
      return value;
    }
    const key = [width, height, depth, radius].join(',');
    let geometry = boxGeometries.get(key);
    if (!geometry) {
      geometry = new RoundedBoxGeometry(width, height, depth, 2, radius);
      boxGeometries.set(key, geometry);
    }
    return addMesh(parent, geometry, material, x, y, z, shadows);
  }

  function ellipsoid(parent: THREE.Object3D, x: number, y: number, z: number, rx: number, ry: number, rz: number, material: THREE.Material, shadows = true) {
    const value = addMesh(parent, unitSphere, material, x, y, z, shadows);
    value.scale.set(rx, ry, rz);
    return value;
  }

  function spindle(parent: THREE.Object3D, from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, radius: number, material: THREE.Material, taper = radius) {
    const origin = new THREE.Vector3(...from);
    const destination = new THREE.Vector3(...to);
    const direction = destination.clone().sub(origin);
    const midpoint = origin.clone().lerp(destination, 0.5);
    const value = addMesh(parent, new THREE.CylinderGeometry(taper, radius, direction.length(), 10), material, midpoint.x, midpoint.y, midpoint.z);
    value.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return value;
  }

  function cylinder(parent: THREE.Object3D, x: number, y: number, z: number, top: number, base: number, height: number, material: THREE.Material, segments = 32) {
    return addMesh(parent, new THREE.CylinderGeometry(top, base, height, segments), material, x, y, z);
  }

  function group(parent: THREE.Object3D, x: number, y: number, z: number, rotation = 0) {
    const value = new THREE.Group();
    value.position.set(x, y, z);
    value.rotation.y = rotation;
    parent.add(value);
    return value;
  }

  const shadeMap = canvasMap(128, 128, context => {
    const gradient = context.createRadialGradient(64, 64, 3, 64, 64, 64);
    gradient.addColorStop(0, '#292015a0');
    gradient.addColorStop(0.58, '#29201544');
    gradient.addColorStop(1, '#29201500');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  });
  const shadow = new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false, opacity: 0.7 });
  function contact(parent: THREE.Object3D, x: number, z: number, width: number, depth: number, height = 0.005) {
    const shade = addMesh(parent, unitPlane, shadow, x, height, z, false);
    shade.scale.set(width, depth, 1);
    shade.rotation.x = -Math.PI / 2;
    shade.receiveShadow = false;
  }

  const left = -3.45;
  const right = showroomRightWall;
  const back = -0.035;
  const front = 7.8;
  const height = 3.12;
  const roomWidth = right - left;
  const floorDepth = front - back;
  const floorCenter = (left + right) / 2;
  const floorMiddle = (front + back) / 2;
  block(room, floorCenter, -0.092, floorMiddle, roomWidth + 0.035, 0.17, floorDepth + 0.045, dark, 0, false);

  // The 45-degree board joints are painted into one repeatable tile.
  const parquet = canvasMap(768, 768, context => {
    const random = randomSequence(908);
    const colors = ['#957356', '#ad8a69', '#987a60', '#a88362', '#b4916e', '#a38364', '#8a6b55', '#b29576'];
    context.fillStyle = '#66503e';
    context.fillRect(0, 0, 768, 768);
    const boardSpan = 192;
    const pitch = 48;
    for (let col = 0; col < 4; col++) {
      const direction = col % 2 ? -1 : 1;
      for (let row = -6; row < 25; row++) {
        const x = col * boardSpan;
        const start = row * pitch + (direction < 0 ? boardSpan : 0);
        context.save();
        context.beginPath();
        context.moveTo(x + 1, start + direction + 0.8);
        context.lineTo(x + boardSpan - 1, start + (boardSpan - 1) * direction + 0.8);
        context.lineTo(x + boardSpan - 1, start + (boardSpan - 1) * direction + pitch - 0.7);
        context.lineTo(x + 1, start + direction + pitch - 0.7);
        context.closePath();
        context.fillStyle = colors[Math.floor(random() * colors.length)];
        context.fill();
        context.clip();
        for (let line = 0; line < 31; line++) {
          const level = start + random() * pitch;
          const wave = random() * 3 - 1.5;
          context.beginPath();
          context.moveTo(x, level);
          context.bezierCurveTo(x + 64, level + 64 * direction + wave, x + 123, level + 123 * direction - wave, x + boardSpan, level + boardSpan * direction);
          context.strokeStyle = line % 4 ? '#3e302318' : '#e0c5a826';
          context.lineWidth = 0.3 + random() * 0.8;
          context.stroke();
        }
        context.restore();
      }
    }
  });
  parquet.wrapS = parquet.wrapT = THREE.RepeatWrapping;
  parquet.repeat.set(roomWidth / 2.72, floorDepth / 2.72);
  const floorSurface = new THREE.MeshPhysicalMaterial({
    color: '#e5d7be', map: parquet, roughness: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.47,
  });
  const floor = addMesh(room, unitPlane, floorSurface, floorCenter, 0, floorMiddle, false);
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(roomWidth, floorDepth, 1);
  // Edge banding gives the continuous floor a refined border against the baseboards.
  for (const x of [left + 0.07, right - 0.07]) {
    block(room, x, 0.002, floorMiddle, 0.137, 0.003, floorDepth, walnut, 0, false);
  }
  for (const z of [back + 0.07, front - 0.07]) {
    block(room, floorCenter, 0.002, z, roomWidth - 0.27, 0.003, 0.137, walnut, 0, false);
  }

  const exteriorA = new THREE.MeshBasicMaterial({ map: imageTexture(windowViewUrl), toneMapped: false });
  const exteriorB = new THREE.MeshBasicMaterial({ map: imageTexture('/art/penthouse-view.webp'), toneMapped: false });
  const windowFrame = new THREE.MeshStandardMaterial({ color: '#2c2a27', roughness: 0.38, metalness: 0.49 });
  const windowBead = new THREE.MeshStandardMaterial({ color: '#52493f', roughness: 0.34, metalness: 0.57 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#bdd0d0', roughness: 0.23, clearcoat: 0.45, transparent: true, opacity: 0.075,
    depthWrite: false, side: THREE.DoubleSide,
  });

  function buildWall(parent: THREE.Group, span: Range, openings: Range[], sill: number, lintel: number, exterior: THREE.Material) {
    function surface(from: number, to: number, bottom: number, top: number) {
      if (to - from < 0.001) return;
      block(parent, (from + to) / 2, (bottom + top) / 2, -0.073, to - from, top - bottom, 0.145, wall);
    }
    if (openings.length) {
      const first = openings[0][0];
      const last = openings[openings.length - 1][1];
      const exteriorBottom = -0.22;
      const exteriorTop = height + 0.09;
      const lightScreen = addMesh(parent, unitPlane, exterior, (first + last) / 2, (exteriorBottom + exteriorTop) / 2, -0.54, false);
      lightScreen.scale.set(last - first + 2.1, exteriorTop - exteriorBottom, 1);
      lightScreen.receiveShadow = false;
    }
    let cursor = span[0];
    for (const [start, end] of openings) {
      surface(cursor, start, 0, height);
      surface(start, end, 0, sill);
      surface(start, end, lintel, height);
      const center = (start + end) / 2;
      const windowWidth = end - start;
      const windowHeight = lintel - sill;
      const mid = (sill + lintel) / 2;
      const pane = addMesh(parent, unitPlane, glass, center, mid, -0.058, false);
      pane.scale.set(windowWidth, windowHeight, 1);
      for (const at of [start, end]) {
        block(parent, at, mid, -0.012, 0.117, windowHeight + 0.075, 0.179, trim, 0.003);
        block(parent, at + (at === start ? 0.054 : -0.054), mid, -0.014, 0.058, windowHeight, 0.117, windowFrame, 0.005);
        block(parent, at + (at === start ? 0.084 : -0.084), mid, 0.036, 0.01, windowHeight - 0.045, 0.014, windowBead, 0.001);
      }
      for (const at of [sill + 0.026, lintel - 0.027]) {
        block(parent, center, at, -0.011, windowWidth, 0.058, 0.126, windowFrame, 0.004);
      }
      block(parent, center, sill - 0.009, 0.036, windowWidth + 0.152, 0.052, 0.213, travertine, 0.005);
      block(parent, center, lintel + 0.027, 0.009, windowWidth + 0.117, 0.069, 0.145, trim, 0.003);
      const divisions = Math.ceil(windowWidth / 1.22);
      let nearestCenter = center;
      for (let panel = 1; panel < divisions; panel++) {
        const at = start + (windowWidth * panel) / divisions;
        if (panel === Math.ceil(divisions / 2)) nearestCenter = at;
        block(parent, at, mid, -0.01, 0.045, windowHeight - 0.055, 0.091, windowFrame, 0.003);
        block(parent, at, mid, 0.036, 0.013, windowHeight - 0.08, 0.007, windowBead, 0.001);
      }
      block(parent, center, sill + windowHeight * 0.77, -0.014, windowWidth - 0.058, 0.042, 0.085, windowFrame, 0.003);
      if (divisions > 1) {
        block(parent, nearestCenter + 0.047, mid, 0.044, 0.017, 0.162, 0.027, brass, 0.004);
      }
      cursor = end;
    }
    surface(cursor, span[1], 0, height);
    const spanCenter = (span[0] + span[1]) / 2;
    const spanWidth = span[1] - span[0];
    // A double-height shadow line grounds the plaster and adds depth around the openings.
    block(parent, spanCenter, 0.04, 0.014, spanWidth, 0.08, 0.029, trim, 0.003);
    block(parent, spanCenter, 0.085, 0.01, spanWidth, 0.014, 0.025, trim, 0.003);
  }

  // The right-corner kitchen uses solid mounting walls beside the dining window.
  const windowCorner = new THREE.Group();
  const cabinetCorner = new THREE.Group();
  room.add(windowCorner, cabinetCorner);
  cabinetCorner.visible = false;
  buildWall(group(windowCorner, 0, 0, back), [left, right], [[5.21, 7.04]], 0.42, 2.84, exteriorA);
  buildWall(group(windowCorner, right, 0, 0, -Math.PI / 2), [back, front], [[0.53, 2.63], [3.15, 7.23]], 0.19, 2.88, exteriorB);
  buildWall(group(cabinetCorner, 0, 0, back), [left, right], [], 0.42, 2.84, exteriorA);
  buildWall(group(cabinetCorner, right, 0, 0, -Math.PI / 2), [back, front], [[3.15, 7.23]], 0.19, 2.88, exteriorB);
  buildWall(group(room, left, 0, 0, Math.PI / 2), [-front, -back], [[-7.37, -5.07], [-4.67, -3.05]], 0.22, 2.86, exteriorA);
  const entryWall = group(room, 0, 0, front, Math.PI);
  entryWall.name = 'Showroom front wall';
  buildWall(entryWall, [-right, -left], [[-6.89, -4.73]], 0.23, 2.87, exteriorB);
  const doorCenter = -2.18;
  block(entryWall, doorCenter, 1.15, 0.035, 1.16, 2.29, 0.091, woodLeg, 0.009);
  block(entryWall, doorCenter, 1.11, 0.09, 1.004, 2.19, 0.042, walnut, 0.012);
  for (const at of [-0.31, -0.12, 0.12, 0.31]) {
    block(entryWall, doorCenter + at, 1.11, 0.115, 0.009, 2.075, 0.012, bronze, 0.002);
  }
  block(entryWall, doorCenter - 0.37, 1.1, 0.139, 0.027, 0.313, 0.034, brass, 0.008);
  for (const y of [1.00, 1.20]) block(entryWall, doorCenter - 0.37, y, 0.126, 0.026, 0.031, 0.057, brass, 0.005);

  const curtainLinen = new THREE.MeshPhysicalMaterial({
    color: '#c8b7a0', roughness: 0.89, map: fabric, bumpMap: fabric, bumpScale: 0.002,
    sheen: 1, sheenColor: '#ac9580', sheenRoughness: 0.78, side: THREE.DoubleSide,
  });
  const curtainSheer = new THREE.MeshStandardMaterial({
    color: '#e8dfd1', roughness: 0.94, map: fabric, transparent: true, opacity: 0.36,
    depthWrite: false, side: THREE.DoubleSide,
  });
  function dressWindow(parent: THREE.Object3D, start: number, end: number, leftPanel: number, rightPanel: number) {
    const railStart = start - 0.15;
    const railEnd = end + 0.15;
    const railWidth = railEnd - railStart;
    const center = (railStart + railEnd) / 2;
    block(parent, center, 2.999, 0.134, railWidth, 0.041, 0.19, trim, 0.006, false);
    block(parent, center, 2.968, 0.182, railWidth - 0.02, 0.014, 0.04, bronze, 0.004, false);
    for (const [panelCenter, width, endPanel] of [
      [start + leftPanel * 0.27, leftPanel, false],
      [end - rightPanel * 0.27, rightPanel, true],
    ] as const) {
      addMesh(parent, windowDrape(width * 1.07, 2.91, endPanel), curtainSheer, panelCenter + (endPanel ? -0.105 : 0.105), 1.48, 0.112, false);
      addMesh(parent, windowDrape(width, 2.91, endPanel), curtainLinen, panelCenter, 1.49, 0.223);
      for (let r = 0; r < 8; r++) {
        const x = panelCenter - width / 2 + width * (r + 0.52) / 8;
        spindle(parent, [x, 2.971, 0.188], [x, 2.926, 0.21], 0.003, bronze);
      }
    }
  }
  dressWindow(group(room, left + 0.018, 0, 0, Math.PI / 2), -7.35, -3.14, 0.58, 0.54);
  dressWindow(group(room, right - 0.018, 0, 0, -Math.PI / 2), 3.24, 7.19, 0.62, 0.56);

  const ceilingGroup = group(room, 0, 0, 0);
  ceilingGroup.name = 'Showroom ceiling';
  block(ceilingGroup, floorCenter, 3.101, floorMiddle, roomWidth + 0.055, 0.12, floorDepth + 0.055, ceiling, 0, false);
  const cove = new THREE.MeshStandardMaterial({
    color: '#eed1a8', emissive: '#ebbb79', emissiveIntensity: 1.7, roughness: 0.6,
  });
  for (const x of [left + 0.15, right - 0.15]) {
    block(ceilingGroup, x, 2.96, floorMiddle, 0.3, 0.134, floorDepth, trim, 0, false);
    block(ceilingGroup, x + (x < 0 ? 0.157 : -0.157), 3.015, floorMiddle, 0.011, 0.016, floorDepth - 0.58, cove, 0, false);
  }
  for (const z of [back + 0.12, front - 0.12]) {
    block(ceilingGroup, floorCenter, 2.961, z, roomWidth - 0.6, 0.136, 0.24, trim, 0, false);
    block(ceilingGroup, floorCenter, 3.015, z + (z < 1 ? 0.13 : -0.13), roomWidth - 0.58, 0.014, 0.012, cove, 0, false);
  }
  for (const x of [-2.63, -0.14, 2.19, 4.54, 6.77]) {
    for (const z of [0.95, 2.98, 6.88]) {
      cylinder(ceilingGroup, x, 3.034, z, 0.062, 0.062, 0.014, trim, 18).castShadow = false;
      cylinder(ceilingGroup, x, 3.025, z, 0.044, 0.045, 0.012, bronze, 18).castShadow = false;
      cylinder(ceilingGroup, x, 3.017, z, 0.032, 0.032, 0.007, lamp, 16).castShadow = false;
    }
  }

  function framed(parent: THREE.Object3D, x: number, y: number, z: number, width: number, tall: number, texture: THREE.Texture) {
    const frame = group(parent, x, y, z);
    block(frame, 0, 0, 0, width, tall, 0.048, walnut, 0.006);
    const paper = addMesh(frame, unitPlane, ivory, 0, 0, 0.025, false);
    paper.scale.set(width - 0.042, tall - 0.042, 1);
    const art = addMesh(frame, unitPlane, soft('#fff5e3', 0.88, texture), 0, 0, 0.027, false);
    art.scale.set(width - 0.115, tall - 0.115, 1);
    for (const at of [-1, 1]) {
      block(frame, at * (width - 0.012) / 2, 0, 0.02, 0.012, tall, 0.026, bronze, 0.002, false);
      block(frame, 0, at * (tall - 0.012) / 2, 0.02, width, 0.012, 0.026, bronze, 0.002, false);
    }
  }
  const artMap = imageTexture('/art/penthouse-art.webp');
  framed(entryWall, 0.02, 1.67, 0.024, 0.89, 1.17, artMap);
  framed(entryWall, -3.228, 1.71, 0.023, 0.50, 0.69, abstractPrint(true));

  const rugMap = imageTexture('/art/penthouse-rug.webp');
  rugMap.center.set(0.5, 0.5);
  rugMap.rotation = Math.PI / 2;
  const rugMaterial = new THREE.MeshPhysicalMaterial({
    color: '#f0e4cf', map: rugMap, bumpMap: fabric, bumpScale: 0.0035,
    roughness: 1, sheen: 0.88, sheenColor: '#8d7768', sheenRoughness: 0.97,
  });
  const rugWidth = 2.67;
  const rugLength = 3.69;
  const rugCenterX = -1.97;
  const rugCenterZ = 5.105;
  block(room, rugCenterX, 0.007, rugCenterZ, rugWidth, 0.014, rugLength, warmLinen, 0.007, false);
  const rug = addMesh(room, unitPlane, rugMaterial, rugCenterX, 0.016, rugCenterZ, false);
  rug.scale.set(rugWidth - 0.012, rugLength - 0.012, 1);
  rug.rotation.x = -Math.PI / 2;
  const fringeRandom = randomSequence(719);
  for (let i = 0; i < 58; i++) {
    const x = rugCenterX - rugWidth * 0.48 + (i / 57) * rugWidth * 0.96;
    for (const edge of [-1, 1]) {
      const z = rugCenterZ + edge * rugLength * 0.5;
      spindle(room, [x, 0.014, z], [x + (fringeRandom() - 0.5) * 0.025, 0.008, z + edge * (0.035 + fringeRandom() * 0.038)], 0.004, seam, 0.002);
    }
  }

  const sofa = group(room, -1.984, 0, 3.68);
  function pad(parent: THREE.Object3D, x: number, y: number, z: number, width: number, tall: number, depth: number, upholstery: Surface, piping = true) {
    const pillow = addMesh(parent, cushionShape(width, tall, depth), upholstery, x, y, z);
    if (piping) addMesh(pillow, cushionPiping(width * 0.963, depth * 0.961, tall * 0.365), seam, 0, 0, 0, false);
    return pillow;
  }
  contact(sofa, 0, 0.195, 2.61, 1.49, 0.021);
  contact(sofa, -0.756, 0.77, 0.99, 1.21, 0.022);
  block(sofa, 0, 0.089, -0.063, 2.34, 0.108, 0.88, walnut, 0.03);
  block(sofa, -0.751, 0.092, 0.369, 0.823, 0.105, 1.272, walnut, 0.032);
  block(sofa, 0.008, 0.243, 0.003, 2.5, 0.268, 1.068, warmLinen, 0.109);
  block(sofa, -0.736, 0.24, 0.467, 0.978, 0.26, 1.343, warmLinen, 0.105);
  pad(sofa, 0, 0.626, -0.396, 2.45, 0.593, 0.27, linen, false).rotation.x = -0.12;
  pad(sofa, -1.086, 0.468, 0.033, 0.276, 0.424, 0.98, linen).rotation.z = -0.06;
  pad(sofa, 1.087, 0.468, 0.013, 0.28, 0.431, 0.95, linen).rotation.z = 0.055;
  for (const x of [0.034, 0.667]) {
    pad(sofa, x, 0.429, 0.066, 0.613, 0.186, 0.819, linen);
  }
  pad(sofa, -0.694, 0.426, 0.38, 0.856, 0.193, 1.393, linen);
  for (const [x, width] of [[-0.69, 0.79], [0.035, 0.63], [0.666, 0.63]]) {
    pad(sofa, x, 0.683, -0.247, width, 0.445, 0.258, linen, false).rotation.x = -0.22;
  }

  function scatter(x: number, y: number, z: number, width: number, height: number, color: Surface, tilt: number) {
    const pillow = pad(sofa, x, y, z, width, height, 0.16, color, false);
    pillow.rotation.set(-0.17, tilt * 0.53, tilt);
    // The subtle welt wraps the pillow side on the same tilt as the upholstery.
    const edge = addMesh(pillow, cushionPiping(width * 0.92, height * 0.88, 0.002), color, 0, 0, 0.074, false);
    edge.rotation.x = Math.PI / 2;
  }
  scatter(-0.874, 0.697, 0.092, 0.384, 0.384, olive, -0.23);
  scatter(-0.68, 0.64, 0.183, 0.353, 0.249, sienna, 0.19);
  scatter(0.834, 0.702, 0.074, 0.411, 0.381, warmLinen, 0.17);
  scatter(0.572, 0.622, 0.168, 0.348, 0.252, olive, -0.12);
  const throwCloth = sienna.clone();
  throwCloth.side = THREE.DoubleSide;
  const throwMesh = addMesh(sofa, foldedThrow(), throwCloth, -0.713, -0.055, 0.591);
  throwMesh.rotation.y = -0.055;
  for (let i = 0; i < 24; i++) {
    const x = -0.936 + i * 0.019;
    spindle(sofa, [x, 0.121, 0.882], [x + (i % 3 - 1) * 0.003, 0.086 + i % 3 * 0.004, 0.89], 0.0025, sienna, 0.0015);
  }

  const coffee = group(room, -1.666, 0, 5.165, -0.085);
  contact(coffee, 0, 0, 1.47, 0.95, 0.023);
  addMesh(coffee, roundedSlab(1.31, 0.765, 0.051, 0.25), travertine, 0, 0.408, 0).rotation.x = -Math.PI / 2;
  const coffeePost = flutedProfile([[0, 0], [0.153, 0], [0.153, 0.40], [0.142, 0.411], [0, 0.411]], 26, 0.0061);
  for (const x of [-0.325, 0.325]) {
    const drum = addMesh(coffee, coffeePost, walnut, x, 0, 0);
    drum.scale.z = 1.21;
    const foot = cylinder(coffee, x, 0.031, 0, 0.149, 0.149, 0.014, bronze, 24);
    foot.scale.z = 1.21;
  }
  block(coffee, -0.261, 0.476, 0.074, 0.285, 0.028, 0.19, olive, 0.006).rotation.y = 0.17;
  block(coffee, -0.272, 0.498, 0.078, 0.239, 0.017, 0.157, ivory, 0.004).rotation.y = -0.13;
  const tray = cylinder(coffee, 0.273, 0.481, -0.044, 0.119, 0.098, 0.029, bronze);
  tray.scale.z = 0.77;
  ellipsoid(coffee, 0.267, 0.527, -0.031, 0.058, 0.046, 0.047, whiteCeramic);
  cylinder(coffee, 0.267, 0.557, -0.031, 0.024, 0.03, 0.034, whiteCeramic, 24);
  cylinder(coffee, 0.333, 0.509, -0.059, 0.019, 0.019, 0.041, ivory, 18);

  const console = group(room, -1.935, 0, 7.425, Math.PI);
  contact(console, 0, 0, 2.39, 0.95, 0.023);
  block(console, 0, 1.465, -0.294, 2.452, 2.74, 0.094, woodLeg, 0.004);
  for (let i = 0; i < 34; i++) {
    block(console, -1.19 + i * 0.0714, 1.431, -0.235, 0.035, 2.67, 0.026, walnut, 0.003, false);
  }
  block(console, 0, 0.323, -0.03, 2.342, 0.434, 0.411, walnut, 0.026);
  block(console, 0, 0.535, 0.00, 2.385, 0.037, 0.456, travertine, 0.008);
  block(console, 0, 0.112, -0.07, 2.105, 0.107, 0.32, bronze, 0.015);
  for (const x of [-0.752, 0, 0.752]) {
    block(console, x, 0.325, 0.189, 0.743, 0.389, 0.026, walnut, 0.012);
    block(console, x, 0.465, 0.212, 0.113, 0.01, 0.022, brass, 0.003);
  }
  const tv = soft('#241f1b', 0.27);
  const screen = new THREE.MeshPhysicalMaterial({
    color: '#242927', roughness: 0.25, metalness: 0.15, clearcoat: 0.8,
  });
  block(console, 0, 1.34, -0.143, 1.776, 1.026, 0.052, tv, 0.019);
  block(console, 0, 1.34, -0.111, 1.735, 0.982, 0.016, screen, 0.012);
  block(console, 0.003, 0.776, -0.079, 0.642, 0.043, 0.069, iron, 0.013);
  ellipsoid(console, 0.87, 0.641, 0.026, 0.089, 0.086, 0.079, whiteCeramic);
  cylinder(console, 0.87, 0.708, 0.026, 0.033, 0.043, 0.08, whiteCeramic);
  block(console, -0.881, 0.579, 0.036, 0.259, 0.035, 0.177, olive, 0.003).rotation.y = 0.12;

  const accentChair = group(room, -2.784, 0, 6.298, 2.12);
  contact(accentChair, 0, 0, 0.94, 0.94, 0.022);
  cylinder(accentChair, 0, 0.04, 0, 0.294, 0.294, 0.077, bronze);
  pad(accentChair, 0, 0.268, 0, 0.785, 0.42, 0.737, olive, false);
  pad(accentChair, 0.005, 0.447, 0.018, 0.658, 0.174, 0.623, olive);
  pad(accentChair, 0, 0.641, -0.265, 0.781, 0.505, 0.211, olive, false).rotation.x = -0.19;
  for (const side of [-1, 1]) pad(accentChair, side * 0.326, 0.495, -0.048, 0.196, 0.294, 0.621, olive, false).rotation.z = side * -0.15;
  pad(accentChair, -0.109, 0.587, -0.065, 0.304, 0.292, 0.153, warmLinen, false).rotation.z = -0.11;

  const sideboard = group(windowCorner, 6.07, 0, 0.247);
  contact(sideboard, 0, 0, 1.57, 0.65);
  block(sideboard, 0, 0.347, 0, 1.514, 0.467, 0.458, walnut, 0.026);
  block(sideboard, 0, 0.586, 0.022, 1.546, 0.032, 0.483, travertine, 0.006);
  for (const x of [-0.45, 0, 0.45]) {
    block(sideboard, x, 0.346, 0.227, 0.438, 0.404, 0.025, walnut, 0.014);
    block(sideboard, x, 0.475, 0.242, 0.066, 0.011, 0.022, brass, 0.003);
  }
  for (const x of [-0.624, 0.624]) {
    for (const z of [-0.15, 0.15]) {
      spindle(sideboard, [x, 0.01, z], [x - Math.sign(x) * 0.044, 0.133, z], 0.018, woodLeg, 0.029);
    }
  }
  block(sideboard, -0.306, 0.603, -0.042, 0.32, 0.041, 0.215, ivory, 0.009);
  block(sideboard, -0.306, 0.634, -0.038, 0.28, 0.023, 0.181, olive, 0.005).rotation.y = 0.12;
  cylinder(sideboard, 0.342, 0.628, -0.015, 0.135, 0.071, 0.087, greenCeramic);
  ellipsoid(sideboard, 0.494, 0.68, -0.072, 0.054, 0.091, 0.054, whiteCeramic);

  const side = group(room, -0.961, 0, 6.276);
  contact(side, 0, 0, 0.52, 0.55, 0.023);
  cylinder(side, 0, 0.53, 0, 0.211, 0.203, 0.041, travertine, 40);
  cylinder(side, 0, 0.26, 0, 0.072, 0.144, 0.524, walnut, 36);
  const floorLamp = group(room, -1.002, 0, 6.59);
  contact(floorLamp, 0, 0, 0.44, 0.41, 0.02);
  cylinder(floorLamp, 0, 0.031, 0, 0.158, 0.17, 0.051, travertine, 32);
  spindle(floorLamp, [0, 0.05, 0], [0, 1.594, 0], 0.018, brass, 0.0155);
  cylinder(floorLamp, 0, 1.513, 0, 0.181, 0.242, 0.314, warmLinen, 46);
  cylinder(floorLamp, 0, 1.355, 0, 0.217, 0.22, 0.009, lamp, 44);
  const readingGlow = new THREE.PointLight('#ffcc8e', 4, 1.55, 2);
  readingGlow.position.set(0, 1.32, 0);
  floorLamp.add(readingGlow);

  const diningX = 6.07;
  const diningZ = 4.64;
  const dining = group(room, diningX, 0, diningZ);
  contact(dining, 0, 0, 1.75, 2.38);
  const stoneSlab = addMesh(dining, roundedSlab(1.071, 2.23, 0.047, 0.44), travertine, 0, 0.713, 0);
  stoneSlab.rotation.x = -Math.PI / 2;
  addMesh(dining, roundedSlab(1.028, 2.17, 0.017, 0.414), bronze, 0, 0.702, 0).rotation.x = -Math.PI / 2;
  const pedestals = flutedProfile([
    [0, 0], [0.208, 0], [0.228, 0.028], [0.212, 0.16], [0.183, 0.443], [0.192, 0.693], [0, 0.704],
  ], 35, 0.010);
  for (const z of [-0.58, 0.58]) {
    const leg = addMesh(dining, pedestals, walnut, 0, 0, z);
    leg.scale.x = 1.17;
    const kick = cylinder(dining, 0, 0.019, z, 0.21, 0.21, 0.026, bronze, 42);
    kick.scale.x = 1.17;
  }
  const tableRunner = block(dining, 0, 0.769, 0, 0.337, 0.007, 1.653, olive, 0.005);
  tableRunner.rotation.y = -0.018;
  const tableSeatBack = curvedSeatBack();
  function placeChair(x: number, z: number, rotation: number) {
    const chair = group(dining, x, 0, z, rotation);
    contact(chair, 0, -0.001, 0.65, 0.66);
    block(chair, 0, 0.432, 0.019, 0.485, 0.067, 0.488, walnut, 0.028);
    pad(chair, 0, 0.485, 0.025, 0.466, 0.102, 0.462, linen);
    for (const sign of [-1, 1]) {
      spindle(chair, [sign * 0.235, 0.02, 0.237], [sign * 0.194, 0.428, 0.172], 0.018, walnut, 0.025);
      spindle(chair, [sign * 0.224, 0.021, -0.25], [sign * 0.193, 0.682, -0.193], 0.018, walnut, 0.026);
      cylinder(chair, sign * 0.235, 0.016, 0.237, 0.017, 0.017, 0.022, brass, 12);
      cylinder(chair, sign * 0.224, 0.016, -0.25, 0.017, 0.017, 0.022, brass, 12);
    }
    const backUpholstery = addMesh(chair, tableSeatBack, linen, 0, 0.867, -0.004);
    backUpholstery.rotation.x = Math.PI / 2;
    const trimPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.252, 0.858, -0.051),
      new THREE.Vector3(-0.172, 0.869, -0.197),
      new THREE.Vector3(0, 0.872, -0.215),
      new THREE.Vector3(0.172, 0.869, -0.197),
      new THREE.Vector3(0.252, 0.858, -0.05),
    ]);
    addMesh(chair, new THREE.TubeGeometry(trimPath, 27, 0.008, 7, false), walnut, 0, 0, 0);
  }

  for (const z of [-0.502, 0.507]) {
    placeChair(-0.906, z, Math.PI / 2 + 0.022);
    placeChair(0.906, z, -Math.PI / 2 - 0.022);
  }
  placeChair(0, -1.291, 0.04);
  placeChair(0, 1.298, Math.PI - 0.061);

  const ceramicVase = group(dining, -0.027, 0.762, -0.25);
  const vaseProfile = [
    [0, 0], [0.077, 0], [0.083, 0.018], [0.112, 0.074], [0.115, 0.139], [0.102, 0.202],
    [0.067, 0.248], [0.046, 0.262], [0.043, 0.295], [0.047, 0.306], [0.047, 0.313],
    [0.034, 0.313], [0.034, 0.237], [0.042, 0.216], [0, 0.212],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  addMesh(ceramicVase, new THREE.LatheGeometry(vaseProfile, 44), whiteCeramic, 0, 0, 0);
  const bowl = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.088, 0), new THREE.Vector2(0.12, 0.016),
    new THREE.Vector2(0.153, 0.053), new THREE.Vector2(0.155, 0.063), new THREE.Vector2(0.147, 0.06),
    new THREE.Vector2(0.12, 0.035), new THREE.Vector2(0.034, 0.014), new THREE.Vector2(0, 0.014),
  ], 36);
  addMesh(dining, bowl, greenCeramic, 0.047, 0.763, 0.365);
  const citrus = soft('#ac893e', 0.71);
  for (const [x, y, z, angle] of [[0.047, 0.828, 0.298, 0.42], [0.107, 0.826, 0.384, -0.12], [-0.012, 0.823, 0.408, 0.54]]) {
    ellipsoid(dining, x, y, z, 0.039, 0.041, 0.057, citrus).rotation.y = angle;
  }
  for (const [x, z, y] of [[0.105, 0.023, 0.91], [-0.087, 0.123, 0.945]]) {
    cylinder(dining, x, 0.798, z, 0.025, 0.043, 0.06, brass, 24);
    cylinder(dining, x, y - 0.071, z, 0.014, 0.015, (y - 0.804) * 1.45, ivory, 24);
  }

  const leafTextures = [soft('#788869', 0.77), soft('#547354', 0.72), soft('#809171', 0.75), soft('#3f6350', 0.74)];
  const branchWood = soft('#615c40');
  function branch(parent: THREE.Object3D, from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, size: number, seed: number, density: number) {
    const random = randomSequence(seed);
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    spindle(parent, from, to, size * 0.04, branchWood, size * 0.017);
    for (let i = 0; i < density; i++) {
      const t = 0.34 + i / density * 0.66;
      const side = i % 2 === 0 ? -1 : 1;
      const leafBase = start.clone().lerp(end, t);
      const leafEnd = leafBase.clone().add(new THREE.Vector3(
        side * size * (0.62 + random() * 0.75), size * (0.29 + random() * 0.31), size * (random() - 0.5) * 1.21,
      ));
      const center = leafBase.clone().lerp(leafEnd, 0.75);
      const green = leafTextures[Math.floor(random() * leafTextures.length)];
      const leaf = ellipsoid(parent, center.x, center.y, center.z, size * 0.37, size * (0.58 + random() * 0.24), size * 0.055, green, false);
      leaf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), leafEnd.sub(leafBase).normalize());
      leaf.rotateY(random() * 5);
    }
  }
  for (const [x, y, z, seed] of [[-0.176, 0.612, 0.047, 123], [0.151, 0.667, 0.032, 45], [-0.05, 0.736, -0.106, 89]]) {
    branch(ceramicVase, [0, 0.21, 0], [x, y, z], 0.067, seed, 7);
  }

  function plant(x: number, z: number, multiplier: number, parent = room) {
    const plantGroup = group(parent, x, 0, z);
    plantGroup.scale.setScalar(multiplier);
    contact(plantGroup, 0, 0, 0.85, 0.76);
    cylinder(plantGroup, 0, 0.234, 0, 0.232, 0.166, 0.462, warmLinen);
    cylinder(plantGroup, 0, 0.461, 0, 0.239, 0.239, 0.035, ivory);
    cylinder(plantGroup, 0, 0.483, 0, 0.224, 0.224, 0.012, dark);
    spindle(plantGroup, [0, 0.461, 0], [0.05, 1.72, -0.048], 0.025, branchWood, 0.009);
    for (const [index, position] of [
      [1, [0.43, 1.21, -0.19]], [2, [-0.39, 1.38, -0.12]], [3, [0.36, 1.53, 0.17]],
      [4, [-0.19, 1.83, 0.07]], [5, [0.20, 1.95, -0.141]], [6, [-0.23, 1.48, 0.24]],
    ] as const) {
      branch(plantGroup, [0.017, 0.82 + index * 0.11, -0.024], [...position], 0.125, 51 * index, 7);
    }
  }

  plant(-3.158, 5.47, 0.79);
  plant(6.925, 2.64, 1.01, windowCorner);

  // The dining light has one continuous chain of supports from ceiling to each shade.
  const chandelier = group(ceilingGroup, diningX, 0, diningZ);
  chandelier.name = 'Dining chandelier';
  block(chandelier, 0, 3.023, 0, 0.187, 0.039, 1.224, bronze, 0.014);
  block(chandelier, 0, 3.002, 0, 0.17, 0.021, 1.193, brass, 0.01);
  const ringHeight = 2.39;
  const ringWidth = 0.399;
  const ringLength = 0.849;
  const rimCurve = new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, index) => {
    const t = index * Math.PI / 24;
    return new THREE.Vector3(Math.cos(t) * ringWidth, ringHeight, Math.sin(t) * ringLength);
  }), true, 'centripetal');
  addMesh(chandelier, new THREE.TubeGeometry(rimCurve, 116, 0.015, 10, true), brass, 0, 0, 0);
  for (const side of [-1, 1]) {
    const anchor = side * 0.502;
    const crossZ = side * (ringLength - 0.039);
    cylinder(chandelier, 0, 2.98, anchor, 0.037, 0.036, 0.032, brass, 20);
    spindle(chandelier, [0, 2.969, anchor], [0, 2.421, anchor], 0.012, brass);
    cylinder(chandelier, 0, 2.42, anchor, 0.028, 0.03, 0.052, bronze, 20);
    const branches = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.408, anchor),
      new THREE.Vector3(0, 2.396, side * 0.66),
      new THREE.Vector3(0, ringHeight, crossZ),
      new THREE.Vector3(0, ringHeight, side * ringLength),
    ]);
    addMesh(chandelier, new THREE.TubeGeometry(branches, 24, 0.011, 10, false), brass, 0, 0, 0);
    ellipsoid(chandelier, 0, ringHeight, side * ringLength, 0.026, 0.024, 0.025, brass);
  }
  const opal = new THREE.MeshPhysicalMaterial({
    color: '#f5e6ce', emissive: '#eec083', emissiveIntensity: 0.34,
    roughness: 0.26, clearcoat: 0.79, clearcoatRoughness: 0.21,
  });
  const shade = flutedProfile([
    [0, 0], [0.038, 0], [0.055, 0.011], [0.065, 0.034], [0.069, 0.105],
    [0.064, 0.173], [0.053, 0.195], [0.041, 0.204], [0, 0.204],
  ], 26, 0.0048);
  const locations = [0.27, 0.79, 1.57, 2.35, 2.87, 3.41, 3.94, 4.71, 5.49, 6.01];
  for (const angle of locations) {
    const x = Math.cos(angle) * ringWidth;
    const z = Math.sin(angle) * ringLength;
    const top = 2.295;
    const foot = top - 0.201;
    ellipsoid(chandelier, x, ringHeight, z, 0.024, 0.019, 0.022, bronze);
    spindle(chandelier, [x, ringHeight + 0.003, z], [x, top + 0.013, z], 0.0095, brass);
    cylinder(chandelier, x, top + 0.009, z, 0.045, 0.052, 0.051, brass, 30);
    addMesh(chandelier, shade, opal, x, foot, z, false);
    cylinder(chandelier, x, foot + 0.006, z, 0.041, 0.039, 0.011, bronze, 26);
  }
  const diningLight = new THREE.SpotLight('#ffe2ba', 11.5, 4.45, Math.PI * 0.33, 0.76, 2);
  diningLight.position.set(0, 2.248, 0);
  diningLight.target.position.set(0, 0.728, 0.05);
  chandelier.add(diningLight, diningLight.target);

  const sky = new THREE.HemisphereLight('#e4eaf1', '#a18f7a', 0.89);
  room.add(sky);
  const sun = new THREE.DirectionalLight('#fae6ca', 2.65);
  sun.position.set(10.2, 3.71, 5.18);
  sun.target.position.set(0.28, 0.41, 3.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -7.25, right: 7.25, top: 6.75, bottom: -5.75, near: 0.35, far: 24,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.024;
  sun.shadow.bias = -0.00024;
  sun.shadow.radius = 3.35;
  room.add(sun, sun.target);
  const bounce = new THREE.DirectionalLight('#ecedf4', 0.62);
  bounce.position.set(-4.01, 4.0, 5.44);
  room.add(bounce);

  batchProps(room, [entryWall, ceilingGroup, windowCorner, cabinetCorner]);
  batchProps(entryWall);
  batchProps(ceilingGroup);
  batchProps(windowCorner);
  batchProps(cabinetCorner);
  return (useRightCorner: boolean) => {
    cabinetCorner.visible = useRightCorner;
    windowCorner.visible = !useRightCorner;
  };
}
