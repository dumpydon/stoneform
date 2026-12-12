import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pointInOutline, rectangle, ring } from '../editor/geometry';
import polygonClipping from 'polygon-clipping';
import { positionedPhotoCuts } from '../slab/cutting';
import { type Cutout, type Design, type Preview, surfacePath } from '../editor/types';
import { inch, type KitchenLocation } from './placement';
const top = .915;
const slabThickness = .037;
const lipBevel = .0015;
const slot = .024;

export interface KitchenTextures {
  loader: THREE.TextureLoader;
  oak: THREE.CanvasTexture;
  walnut: THREE.Texture;
  artwork: THREE.Texture;
  tile: THREE.CanvasTexture;
  stones: Map<string, THREE.Texture>;
}

export function createKitchenTextures(loader: THREE.TextureLoader): KitchenTextures {
  const draw = (paint: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    paint(canvas.getContext('2d')!);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  const oak = draw(ctx => {
    ctx.fillStyle = '#b59472';
    ctx.fillRect(0, 0, 256, 256);
    let state = 1023;
    const next = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 370; i++) {
      const x = next() * 256, delta = (next() - .5) * 6;
      ctx.strokeStyle = i % 3 ? 'rgba(57, 34, 19, 0.13)' : 'rgba(255, 232, 195, 0.19)';
      ctx.lineWidth = .25 + next() * .8;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + delta, 72, x - delta, 174, x + delta, 256);
      ctx.stroke();
    }
  });
  const tile = draw(ctx => {
    ctx.fillStyle = '#c0b9a9';
    ctx.fillRect(0, 0, 256, 256);
    const colors = ['#e4dccc', '#e8e1d3', '#ddd6c6', '#e6ded0', '#e4dccf'];
    for (let row = 0; row < 8; row++) {
      for (let column = -1; column < 4; column++) {
        const x = column * 64 + (row % 2 ? 32 : 0);
        ctx.fillStyle = colors[(column + 1 + row * 3) % colors.length];
        ctx.fillRect(x + 1, row * 32 + 1, 62, 30);
        ctx.fillStyle = 'rgba(255,255,255,.31)';
        ctx.fillRect(x + 2, row * 32 + 2, 60, 1);
      }
    }
  });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.repeat.set(4, 1.15);
  const walnut = loader.load('/art/penthouse-wood.webp');
  walnut.colorSpace = THREE.SRGBColorSpace;
  walnut.anisotropy = 6;
  const artwork = loader.load('/art/penthouse-art.webp');
  artwork.colorSpace = THREE.SRGBColorSpace;
  return { loader, oak, walnut, artwork, tile, stones: new Map() };
}

type Position = [number, number, number];
type Box = { at: Position; size: Position; angle: number };

function kitchenBuilder() {
  const group = new THREE.Group();
  group.name = 'Measured kitchen';
  const boxes = new Map<THREE.Material, Box[]>();
  const box = (material: THREE.Material, at: Position, size: Position, angle = 0) => {
    const items = boxes.get(material) ?? [];
    items.push({ at, size, angle });
    boxes.set(material, items);
  };
  function add(geometry: THREE.BufferGeometry, material: THREE.Material, at: Position, rotation?: Position) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function batch() {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const node = new THREE.Object3D();
    for (const [material, items] of boxes) {
      const mesh = new THREE.InstancedMesh(unitBox, material, items.length);
      items.forEach(({ at, size, angle }, index) => {
        node.position.set(...at);
        node.scale.set(...size);
        node.rotation.set(0, angle, 0);
        node.updateMatrix();
        mesh.setMatrixAt(index, node.matrix);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return { group, box, add, batch };
}

function roundedBoxPath(path: THREE.Path, x: number, y: number, w: number, h: number, radius: number) {
  const radiusSafe = Math.min(radius, w * .25, h * .25);
  const r = radiusSafe;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
  path.closePath();
}

function opening(fixture: Cutout, offset = 0) {
  const w = fixture.width * inch + offset * 2, d = fixture.depth * inch + offset * 2;
  const x = fixture.x * inch, z = fixture.y * inch;
  const hole = new THREE.Path();
  roundedBoxPath(hole, x - w / 2, -z - d / 2, w, d, fixture.kind === 'sink' ? .026 : .012);
  return hole;
}

export function buildKitchen(design: Design, preview: Preview, textures: KitchenTextures, location: KitchenLocation) {
  const { group, add, box, batch } = kitchenBuilder();
  const standard = (color: string, roughness: number, map?: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ color, roughness, map: map ?? null });
  const island = location.placement === 'island';
  const leftCorner = location.placement === 'left-corner';
  const rightCorner = location.placement === 'right-corner';
  const oak = standard('#fff3e4', .52, textures.walnut);
  const oakInset = standard('#d9baa0', .64, textures.walnut);
  const paint = standard('#ede5d7', .58);
  const panelFill = standard('#ddd1bf', .68);
  const shadow = standard('#4a372c', .84);
  const brushed = new THREE.MeshStandardMaterial({ color: '#b7bab6', metalness: .78, roughness: .32 });
  const stainlessDark = new THREE.MeshStandardMaterial({ color: '#606a68', metalness: .48, roughness: .48 });
  const bronze = new THREE.MeshStandardMaterial({ color: '#9d7952', metalness: .68, roughness: .34 });
  const iron = standard('#292a26', .58);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#202522', metalness: .23, roughness: .19, clearcoat: .61 });
  const backsplash = standard('#fbf5e7', .36, textures.tile);
  const cuttingWood = standard('#a67850', .69, textures.oak);
  const ceramic = standard('#c4c7a8', .32);
  const warmLight = new THREE.MeshBasicMaterial({ color: '#f3d9a8' });
  const workLights = [new THREE.PointLight('#ffdbac', 0, 1.8, 2), new THREE.PointLight('#ffe3b8', 0, 2.4, 2)];
  group.add(...workLights);

  const w = preview.runs[0].width * inch;
  const d = (preview.runs[0]?.depth ?? design.depth) * inch;
  const leftReturn = preview.runs.find(run => run.y > 0 && run.x === 0);
  const rightReturn = preview.runs.find(run => run.y > 0 && run.x > 0);
  const hasLeft = Boolean(leftReturn), hasRight = Boolean(rightReturn);
  const shaped = preview.corners.some(corner => corner.size > 2 || corner.kind === 'clip') || Object.keys(design.edgeDetails).length > 0;
  const profile = [ring(preview.outline)];
  const fixtures = design.cutouts.filter(fixture => !preview.findings.some(finding => finding.cutoutId === fixture.id));
  const cooktop = fixtures.find(fixture => fixture.kind === 'cooktop');
  const rearCooktop = cooktop && cooktop.y * inch < d ? cooktop : undefined;
  const rangeWidth = Math.min(.77, w * .37);
  const hoodCenter = THREE.MathUtils.clamp(rearCooktop ? rearCooktop.x * inch : w * .74, rangeWidth * .5, w - rangeWidth * .5);
  const toLeft = hasLeft ? d : 0;
  const toRight = w - (hasRight ? d : 0);
  const slabBottom = top - slabThickness;
  const chestTop = slabBottom - .18;

  for (const { x, y, width, depth } of preview.runs) {
    const rw = width * inch, rd = depth * inch;
    const cx = x * inch + rw / 2, cz = y * inch + rd / 2;
    if (!shaped) {
      box(shadow, [cx, .06, cz], [rw - .075, .12, rd - .08]);
      box(oak, [cx, (.12 + chestTop) / 2, cz], [Math.max(.05, rw - .11), chestTop - .12, Math.max(.05, rd - .106)]);
    } else {
      const envelope = rectangle({ x: x + 1.9, y: y + 1.9, width: width - 3.8, depth: depth - 3.8 });
      for (const [outside] of polygonClipping.intersection(profile, envelope)) {
        const cabinet = new THREE.Shape(outside.map(([xx, yy]) => new THREE.Vector2(xx * inch, -yy * inch)));
        add(new THREE.ExtrudeGeometry(cabinet, { depth: chestTop - .03, bevelEnabled: false }), oak, [0, .03, 0], [-Math.PI / 2, 0, 0]);
      }
    }
  }

  // Keep the cabinet below the cutouts open until the top rail.
  for (const edge of shaped ? [] : preview.edges) {
    const a = preview.outline[edge.from], b = preview.outline[edge.to];
    const length = Math.hypot(b.x - a.x, b.y - a.y) * inch;
    const dx = (b.x - a.x) * inch / length, dz = (b.y - a.y) * inch / length;
    box(oak, [
      (a.x + b.x) * inch / 2 - dz * .042, (slabBottom + chestTop) / 2,
      (a.y + b.y) * inch / 2 + dx * .042,
    ], [Math.max(.04, length - .04), slabBottom - chestTop, .017], -Math.atan2(dz, dx));
  }

  // Components use cabinet-local X for width and the local front as +Z.
  function runDoors(start: number, length: number, y: number, height: number, pivot: Position, angle: number, upper: boolean, singleFront = false) {
    if (length < .12) return;
    const panels = singleFront ? 1 : Math.max(1, Math.round(length / (upper ? .43 : .49)));
    const localBox = (material: THREE.Material, x: number, yy: number, depth: number, size: Position) => {
      const sin = Math.sin(angle), cos = Math.cos(angle);
      const bx = pivot[0] + x * cos + depth * sin, bz = pivot[2] - x * sin + depth * cos;
      if (shaped && !upper) {
        for (const side of [-1, 1]) {
          if (!pointInOutline((bx + side * size[0] / 2 * cos) / inch, (bz - side * size[0] / 2 * sin) / inch, preview.outline))
            return;
        }
      }
      box(material, [bx, yy, bz], size, angle);
    };
    const stiles = upper ? paint : oak;
    const inset = upper ? panelFill : oakInset;
    const p = length / panels;
    for (let index = 0; index < panels; index++) {
      const mid = start + p * (index + .5);
      const width = p - .008;
      const frame = Math.min(.046, width * .23);
      localBox(inset, mid, y, .008, [width, height, .017]);
      for (const sign of [-1, 1]) {
        localBox(stiles, mid + sign * (width - frame) / 2, y, .022, [frame, height, .017]);
        localBox(stiles, mid, y + sign * (height - frame) / 2, .022, [width - frame * 2, frame, .017]);
      }
      if (upper) {
        const pullX = mid + (index % 2 === 0 ? 1 : -1) * (width / 2 - frame / 2 - .004);
        localBox(bronze, pullX, y - height * .32, .043, [.009, .105, .012]);
        for (const sign of [-1, 1]) localBox(bronze, pullX, y - height * .32 + sign * .04, .032, [.014, .012, .024]);
      } else {
        const pullY = y + height * .33;
        localBox(bronze, mid, pullY, .047, [Math.min(.125, width * .66), .009, .012]);
        for (const sign of [-1, 1]) localBox(bronze, mid + sign * Math.min(.045, width * .26), pullY, .034, [.012, .012, .029]);
      }
    }
  }

  const front = d - .048;
  if (rearCooktop && hoodCenter - rangeWidth / 2 >= toLeft && hoodCenter + rangeWidth / 2 <= toRight) {
    const ovenX = hoodCenter;
    runDoors(toLeft, ovenX - rangeWidth / 2 - toLeft, .495, .70, [0, 0, front], 0, false);
    runDoors(ovenX + rangeWidth / 2, toRight - ovenX - rangeWidth / 2, .495, .70, [0, 0, front], 0, false);
    box(brushed, [ovenX, .499, front + .012], [rangeWidth - .006, .689, .052]);
    box(glass, [ovenX, .472, front + .042], [rangeWidth - .086, .47, .014]);
    box(stainlessDark, [ovenX, .734, front + .047], [rangeWidth - .033, .062, .019]);
    box(brushed, [ovenX, .653, front + .084], [rangeWidth * .79, .018, .027]);
    for (const dx of [-.23, -.12, .12, .23].map(v => v * rangeWidth)) {
      add(new THREE.CylinderGeometry(.016, .016, .015, 16), brushed, [ovenX + dx, .735, front + .066], [Math.PI * .5, 0, 0]);
    }
  } else runDoors(toLeft, toRight - toLeft, .495, .70, [0, 0, front], 0, false);
  if (hasLeft) {
    const returnLength = leftReturn!.depth * inch;
    runDoors(-d - returnLength, returnLength, .495, .70, [d - .048, 0, 0], Math.PI * .5, false);
  }
  if (hasRight) {
    runDoors(d, rightReturn!.depth * inch, .495, .70, [w - d + .048, 0, 0], -Math.PI * .5, false);
  }

  function finishedSide(edgeId: string) {
    const edge = preview.edges.find(item => item.id === edgeId);
    if (!edge) return;
    const a = preview.outline[edge.from], b = preview.outline[edge.to];
    const length = Math.hypot(b.x - a.x, b.y - a.y) * inch;
    const dx = (b.x - a.x) * inch / length, dz = (b.y - a.y) * inch / length;
    const insideX = (a.x + b.x) * inch / 2 - dz * .048;
    const insideZ = (a.y + b.y) * inch / 2 + dx * .048;
    runDoors(-length / 2 + .04, length - .08, .483, .685, [insideX, 0, insideZ], Math.PI - Math.atan2(dz, dx), false);
  }

  function ceilingVent(cx: number, cz: number, width: number, depth: number) {
    // Canopy, brushed-steel chimney, inset filters and task lighting.
    box(brushed, [cx, 3.024, cz], [.38, .042, .31]);
    box(brushed, [cx, 2.569, cz], [.233, .885, .207]);
    add(new RoundedBoxGeometry(width, .127, depth, 3, .02), brushed, [cx, 2.082, cz]);
    box(stainlessDark, [cx, 2.014, cz], [width * .80, .014, depth * .71]);
    for (const sign of [-1, 1]) box(warmLight, [cx + sign * width * .37, 2.003, cz], [.027, .006, depth * .70]);
    workLights[1].intensity = 1.8;
    workLights[1].position.set(cx, 1.997, cz);
  }

  if (island) {
    for (const side of ['back', 'left-wall', 'right-wall']) finishedSide(side);
    if (cooktop) {
      ceilingVent(cooktop.x * inch, cooktop.y * inch, Math.max(.44, cooktop.width * inch + .09), Math.max(.34, cooktop.depth * inch + .093));
    } else {
      // A freestanding prep island has matching hardwired pendants above it.
      const positions = w < 1.10 ? [w / 2] : [w * .27, w * .73];
      positions.forEach((cx, index) => {
        const cz = d * .54;
        add(new THREE.CylinderGeometry(.081, .081, .028, 24), bronze, [cx, 3.026, cz]);
        add(new THREE.CylinderGeometry(.008, .008, .625, 12), bronze, [cx, 2.699, cz]);
        add(new THREE.CylinderGeometry(.060, .106, .13, 28, 1, false), bronze, [cx, 2.333, cz]);
        add(new THREE.SphereGeometry(.077, 22, 12).scale(1, .46, 1), warmLight, [cx, 2.269, cz]);
        workLights[index].intensity = 1.7;
        workLights[index].position.set(cx, 2.212, cz);
      });
    }
  } else {
    add(new THREE.PlaneGeometry(w, .864), backsplash, [w / 2, top + .432, .012]);
    workLights[0].intensity = 1.75;
    workLights[0].position.set(w * .37, 1.72, .32);
    workLights[1].intensity = 1.65;
    workLights[1].position.set(hoodCenter, 1.70, .30);

    function upperRun(start: number, width: number) {
      if (width < .16) return;
      box(paint, [start + width / 2, 2.252, .165], [width - .004, 1.05, .31]);
      runDoors(start, width, 2.253, 1.025, [0, 0, .326], 0, true);
      box(panelFill, [start + width / 2, 2.801, .182], [width, .052, .349]);
      box(warmLight, [start + width / 2, 1.722, .225], [width * .92, .009, .018]);
    }

    if (!cooktop || rearCooktop) {
      const hoodGap = rangeWidth / 2 + .043;
      upperRun(0, hoodCenter - hoodGap);
      upperRun(hoodCenter + hoodGap, w - hoodCenter - hoodGap);
      const hood = new THREE.BoxGeometry(rangeWidth, .226, .431);
      const vertices = hood.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) {
        if (vertices.getY(i) > 0) vertices.setXYZ(i, vertices.getX(i) * .58, vertices.getY(i), vertices.getZ(i) * .69 - .053);
      }
      hood.computeVertexNormals();
      add(hood, brushed, [hoodCenter, 1.832, .229]);
      box(brushed, [hoodCenter, 2.375, .153], [rangeWidth * .51, .865, .267]);
      box(stainlessDark, [hoodCenter, 1.712, .235], [rangeWidth * .93, .012, .36]);
      for (const shift of [-.25, .25]) box(warmLight, [hoodCenter + rangeWidth * shift, 1.704, .351], [.078, .009, .050]);
    } else {
      upperRun(0, w);
      ceilingVent(cooktop.x * inch, cooktop.y * inch, Math.max(.4, cooktop.width * inch + .08), Math.max(.34, cooktop.depth * inch + .09));
    }

    const wallReturn = leftCorner ? leftReturn : rightCorner ? rightReturn : undefined;
    if (wallReturn) {
      const fromWall = (distance: number) => rightCorner ? w - distance : distance;
      const angle = rightCorner ? -Math.PI / 2 : Math.PI / 2;
      const reach = Math.min((wallReturn.y + wallReturn.depth) * inch, rightCorner ? 2.8 : 1.56);
      const span = reach - d;
      if (span > .12) {
        const mid = d + span / 2;
        add(new THREE.PlaneGeometry(span, .864), backsplash, [fromWall(.012), top + .432, mid], [0, angle, 0]);
        if (span > .23 && (cooktop == null || cooktop.y * inch > reach + .46 || rearCooktop)) {
          box(paint, [fromWall(.165), 2.252, mid], [.31, 1.05, span - .025]);
          runDoors((rightCorner ? d : -reach) + .017, span - .04, 2.252, 1.025, [fromWall(.326), 0, 0], angle, true);
          box(panelFill, [fromWall(.178), 2.801, mid], [.346, .052, span - .017]);
          box(warmLight, [fromWall(.225), 1.722, mid], [.018, .009, span * .9]);
        }
      }
    }
  }

  // Use whichever part of the back wall the current kitchen leaves open.
  const openSpans = island ? [[-2.8, 2.48]] : [[-3.2, location.x - .22], [location.x + w + .22, 4.96]];
  const free = openSpans.sort(([leftA, rightA], [leftB, rightB]) => (rightB - leftB) - (rightA - leftA))[0];
  const openWidth = free[1] - free[0];
  if (openWidth > 1.28) {
    const center = (free[0] + free[1]) / 2 - location.x;
    const wallZ = .005 - location.z;
    const frameWidth = Math.min(1.87, openWidth - .36);
    const frameHeight = Math.min(1.08, frameWidth * .72);
    const frameY = 1.86;
    const picture = new THREE.MeshStandardMaterial({ color: '#f6edda', map: textures.artwork, roughness: .88 });
    box(oak, [center, frameY, wallZ + .018], [frameWidth + .07, frameHeight + .067, .045]);
    box(paint, [center, frameY, wallZ + .042], [frameWidth + .028, frameHeight + .024, .008]);
    add(new THREE.PlaneGeometry(frameWidth, frameHeight), picture, [center, frameY, wallZ + .049]);
    // A shallow picture light reads as part of the installed millwork.
    box(bronze, [center, frameY + frameHeight / 2 + .139, wallZ + .023], [.137, .042, .041]);
    box(bronze, [center, frameY + frameHeight / 2 + .134, wallZ + .082], [frameWidth * .55, .027, .076]);
    box(warmLight, [center, frameY + frameHeight / 2 + .116, wallZ + .091], [frameWidth * .47, .008, .038]);
  }

  const photoCuts = positionedPhotoCuts(design, preview);
  const src = photoCuts.length ? design.slab.photo! : surfacePath(design.material);
  let pattern = textures.stones.get(src);
  if (!pattern) {
    pattern = textures.loader.load(src);
    pattern.colorSpace = THREE.SRGBColorSpace;
    if (!photoCuts.length) {
      pattern.wrapS = pattern.wrapT = THREE.MirroredRepeatWrapping;
      pattern.repeat.set(.85, .85);
    }
    pattern.anisotropy = 8;
    // Only one inventory-photo texture is needed per active design.
    for (const [url, old] of textures.stones) {
      if (url.startsWith('data:')) {
        old.dispose();
        textures.stones.delete(url);
      }
    }
    textures.stones.set(src, pattern);
  }
  const stone = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: pattern, roughness: .29, clearcoat: .24, clearcoatRoughness: .24, metalness: .025 });
  const shapeFor = (outline: typeof preview.outline) =>
    new THREE.Shape(outline.map(point => new THREE.Vector2(point.x * inch, -point.y * inch)));

  if (photoCuts.length) {
    for (const { piece, transform } of photoCuts) {
      const stock = shapeFor(piece.outline);
      stock.holes.push(...fixtures.filter(fixture => pointInOutline(fixture.x, fixture.y, piece.outline)).map(fixture => opening(fixture)));
      const surface = new THREE.ExtrudeGeometry(stock, { depth: slabThickness, bevelEnabled: false });
      const positions = surface.getAttribute('position');
      const uv = surface.getAttribute('uv');
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i) / inch, y = -positions.getY(i) / inch;
        const sx = x * transform.cos - y * transform.sin + transform.dx;
        const sy = x * transform.sin + y * transform.cos + transform.dy;
        uv.setXY(i, sx / design.slab.width, 1 - sy / design.slab.height);
      }
      add(surface, stone, [0, slabBottom, 0], [-Math.PI / 2, 0, 0]);
    }
  } else {
    const stonePath = shapeFor(preview.outline);
    stonePath.holes.push(...fixtures.map(fixture => opening(fixture)));
    add(new THREE.ExtrudeGeometry(stonePath, {
      depth: slabThickness - 2 * lipBevel, bevelEnabled: true, bevelSize: lipBevel,
      bevelThickness: lipBevel, bevelSegments: 2, curveSegments: 9,
    }), stone, [0, slabBottom + lipBevel, 0], [-Math.PI / 2, 0, 0]);
  }

  function roundedLocal(w: number, l: number, r: number) {
    const shape = new THREE.Shape();
    roundedBoxPath(shape, -w / 2, -l / 2, w, l, r);
    return shape;
  }
  for (const fixture of fixtures) {
    const cx = fixture.x * inch, cz = fixture.y * inch;
    const fw = fixture.width * inch, fd = fixture.depth * inch;
    if (fixture.kind === 'sink') {
      const well = roundedLocal(fw + .014, fd + .014, .027);
      const basin = new THREE.Path();
      roundedBoxPath(basin, -fw / 2 + .021, -fd / 2 + .021, fw - .042, fd - .042, .044);
      well.holes.push(new THREE.Path(basin.getPoints(12).reverse()));
      add(new THREE.ExtrudeGeometry(well, { depth: .142, bevelEnabled: false, curveSegments: 8 }), brushed, [cx, top - .164, cz], [-Math.PI / 2, 0, 0]);
      add(new THREE.ExtrudeGeometry(well, { depth: .009, bevelEnabled: false, curveSegments: 8 }), brushed, [cx, top - .021, cz], [-Math.PI / 2, 0, 0]);
      add(new RoundedBoxGeometry(fw - .031, .018, fd - .031, 2, .009), stainlessDark, [cx, top - .158, cz]);
      add(new THREE.CylinderGeometry(.037, .037, .007, 28), brushed, [cx, top - .144, cz - fd * .23]);
      add(new THREE.CylinderGeometry(.021, .021, .008, 20), iron, [cx, top - .139, cz - fd * .23]);
      const tapZ = cz - fd / 2 - .032;
      add(new THREE.CylinderGeometry(.028, .031, .011, 30), brushed, [cx, top + .006, tapZ]);
      const bend = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx, top + .01, tapZ), new THREE.Vector3(cx, top + .2, tapZ),
        new THREE.Vector3(cx, top + .29, tapZ + .04), new THREE.Vector3(cx, top + .27, tapZ + .165),
        new THREE.Vector3(cx, top + .214, tapZ + .211),
      ]);
      add(new THREE.TubeGeometry(bend, 30, .012, 10), brushed, [0, 0, 0]);
      box(brushed, [cx + .034, top + .054, tapZ], [.078, .012, .012]);
    } else {
      add(new RoundedBoxGeometry(fw + .018, .017, fd + .02, 2, .008), glass, [cx, top + .007, cz]);
      const burner = Math.min(fw * .151, fd * .183);
      for (const side of [-1, 1]) for (const row of [-1, 1]) {
        const bx = cx + side * fw * .235, bz = cz + row * fd * .197 - .025;
        add(new THREE.CylinderGeometry(burner * .79, burner * .85, .012, 22), brushed, [bx, top + .022, bz]);
        add(new THREE.CylinderGeometry(burner * .55, burner * .61, .011, 22), iron, [bx, top + .031, bz]);
        box(iron, [bx, top + .043, bz], [burner * 1.95, .017, .012], .785);
        box(iron, [bx, top + .043, bz], [burner * 1.95, .017, .012], -.785);
      }
      for (let index = 0; index < 4; index++) {
        add(new THREE.CylinderGeometry(.011, .014, .012, 14), brushed,
          [cx + (index - 1.5) * fw * .161, top + .021, cz + fd * .38]);
      }
    }
  }

  const propX = Math.min(w * .15, .38);
  const clearForProps = !island && propX > .09 && d >= .43 && !fixtures.some(fixture => Math.abs(fixture.x * inch - propX) < fixture.width * inch / 2 + .15 && fixture.y * inch < d + .11);
  if (clearForProps) {
    add(new RoundedBoxGeometry(.225, .292, .018, 2, .008), cuttingWood, [propX, top + .143, .088], [.17, 0, -.08]);
    add(new THREE.CylinderGeometry(.065, .045, .105, 28), ceramic, [propX + .17, top + .056, .146]);
    const utensils = new THREE.MeshStandardMaterial({ color: '#9a6e45', roughness: .68 });
    for (const shift of [-1, 0, 1]) {
      add(new THREE.CylinderGeometry(.006, .007, .17 + shift * .013, 12), utensils,
        [propX + .166 + shift * .019, top + .152, .146], [.095, 0, shift * .14]);
    }
  }
  // A small front return lip catches the ambient light on each worked edge.
  for (const edge of preview.edges) {
    if (!['bullnose', 'ogee'].includes(edge.profile) || edge.path.length < 2) continue;
    const points = edge.path.map(p => new THREE.Vector3(p.x * inch, top - slot, p.y * inch));
    const curve = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) curve.add(new THREE.LineCurve3(points[i - 1], points[i]));
    const tube = new THREE.TubeGeometry(curve, Math.max(2, points.length * 2), edge.profile === 'ogee' ? .004 : .006, 6, false);
    add(tube, stone, [0, 0, 0]);
  }
  batch();
  return group;
}
