import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function roundedSlab(width: number, length: number, thickness: number, cornerRadius: number) {
  const x = width / 2;
  const y = length / 2;
  const radius = Math.min(x, y, cornerRadius);
  const shape = new THREE.Shape();
  shape.moveTo(-x + radius, -y);
  shape.lineTo(x - radius, -y);
  shape.quadraticCurveTo(x, -y, x, -y + radius);
  shape.lineTo(x, y - radius);
  shape.quadraticCurveTo(x, y, x - radius, y);
  shape.lineTo(-x + radius, y);
  shape.quadraticCurveTo(-x, y, -x, y - radius);
  shape.lineTo(-x, -y + radius);
  shape.quadraticCurveTo(-x, -y, -x + radius, -y);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, steps: 1, bevelEnabled: true, bevelSegments: 2,
    bevelThickness: 0.004, bevelSize: 0.004, curveSegments: 12,
  });
  const positions = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  // Sample the stone across the entire slab so the veins carry to every edge.
  for (let index = 0; index < positions.count; index++) {
    uv.setXY(index, (positions.getX(index) + x) / width, (positions.getY(index) + y) / length);
  }
  return geometry;
}

export function flutedProfile(points: [number, number][], flutes: number, depth: number) {
  const geometry = new THREE.LatheGeometry(points.map(([radius, height]) => new THREE.Vector2(radius, height)), flutes * 6);
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index);
    const z = position.getZ(index);
    const radius = Math.hypot(x, z);
    if (radius <= depth) continue;
    const angle = Math.atan2(z, x);
    const groove = Math.pow((1 + Math.cos(angle * flutes)) / 2, 1.7) * depth;
    const scale = (radius - groove) / radius;
    position.setXYZ(index, x * scale, position.getY(index), z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function cushionShape(wide: number, tall: number, deep: number) {
  const geometry = new RoundedBoxGeometry(wide, tall, deep, 4, Math.min(tall, wide, deep) * 0.43);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    const fullness = (1 - (x / (wide / 2)) ** 2) * (1 - (z / (deep / 2)) ** 2);
    const slightCrease = 0.003 * Math.sin(x * 11 + z * 17) * Math.cos(z * 6);
    positions.setXYZ(index, x, y + Math.sign(y) * (fullness * tall * 0.09 + slightCrease), z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function cushionPiping(wide: number, deep: number, tall: number) {
  const halfX = wide / 2;
  const halfZ = deep / 2;
  const radius = Math.min(halfX, halfZ, 0.055);
  const points = [
    [-halfX + radius, -halfZ], [halfX - radius, -halfZ],
    [halfX, -halfZ + radius], [halfX, halfZ - radius],
    [halfX - radius, halfZ], [-halfX + radius, halfZ],
    [-halfX, halfZ - radius], [-halfX, -halfZ + radius],
  ].map(([x, z]) => new THREE.Vector3(x, tall, z));
  // Centripetal interpolation is confined to the padded corner transitions.
  const outline = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (i % 2 === 0) outline.add(new THREE.LineCurve3(a, b));
    else outline.add(new THREE.QuadraticBezierCurve3(a, new THREE.Vector3(
      Math.abs(a.x) > Math.abs(b.x) ? a.x : b.x, tall, Math.abs(a.z) > Math.abs(b.z) ? a.z : b.z,
    ), b));
  }
  return new THREE.TubeGeometry(outline, 48, 0.0038, 6, true);
}

export function windowDrape(width: number, height: number, flipped: boolean) {
  const geometry = new THREE.PlaneGeometry(width, height, 88, 34);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index++) {
    const u = positions.getX(index) / width + 0.5;
    const v = positions.getY(index) / height + 0.5;
    const phase = u * Math.PI * 16.5 + v * 0.13 + Math.sin(v * 2.8) * 0.11;
    const pleat = Math.cos(phase) * 0.071 + Math.cos(phase * 2) * 0.014;
    const fullness = 1 + (1 - v) * 0.12;
    const sag = (1 - v) ** 5 * (0.012 - 0.013 * Math.cos(phase));
    const tail = Math.sin(u * Math.PI * 1.15) * 0.031 * (1 - v) ** 3;
    positions.setXYZ(index,
      (u - 0.5) * width * fullness + (flipped ? -1 : 1) * tail,
      (v - 0.5) * height + sag,
      pleat * (0.73 + 0.27 * Math.sin(v * Math.PI / 2)) + Math.sin(v * 2.24) * 0.027,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function curvedSeatBack() {
  const outline = new THREE.Shape();
  outline.moveTo(-0.265, -0.015);
  outline.bezierCurveTo(-0.25, -0.174, -0.163, -0.227, 0, -0.227);
  outline.bezierCurveTo(0.163, -0.227, 0.25, -0.174, 0.265, -0.015);
  outline.lineTo(0.219, -0.008);
  outline.bezierCurveTo(0.204, -0.132, 0.127, -0.177, 0, -0.177);
  outline.bezierCurveTo(-0.127, -0.177, -0.204, -0.132, -0.219, -0.008);
  outline.closePath();
  return new THREE.ExtrudeGeometry(outline, {
    depth: 0.18, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.013, bevelSegments: 2, curveSegments: 14,
  });
}

export function foldedThrow() {
  const geometry = new THREE.PlaneGeometry(0.49, 0.82, 24, 38);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const t = positions.getY(index) / 0.82 + 0.5;
    const fold = Math.cos(x * 74 + t * 1.9) * 0.009 + Math.sin(x * 37 - t) * 0.009;
    const turn = Math.max(0, t - 0.39);
    const z = t * 0.66 - 0.21 - turn * turn * 0.45;
    const height = 0.59 - turn * turn * 1.19 + fold;
    positions.setXYZ(index, x * (1 - t * 0.06), height, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}
