import { Aperture, Armchair, Box, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, MapPin, Maximize, Minimize, Move, RotateCcw, ScanLine, Sofa, Utensils } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { money, type Design, type KitchenPlacement, type Preview } from '../editor/types';
import { buildKitchen } from './kitchen';
import { createShowroomScene, disposeMeshes, setOverhead } from './scene';
import { locateKitchen, placements, type KitchenLocation } from './placement';
import './showroom.css';

const presets = [
  { id: 'kitchen', label: 'At counter', icon: Aperture },
  { id: 'room', label: 'Room view', icon: Armchair },
  { id: 'living', label: 'Living area', icon: Sofa },
  { id: 'dining', label: 'Dining area', icon: Utensils },
  { id: 'above', label: 'Overhead', icon: ScanLine },
] as const;
type Viewpoint = typeof presets[number]['id'];

const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

type Studio = {
  scene: THREE.Scene;
  textures: ReturnType<typeof createShowroomScene>['textures'];
  kitchen?: THREE.Group;
  moveTo: (viewpoint: Viewpoint) => void;
  setLocation: (location: KitchenLocation) => void;
  dirty: () => void;
  hold: (code: string, down: boolean) => void;
};

interface Props {
  design: Design;
  preview: Preview;
  onPlacement: (placement: KitchenPlacement) => void;
}

export default function Showroom({ design, preview, onPlacement }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const studio = useRef<Studio | null>(null);
  const [viewpoint, setViewpoint] = useState<Viewpoint>('kitchen');
  const [error, setError] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isFullscreen = nativeFullscreen || expanded;
  const placement = design.placement ?? 'back-wall';

  useEffect(() => {
    const root = viewport.current;
    const sync = () => setNativeFullscreen(document.fullscreenElement === root);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setExpanded(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = viewport.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]');
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', trapFocus);
    return () => {
      window.removeEventListener('keydown', trapFocus);
      document.body.style.overflow = previousOverflow;
    };
  }, [expanded]);

  async function toggleFullscreen() {
    const root = viewport.current;
    if (!root) return;
    if (expanded) {
      setExpanded(false);
    } else if (document.fullscreenElement === root) {
      await document.exitFullscreen();
    } else {
      try {
        await root.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        setExpanded(true);
      }
    }
    mount.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const element = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setError(true);
      return;
    }
    const camera = new THREE.PerspectiveCamera(56, 1, .055, 60);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.55));
    let frame: number | null = null;
    let disposed = false;
    const loadingManager = new THREE.LoadingManager();
    loadingManager.onProgress = invalidate;
    const { scene, textures, setRightCorner, dispose } = createShowroomScene(renderer, loadingManager);
    const canvas = renderer.domElement;
    element.appendChild(canvas);
    const keys = new Set<string>();
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    let view: Viewpoint = 'kitchen';
    let dragging = false;
    let x = 0, y = 0;
    let kitchen = locateKitchen([], 'back-wall');
    const furniture = [
      { x: -3.23, y: 3.15, width: 2.5, depth: 1.35 },
      { x: -3.19, y: 4.28, width: .91, depth: .6 },
      { x: -2.30, y: 4.77, width: 1.28, depth: .8 },
      { x: -3.10, y: 7.28, width: 2.3, depth: .36 },
      { x: -3.16, y: 5.88, width: .83, depth: .87 },
      { x: 4.84, y: 3.06, width: 2.43, depth: 3.14 },
      { x: -1.2, y: 6.04, width: .46, depth: .73 },
      { x: -3.35, y: 5.22, width: .39, depth: .5 },
    ];
    const cornerFurniture = [
      { x: 5.28, y: .065, width: 1.62, depth: .535 },
      { x: 6.67, y: 2.38, width: .51, depth: .5 },
    ];
    const blocked = (px: number, pz: number) => {
      const obstacles = [...kitchen.footprints, ...furniture];
      if (kitchen.placement !== 'right-corner') obstacles.push(...cornerFurniture);
      return px < -3.24 || px > 7.12 || pz < .18 || pz > 7.55 ||
        obstacles.some(run => px > run.x - .16 && px < run.x + run.width + .16 && pz > run.y - .16 && pz < run.y + run.depth + .16);
    };
    function resize() {
      const width = element.clientWidth, height = element.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const vertical = view === 'room' ? 58 : view === 'above' ? 52 : view === 'dining' ? 56 : 47;
      const horizontal = view === 'room' ? 99 : view === 'above' ? 82 : view === 'kitchen' ? 75 : 72;
      const fit = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(horizontal) / 2) / camera.aspect));
      camera.fov = THREE.MathUtils.clamp(Math.max(vertical, fit), 40, 105);
      camera.updateProjectionMatrix();
      invalidate();
    }

    function moveTo(next: Viewpoint) {
      view = next;
      keys.clear();
      if (view === 'kitchen') {
        const width = kitchen.width || 2.75, depth = kitchen.depth || 1.98;
        const center = kitchen.x + width * .50;
        const z = Math.min(7.42, kitchen.z + Math.max(depth + 1.15, width * .76 + 1.45));
        const rightCorner = kitchen.placement === 'right-corner';
        const frontOffset = kitchen.placement === 'left-corner' ? 1.1 : .72;
        const preferred = rightCorner ? Math.min(4.55, center - 1.05) : center + frontOffset;
        const candidates = [
          [preferred, z], [center, z], [kitchen.x + width + .45, z],
          [rightCorner ? Math.min(4.55, kitchen.x - .35) : Math.max(.1, center + 1), Math.max(.8, kitchen.z + depth * .52)], [2.05, 7.39],
        ];
        const [eyeX, eyeZ] = candidates.find(([cx, cz]) => !blocked(cx, cz)) ?? [2.05, 7.39];
        camera.position.set(eyeX, 1.72, eyeZ);
        camera.lookAt(center, kitchen.placement === 'island' ? 1.22 : 1.30, kitchen.z + depth * .30);
      } else if (view === 'room') {
        camera.position.set(2.05, 1.76, 7.39);
        camera.lookAt(2.21, 1.25, 2.45);
      } else if (view === 'living') {
        camera.position.set(1.4, 1.68, 5.55);
        camera.lookAt(-1.92, 1.25, 5.45);
      } else if (view === 'dining') {
        camera.position.set(3.53, 1.82, 6.92);
        camera.lookAt(6.03, 1.65, 4.51);
      } else {
        camera.position.set(1.93, 11.8, 5.15);
        camera.lookAt(1.93, .06, 3.73);
      }
      euler.setFromQuaternion(camera.quaternion);
      setOverhead(scene, view === 'above');
      renderer.shadowMap.needsUpdate = true;
      resize();
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(element);
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (view === 'above') return;
      element.focus({ preventScroll: true });
      element.setPointerCapture(event.pointerId);
      dragging = true;
      x = event.clientX;
      y = event.clientY;
      element.dataset.dragging = 'true';
    };
    const motion = (event: PointerEvent) => {
      if (!dragging) return;
      euler.y -= (event.clientX - x) * .005;
      euler.x = THREE.MathUtils.clamp(euler.x - (event.clientY - y) * .005, -.92, .72);
      camera.quaternion.setFromEuler(euler);
      x = event.clientX;
      y = event.clientY;
      invalidate();
    };
    const end = () => { dragging = false; delete element.dataset.dragging; };
    const keydown = (event: KeyboardEvent) => {
      if (!movement.has(event.code) || view === 'above') return;
      event.preventDefault();
      keys.add(event.code);
      invalidate();
    };
    const keyup = (event: KeyboardEvent) => keys.delete(event.code);
    const clearKeys = () => keys.clear();
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', motion);
    element.addEventListener('lostpointercapture', end);
    element.addEventListener('pointerup', end);
    element.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    element.addEventListener('blur', clearKeys);
    window.addEventListener('blur', clearKeys);
    canvas.addEventListener('webglcontextlost', onLost);
    function onLost(event: Event) {
      event.preventDefault();
      disposed = true;
      if (frame !== null) window.cancelAnimationFrame(frame);
      setError(true);
    }

    const dir = new THREE.Vector3(), right = new THREE.Vector3(), delta = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let previous = 0;
    // The staged room is static. Paint only when a control or a completed image changes it.
    function invalidate() {
      if (!disposed && frame === null) frame = window.requestAnimationFrame(render);
    }
    function render(now: number) {
      frame = null;
      if (disposed) return;
      if (keys.size && view !== 'above') {
        const dt = Math.min(.05, (now - (previous || now)) / 1000);
        previous = now;
        const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
        const side = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
        camera.getWorldDirection(dir);
        dir.y = 0;
        dir.normalize();
        right.crossVectors(dir, up);
        delta.copy(dir).multiplyScalar(forward).addScaledVector(right, side).normalize().multiplyScalar(dt * 2);
        const px = camera.position.x, pz = camera.position.z;
        if (!blocked(px + delta.x, pz)) camera.position.x += delta.x;
        if (!blocked(camera.position.x, pz + delta.z)) camera.position.z += delta.z;
        invalidate();
      } else {
        previous = 0;
      }
      renderer.render(scene, camera);
    }

    studio.current = {
      scene, textures, moveTo,
      setLocation: next => {
        const changed = !kitchen.footprints.length || kitchen.placement !== next.placement;
        kitchen = next;
        setRightCorner(next.placement === 'right-corner');
        if ((changed && view === 'kitchen') || (view !== 'above' && blocked(camera.position.x, camera.position.z)))
          moveTo(view);
      },
      dirty: () => {
        renderer.shadowMap.needsUpdate = true;
        invalidate();
      },
      hold: (code, down) => {
        if (down) keys.add(code);
        else keys.delete(code);
        invalidate();
      },
    };
    moveTo('kitchen');
    element.focus({ preventScroll: true });
    return () => {
      disposed = true;
      if (frame !== null) window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', motion);
      element.removeEventListener('lostpointercapture', end);
      element.removeEventListener('pointerup', end);
      element.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      element.removeEventListener('blur', clearKeys);
      window.removeEventListener('blur', clearKeys);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.remove();
      dispose();
      renderer.dispose();
      studio.current = null;
    };
  }, []);

  useEffect(() => {
    const active = studio.current;
    if (!active) return;
    if (active.kitchen) {
      active.scene.remove(active.kitchen);
      disposeMeshes(active.kitchen, false);
    }
    const location = locateKitchen(preview.runs, placement);
    active.kitchen = buildKitchen(design, preview, active.textures, location);
    active.kitchen.position.set(location.x, 0, location.z);
    active.scene.add(active.kitchen);
    active.setLocation(location);
    active.dirty();
  }, [design, preview, placement]);

  const changeView = (next: Viewpoint) => {
    setViewpoint(next);
    studio.current?.moveTo(next);
    if (next !== 'above') mount.current?.focus({ preventScroll: true });
  };

  return <div
    ref={viewport}
    className={'showroom-viewport' + (error ? ' webgl-unavailable' : '') + (expanded ? ' is-expanded' : '')}
    role={isFullscreen ? 'dialog' : undefined}
    aria-modal={isFullscreen || undefined}
    aria-label={isFullscreen ? 'Full-screen kitchen showroom' : undefined}
  >
    <div className="showroom-canvas" ref={mount} tabIndex={0} aria-label="Interactive 3D kitchen. Use W A S D or arrow keys to move and drag to look around." />
    {error ? <div className="showroom-error" role="alert"><Box size={26} /><strong>3D graphics are unavailable in this browser.</strong><span>The countertop plan and estimate are available in 2D.</span></div> : <>
      <div className="showroom-tools">
        <div className="camera-controls" aria-label="Camera view">
          {presets.map(preset => <button key={preset.id} title={preset.label} aria-label={preset.label} aria-pressed={preset.id === viewpoint} onClick={() => changeView(preset.id)}>
            <preset.icon size={15} /> <span>{preset.label}</span>
          </button>)}
          <button aria-label="Reset camera" title="Reset camera" className="reset-camera" onClick={() => changeView(viewpoint)}><RotateCcw size={15} /></button>
        </div>
        <div className="showroom-tools-right">
          {isFullscreen && preview.total != null && <div className="expanded-estimate"><span>Estimated total</span><strong>{money(preview.total)}</strong></div>}
          <button type="button" className="fullscreen-button" onClick={() => { void toggleFullscreen(); }} aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}>
            {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />} <span>{isFullscreen ? 'Exit full screen' : 'Full screen'}</span>
          </button>
        </div>
      </div>
      <div className="showroom-footer">
        {viewpoint !== 'above' && <>
          <div className="camera-help"><Move size={14} /> Drag to look <span /> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys to move</div>
          <div className="touch-movement" aria-label="Touch movement">
            {([
              ['ArrowUp', 'Move forward', ChevronUp], ['ArrowLeft', 'Move left', ChevronLeft],
              ['ArrowDown', 'Move backward', ChevronDown], ['ArrowRight', 'Move right', ChevronRight],
            ] as const).map(([code, label, Icon]) => <button
              key={code} aria-label={label}
              onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); studio.current?.hold(code, true); }}
              onLostPointerCapture={() => studio.current?.hold(code, false)}
            ><Icon size={18} /></button>)}
          </div>
        </>}
        <div className="placement-controls" role="group" aria-label="Kitchen position">
          <div className="placement-label"><MapPin size={14} /> Kitchen position</div>
          <div className="placement-options">
            {placements.map(choice => <button type="button" key={choice.id} aria-pressed={placement === choice.id} title={choice.detail} onClick={() => { if (choice.id !== placement) onPlacement(choice.id); }}>{choice.title}</button>)}
          </div>
        </div>
      </div>
    </>}
  </div>;
}
