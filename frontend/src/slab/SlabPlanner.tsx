import { ImagePlus, RotateCcw, Scissors, WandSparkles } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { DimensionInput } from '../editor/DimensionInput';
import { areaOfRing, ring, svgOutline } from '../editor/geometry';
import { measure, surfacePath, type Design, type PlacedCut, type Point, type Preview, type SlabSettings } from '../editor/types';
import { cutLabel, cutPieces, layoutIssues, packCuts, positionCut, validSlab } from './cutting';
import './slab.css';

interface Props { design: Design; preview: Preview; onChange: (slab: Partial<SlabSettings>) => void }
interface Drag { initial: PlacedCut; offset: Point }

async function slabPhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error('Choose a JPEG, PNG, or WebP slab photo.');
  const picture = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1440 / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    let image = canvas.toDataURL('image/jpeg', .85);
    if (image.length > 900000) image = canvas.toDataURL('image/jpeg', .60);
    if (image.length > 900000) throw new Error('Choose a smaller slab photo.');
    return image;
  } finally {
    picture.close();
  }
}

export default function SlabPlanner({ design, preview, onChange }: Props) {
  const slab = design.slab;
  const [selected, setSelected] = useState('P1');
  const [activeSlab, setActiveSlab] = useState(0);
  const [ghost, setGhost] = useState<PlacedCut | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  const ready = preview.total != null && validSlab(slab);
  const pieces = useMemo(() => cutPieces(design, preview), [design, preview]);
  const auto = useMemo(() => ready && !slab.placements.length ? packCuts(pieces, slab) : [], [pieces, slab, ready]);
  const placements = slab.placements.length ? slab.placements : auto;
  const display = ghost ? placements.map(item => item.id === ghost.id ? ghost : item) : placements;
  const issues = layoutIssues(pieces, display, slab);
  const slabCount = Math.max(1, ...placements.filter(item => pieces.some(piece => piece.id === item.id)).map(item => item.slab + 1));
  const currentSlab = Math.min(activeSlab, slabCount - 1);
  const chosen = pieces.find(piece => piece.id === selected) ?? pieces[0];
  const current = placements.find(placement => placement.id === chosen?.id);
  const displayed = pieces.flatMap(piece => {
    const placement = display.find(item => item.id === piece.id && item.slab === currentSlab);
    if (!placement) return [];
    const shape = positionCut(piece, placement);
    return [{ piece, placement, shape, label: cutLabel(shape.outline, shape.bounds) }];
  });
  const usedArea = displayed.filter(item => !issues.has(item.piece.id)).reduce((sum, item) => sum + areaOfRing(ring(item.piece.outline)), 0);
  const utilization = slab.width && slab.height ? (100 * usedArea / (slab.width * slab.height)) : 0;
  const unplaced = pieces.filter(piece => !placements.some(item => item.id === piece.id));
  const width = Number.isFinite(slab.width) && slab.width > 20 ? slab.width : 124;
  const height = Number.isFinite(slab.height) && slab.height > 12 ? slab.height : 74;
  const pad = Math.max(width, height) * .095;
  const font = Math.max(width, height) * .028;

  function update(change: Partial<SlabSettings>) {
    onChange(change);
  }

  function place(item: PlacedCut) {
    update({ placements: [...placements.filter(row => row.id !== item.id), item] });
  }

  function coordinates(event: PointerEvent) {
    const transform = svg.current?.getScreenCTM()?.inverse();
    const point = transform ? new DOMPoint(event.clientX, event.clientY).matrixTransform(transform) : new DOMPoint();
    return { x: point.x, y: point.y };
  }

  function start(event: PointerEvent<SVGGElement>, initial: PlacedCut) {
    if (event.button !== 0) return;
    const pointer = coordinates(event);
    drag.current = { initial, offset: { x: pointer.x - initial.x, y: pointer.y - initial.y } };
    setSelected(initial.id);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    if (!drag.current) return;
    const point = coordinates(event), { initial, offset } = drag.current;
    const snap = (value: number) => Math.round(value * 8) / 8;
    setGhost({ ...initial, x: snap(point.x - offset.x), y: snap(point.y - offset.y) });
  }

  function finish(commit: boolean) {
    if (commit && ghost) place(ghost);
    drag.current = null;
    setGhost(null);
  }

  return <div className="slab-planner">
    <div className="stock-settings">
      <div className="stock-dimensions">
        <DimensionInput title="Slab width" value={slab.width} min={24} max={200} onChange={width => update({ width })} />
        <DimensionInput title="Slab height" value={slab.height} min={18} max={140} onChange={height => update({ height })} />
        <DimensionInput title="Edge trim" value={slab.trim} max={4} onChange={trim => update({ trim })} />
        <DimensionInput title="Saw kerf" value={slab.kerf} max={1} onChange={kerf => update({ kerf })} />
      </div>
      <div className="stock-actions">
        <label>Cut strategy <select value={slab.mode} onChange={event => { setActiveSlab(0); update({ mode: event.target.value === 'whole' ? 'whole' : 'runs', placements: [] }); }}>
          <option value="runs">Split into runs</option><option value="whole">Cut as one piece</option>
        </select></label>
        <button className="button secondary" onClick={() => file.current?.click()} disabled={photoBusy}><ImagePlus size={16} /> {photoBusy ? 'Loading…' : slab.photo ? 'Replace photo' : 'Slab photo'}</button>
        {slab.photo && <button className="button text" onClick={() => update({ photo: null })}>Remove photo</button>}
        <button className="button primary" disabled={!ready} onClick={() => { update({ placements: packCuts(pieces, slab) }); setActiveSlab(0); }}><WandSparkles size={16} /> Auto layout</button>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Slab inventory photo" hidden onChange={async event => {
          const input = event.currentTarget, photo = input.files?.[0];
          if (!photo) return;
          setPhotoError('');
          setPhotoBusy(true);
          try { update({ photo: await slabPhoto(photo) }); }
          catch (error) { setPhotoError(error instanceof Error ? error.message : 'This photo could not be opened.'); }
          finally { setPhotoBusy(false); input.value = ''; }
        }} />
      </div>
      {photoError && <p className="notice error" role="alert">{photoError}</p>}
    </div>
    {!ready ? <p className="notice error slab-status">Resolve the countertop measurements or stock dimensions to lay out slabs.</p> : <>
      <nav className="slab-tabs" aria-label="Stock slabs">
        {Array.from({ length: slabCount }, (_, index) => <button key={index} aria-pressed={index === currentSlab} onClick={() => setActiveSlab(index)}>Slab {index + 1}</button>)}
        <span>{measure(utilization)}% used on this slab</span>
      </nav>
      <div className="slab-canvas">
        <svg ref={svg} viewBox={[-pad,-pad,width + pad * 2,height + pad * 2].join(' ')} role="img" aria-label={'Cutting layout on slab ' + (currentSlab + 1)} onPointerMove={move} onPointerUp={() => finish(true)} onPointerCancel={() => finish(false)}>
          <rect x="0" y="0" width={width} height={height} rx=".5" fill="#ded3bd" />
          <image href={slab.photo || surfacePath(design.material)} x="0" y="0" width={width} height={height} preserveAspectRatio={slab.photo ? 'none' : 'xMidYMid slice'} />
          <rect x={slab.trim} y={slab.trim} width={width - 2 * slab.trim} height={height - 2 * slab.trim} className="slab-usable" vectorEffect="non-scaling-stroke" />
          <text x={width / 2} y={-pad * .37} textAnchor="middle" fontSize={font} className="slab-dim">{measure(width)}″</text>
          <text x={width + pad * .32} y={height / 2} fontSize={font} className="slab-dim">{measure(height)}″</text>
          {displayed.map(({ piece, placement, shape, label }) => <g key={piece.id} className="cut-piece" onPointerDown={event => start(event, placement)}>
            <path d={[svgOutline(shape.outline), ...shape.cutouts.map(points => svgOutline(points))].join(' ')} className={'piece-outline' + (chosen?.id === piece.id ? ' selected' : '') + (issues.has(piece.id) ? ' invalid' : '')} fillRule="evenodd" vectorEffect="non-scaling-stroke" />
            <text x={label.x} y={label.y} dominantBaseline="central" textAnchor="middle" fontSize={font * 1.1} className="piece-tag">{piece.id}</text>
            <title>{piece.id + ' · ' + piece.name}</title>
          </g>)}
        </svg>
      </div>
      <div className="cut-inspector">
        <div className="cut-list" aria-label="Cut pieces">
          {pieces.map(piece => <button key={piece.id} className="cut-choice" aria-pressed={chosen?.id === piece.id} onClick={() => {
            setSelected(piece.id);
            const placement = placements.find(item => item.id === piece.id);
            if (placement) setActiveSlab(placement.slab);
          }}><Scissors size={14} /><span>{piece.id} {piece.name}</span>{issues.has(piece.id) && <small>Check fit</small>}</button>)}
        </div>
        {current ? <div className="cut-position">
          <DimensionInput title="From left" value={current.x} min={-200} max={400} onChange={x => place({ ...current, x })} />
          <DimensionInput title="From top" value={current.y} min={-140} max={280} onChange={y => place({ ...current, y })} />
          <label className="dimension-field"><span>Rotation</span><span className="dimension-input"><input type="number" min={0} max={359} value={current.rotation} onChange={event => place({ ...current, rotation: ((Number(event.target.value) % 360) + 360) % 360 })} /><span>°</span></span></label>
          <button className="button secondary rotate-cut" onClick={() => place({ ...current, rotation: (current.rotation + 90) % 360 })}><RotateCcw size={15} /> 90°</button>
          <label>Move to slab <select value={current.slab} onChange={event => { const next = Number(event.target.value); place({ ...current, slab: next, x: slab.trim, y: slab.trim }); setActiveSlab(next); }}>
            {Array.from({ length: Math.min(8, slabCount + 1) }, (_, index) => <option key={index} value={index}>Slab {index + 1}</option>)}
          </select></label>
        </div> : chosen && <button className="button secondary" onClick={() => place({ id: chosen.id, slab: currentSlab, x: slab.trim, y: slab.trim, rotation: 0 })}>Place {chosen.id} on slab {currentSlab + 1}</button>}
      </div>
      {(unplaced.length > 0 || issues.size > 0) && <div className="slab-status notice error" role="status">
        {unplaced.length > 0 && <p>Unplaced pieces {unplaced.map(piece => piece.id).join(', ')}. Try a larger slab, split runs, or place a piece manually.</p>}
        {[...issues].map(([id, issue]) => <p key={id}>{id} · {issue}</p>)}
      </div>}
    </>}
  </div>;
}
