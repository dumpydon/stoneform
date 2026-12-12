import { DraftingCompass, Move, Ruler } from 'lucide-react';
import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { positionedPhotoCuts } from '../slab/cutting';
import { fixtureFits, outlineBounds, svgOutline } from './geometry';
import { type Cutout, type Design, type Point, type Preview, measure, surfacePath } from './types';

interface Props {
  design: Design;
  preview?: Preview;
  selected: string | null;
  activeEdge: string | null;
  finishing: boolean;
  shaping: boolean;
  activeCorner: number | null;
  onSelect: (id: string) => void;
  onEdge: (id: string) => void;
  onMove: (cutout: Cutout) => void;
  onCorner: (index: number) => void;
}

interface Drag { id: string; offset: Point; original: Cutout; position: Point }

export function Plan({ design, preview, selected, activeEdge, finishing, shaping, activeCorner, onSelect, onEdge, onMove, onCorner }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const photoId = useId();
  const photoCuts = useMemo(() => preview ? positionedPhotoCuts(design, preview) : [], [design, preview]);
  const drag = useRef<Drag | null>(null);
  const [projection, setProjection] = useState<Cutout | null>(null);
  if (!preview?.outline.length) return <div className="plan-empty" role="status">
    <DraftingCompass size={34} />
    <strong>{preview ? 'Check the measurements' : 'Drawing your plan…'}</strong>
    {preview?.findings[0] && <span>{preview.findings[0].message}</span>}
  </div>;

  const bounds = outlineBounds(preview.outline);
  const width = preview.runs[0]?.width ?? design.width;
  const height = Math.max(...preview.runs.map(run => run.y + run.depth));
  const pad = Math.max(bounds.width, bounds.depth) * .16 + 8;
  const font = Math.max(bounds.width, bounds.depth) * .034 + .8;
  const path = svgOutline(preview.outline);
  const right = bounds.x + bounds.width + pad * .42;
  const left = bounds.x - pad * .46;

  function position(event: PointerEvent): Point {
    const element = svg.current!;
    const matrix = element.getScreenCTM();
    const view = matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : new DOMPoint();
    return { x: view.x, y: view.y };
  }

  function startDrag(event: PointerEvent<SVGGElement>, cutout: Cutout) {
    if (event.button !== 0) return;
    event.stopPropagation();
    onSelect(cutout.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    const cursor = position(event);
    drag.current = { id: cutout.id, original: cutout, offset: { x: cursor.x - cutout.x, y: cursor.y - cutout.y }, position: cutout };
  }

  function move(event: PointerEvent) {
    const active = drag.current;
    if (!active) return;
    const cursor = position(event);
    const snap = (value: number) => Math.round(value * 4) / 4;
    active.position = { x: snap(cursor.x - active.offset.x), y: snap(cursor.y - active.offset.y) };
    setProjection({ ...active.original, ...active.position });
  }

  function finish() {
    const active = drag.current;
    if (!active) return;
    drag.current = null;
    setProjection(null);
    if (active.position.x !== active.original.x || active.position.y !== active.original.y)
      onMove({ ...active.original, ...active.position });
  }

  return <div className="plan-viewport">
    <div className="plan-top-label">Dimensions in inches</div>
    <svg ref={svg} viewBox={[bounds.x - pad, bounds.y - pad, bounds.width + pad * 2, bounds.depth + pad * 2].join(' ')} className="counter-plan" role="img" aria-label={design.shape === 'rect' ? 'Straight countertop with dimensions' : (design.shape === 'l-right' ? 'Right L' : design.shape.toUpperCase()) + '-shaped countertop with dimensions'} onPointerMove={move} onPointerUp={finish} onPointerCancel={() => {
      drag.current = null;
      setProjection(null);
    }}>
      <defs>
        <clipPath id={photoId + 'surface'}><path d={path} /></clipPath>
        <linearGradient id={photoId + 'basin'} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#838a86" />
          <stop offset=".5" stopColor="#e1e2dd" />
          <stop offset="1" stopColor="#b5b8b1" />
        </linearGradient>
        {photoCuts.map(({ piece }) => <clipPath key={piece.id} id={photoId + piece.id}><path d={svgOutline(piece.outline)} /></clipPath>)}
      </defs>
      <Dimension dimension="width" a={0} b={width} at={bounds.y - pad * .43} from={0} font={font} text={measure(width) + '″'} />
      {(design.shape === 'l' || design.shape === 'u') && <Dimension dimension="left" vertical a={0} b={design.leftRun} at={left} from={0} font={font} text={measure(design.leftRun) + '″'} />}
      {(design.shape === 'l-right' || design.shape === 'u') && <Dimension dimension="right" vertical a={0} b={design.rightRun} at={right} from={width} font={font} text={measure(design.rightRun) + '″'} />}
      {(design.shape === 'rect' || design.shape === 'l') && <Dimension dimension="depth" vertical a={0} b={design.depth} at={right} from={width} font={font} text={measure(design.depth) + '″'} />}
      {design.shape === 'l-right' && <Dimension dimension="depth" vertical a={0} b={design.depth} at={left} from={0} font={font} text={measure(design.depth) + '″'} />}
      {design.shape === 'u' && <Dimension a={design.depth} b={width - design.depth} at={bounds.y + bounds.depth + pad * .37} from={height} font={font * .82} text={measure(width - design.depth * 2) + '″ opening'} />}

      {design.shape === 'u' && <Dimension dimension="depth" a={0} b={design.depth} at={design.leftRun + pad * .37} from={design.leftRun} font={font * .82} text={measure(design.depth) + '″'} />}

      <path d={path} className="plan-surface" fill="#eeebe4" />
      {!photoCuts.length && <image href={surfacePath(design.material)} x={bounds.x} y={bounds.y}
        width={bounds.width} height={bounds.depth} preserveAspectRatio="xMidYMid slice" clipPath={'url(#' + photoId + 'surface)'} />}
      {photoCuts.map(({ piece, transform: { cos, sin, dx, dy } }) => <g key={piece.id} clipPath={'url(#' + photoId + piece.id + ')'}>
        <image href={design.slab.photo ?? undefined} width={design.slab.width} height={design.slab.height} preserveAspectRatio="none"
          transform={'matrix(' + [cos, -sin, sin, cos, -cos * dx - sin * dy, sin * dx - cos * dy].join(' ') + ')'} />
      </g>)}
      <path d={path} className="slab-outline" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />

      {preview.edges.map(edge => {
        const track = svgOutline(edge.path, false);
        const detail = design.edgeDetails[edge.id];
        const className = edge.id === activeEdge ? 'active' : edge.profile === 'wall' ? 'wall' : edge.profile !== 'eased' || Boolean(detail) ? 'upgraded' : 'standard';
        const mid = edge.path[Math.floor(edge.path.length / 2)];
        return <g key={edge.id}>
          <path d={track} fill="none" className={'plan-edge ' + className} vectorEffect="non-scaling-stroke" />
          {(finishing || shaping) && <path d={track} fill="none" className="edge-hit" strokeWidth="14" vectorEffect="non-scaling-stroke" onClick={() => onEdge(edge.id)}>
            <title>{edge.name}</title>
          </path>}
          {shaping && detail && <text className="plan-label" x={mid.x} y={mid.y - font * .8} textAnchor="middle" fontSize={font * .8}>{measure(detail.width)} × {measure(detail.depth)}″</text>}
        </g>;
      })}

      {preview.corners.filter(corner => finishing && !corner.inside || shaping || corner.selected).map(corner => {
        const at = corner.position;
        const active = shaping && activeCorner === corner.index;
        return <g key={corner.index}>
          <circle cx={at.x} cy={at.y} r={font * .31} className={'plan-corner' + (corner.selected ? ' selected' : '') + (active ? ' active' : '')} strokeWidth="1.5" vectorEffect="non-scaling-stroke" onClick={finishing || shaping ? () => onCorner(corner.index) : undefined}>
            <title>{corner.name}{corner.selected ? ' · ' + corner.kind + ' ' + measure(corner.size) + '″' : ''}</title>
          </circle>
          {shaping && corner.selected && <text className="plan-label" x={at.x + font * .7} y={at.y - font * .7} fontSize={font * .76}>{corner.kind === 'round' ? 'R ' : 'Clip '}{measure(corner.size)}″</text>}
        </g>;
      })}

      {design.cutouts.map(cutout => {
        const current = projection?.id === cutout.id ? projection : cutout;
        const invalid = projection?.id === cutout.id ? !fixtureFits(current, preview.outline, design.cutouts) : preview.findings.some(finding => finding.cutoutId === cutout.id);
        return <g key={cutout.id} className={'drawing-fixture' + (selected === cutout.id ? ' selected' : '') + (invalid ? ' invalid' : '')} onPointerDown={event => startDrag(event, cutout)}>
          <g className={'plan-' + cutout.kind} transform={'translate(' + (current.x - current.width / 2) + ',' + (current.y - current.depth / 2) + ')'}>
            <rect className="fixture-fill" width={current.width} height={current.depth} rx={Math.min(current.width, current.depth) * .115} vectorEffect="non-scaling-stroke" strokeWidth="1.6" />
            {cutout.kind === 'sink' ? <>
              <rect x={current.width * .054} y={current.depth * .085} width={current.width * .892} height={current.depth * .83} rx={1.5}
                fill={'url(#' + photoId + 'basin)'} stroke="#727b76" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <circle cx={current.width * .5} cy={current.depth * .38} r={current.depth * .08} fill="#5c645e" stroke="#e0e4dd" strokeWidth=".45" />
              <circle cx={current.width * .5} cy={current.depth * .38} r={current.depth * .038} fill="#3b443e" />
            </> : [.27, .73].flatMap(x => [.28, .72].map(y =>
              <g key={x + '-' + y} transform={'translate(' + current.width * x + ' ' + current.depth * y + ')'}>
                <circle r={Math.min(current.width, current.depth) * .16} fill="#151a19" stroke="#858985" strokeWidth="1.1" vectorEffect="non-scaling-stroke" />
                <circle r={Math.min(current.width, current.depth) * .088} fill="#404743" stroke="#acafa8" strokeWidth=".8" vectorEffect="non-scaling-stroke" />
                {[0, 90, 180, 270].map(angle => <path key={angle} d={'M 0 ' + current.depth * .10 + ' v ' + current.depth * .08}
                  transform={'rotate(' + angle + ')'} stroke="#868e8a" strokeWidth=".45" />)}
              </g>
            ))}
            <title>{cutout.kind === 'sink' ? 'Sink cutout' : 'Cooktop cutout'}</title>
          </g>
        </g>;
      })}
    </svg>
    {(finishing || shaping || design.cutouts.length > 0) && <div className="plan-bottom-label">
      <Move size={14} /> {finishing || shaping ? 'Select an edge or corner' : 'Drag cutouts to position them'}
    </div>}
  </div>;
}

function Dimension({ dimension, a, b, at, from, font, text, vertical = false }: { dimension?: string; a: number; b: number; at: number; from: number; font: number; text: string; vertical?: boolean }) {
  const center = (a + b) / 2;
  const gap = Math.min(font * text.length * .29 + 2, (b - a) * .39);
  const tick = font * .41;
  const lines = [
    [a, from, a, at + Math.sign(at - from) * tick],
    [b, from, b, at + Math.sign(at - from) * tick],
    [a, at, center - gap, at],
    [center + gap, at, b, at],
    [a - tick, at + tick, a + tick, at - tick],
    [b - tick, at + tick, b + tick, at - tick],
  ];
  return <g transform={vertical ? 'matrix(0 1 1 0 0 0)' : undefined} className="dimension" data-measure={dimension} fontSize={font}>
    {lines.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} vectorEffect="non-scaling-stroke" />)}
    <text x="0" y="0" transform={'translate(' + center + ' ' + at + ')' + (vertical ? ' scale(1 -1)' : '')} textAnchor="middle" dominantBaseline="central">{text}</text>
  </g>;
}

export function PlanMetrics({ preview }: { preview?: Preview }) {
  return <div className="plan-metrics">
    <span><DraftingCompass size={16} /> <strong>{preview?.outline.length ? measure(preview.area) : '—'}</strong> sq ft of stone</span>
    <span><Ruler size={16} /> <strong>{preview?.outline.length ? measure(preview.exposedLength) : '—'}</strong> lin ft exposed edge</span>
  </div>;
}
