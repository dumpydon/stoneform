import { MoveDiagonal2, Spline } from 'lucide-react';
import { DimensionInput } from './DimensionInput';
import type { CornerDetail, Design, EdgeDetail, EdgeKind, Preview } from './types';

const edgePresets: { id: EdgeKind; label: string; path: string; inset?: boolean }[] = [
  { id: 'box', label: 'Square bump', path: 'M2 22h10V11h24v11h10' },
  { id: 'bow', label: 'Outward arc', path: 'M2 22h8 Q24 -2 38 22h8' },
  { id: 'chamfer', label: 'Clipped bump', path: 'M2 22h8l8-11h12l8 11h8' },
  { id: 'notch', label: 'Square notch', path: 'M2 12h10v11h24V12h10', inset: true },
  { id: 'inset-bow', label: 'Inward arc', path: 'M2 12h8q14 24 28 0h8', inset: true },
];

interface Props {
  design: Design;
  preview?: Preview;
  activeCorner: number | null;
  activeEdge: string | null;
  onSelectCorner: (index: number) => void;
  onSelectEdge: (id: string) => void;
  onCorner: (index: number, detail: CornerDetail | null) => void;
  onRoundAll: () => void;
  onEdge: (id: string, detail: EdgeDetail | null) => void;
}

export function ShapeTools({ design, preview, activeCorner, activeEdge, onSelectCorner, onSelectEdge, onCorner, onRoundAll, onEdge }: Props) {
  const corner = preview?.corners.find(item => item.index === activeCorner) ?? preview?.corners[0];
  const edge = preview?.edges.find(item => item.id === activeEdge) ?? preview?.edges.find(item => item.id === 'front');
  if (!preview || !corner || !edge) return <section className="editor-section"><p className="field-help">Enter valid measurements to shape the countertop.</p></section>;

  const treatment = design.cornerDetails[corner.index] ?? (design.corners.includes(corner.index) ? { kind: 'round' as const, size: 1.5 } : undefined);
  const shaping = design.edgeDetails[edge.id];
  function choose(kind: EdgeKind) {
    if (!edge) return;
    onEdge(edge.id, { kind, width: shaping?.width ?? Math.max(4, Math.min(24, Math.round(edge.inches - 3))),
      depth: shaping?.depth ?? Math.min(3, design.depth - 7), position: shaping?.position ?? 50 });
  }

  return <>
    <section className="editor-section">
      <h2>Radius &amp; clips <Spline size={16} /></h2>
      <label className="shape-target">
        <span>Corner to edit</span>
        <select value={corner.index} onChange={event => onSelectCorner(Number(event.target.value))}>
          {preview.corners.map(item => <option key={item.index} value={item.index}>{item.name}</option>)}
        </select>
      </label>
      <div className="shape-choice-row" aria-label="Corner type">
        <button aria-pressed={!treatment} onClick={() => onCorner(corner.index, null)}>Square</button>
        <button aria-pressed={treatment?.kind === 'round'} onClick={() => onCorner(corner.index, { kind: 'round', size: treatment?.size ?? 3 })}>Rounded</button>
        <button aria-pressed={treatment?.kind === 'clip'} onClick={() => onCorner(corner.index, { kind: 'clip', size: treatment?.size ?? 3 })}>Clipped</button>
      </div>
      {treatment && <>
        <DimensionInput title={treatment.kind === 'round' ? 'Corner radius' : 'Clip along each edge'} min={.5} max={24} value={treatment.size} onChange={size => onCorner(corner.index, { ...treatment, size })} />
        <div className="shape-choice-row radius-presets" aria-label="Corner size presets">
          {[1.5, 3, 6, 12].map(size => <button key={size} aria-pressed={treatment.size === size} onClick={() => onCorner(corner.index, { ...treatment, size })}>{size}″</button>)}
        </div>
      </>}
      <button className="shape-text-button" onClick={onRoundAll}>Round all outside corners to 3″</button>
    </section>
    <section className="editor-section">
      <h2>Bumps &amp; arcs <MoveDiagonal2 size={16} /></h2>
      <label className="shape-target">
        <span>Edge to edit</span>
        <select value={edge.id} onChange={event => onSelectEdge(event.target.value)}>
          {preview.edges.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <div className="edge-detail-grid" aria-label="Edge shaping presets">
        {edgePresets.filter(item => !edge.wall || item.inset).map(item => <button key={item.id} aria-pressed={shaping?.kind === item.id} onClick={() => choose(item.id)}>
          <svg viewBox="0 0 48 26" aria-hidden="true"><path d={item.path} /></svg>{item.label}
        </button>)}
      </div>
      {shaping && <>
        <div className="dimension-grid shape-depth">
          <DimensionInput title="Feature width" value={shaping.width} min={4} onChange={width => onEdge(edge.id, { ...shaping, width })} />
          <DimensionInput title={shaping.kind === 'notch' || shaping.kind === 'inset-bow' ? 'Inset' : 'Projection'} value={shaping.depth} min={.5} max={18} onChange={depth => onEdge(edge.id, { ...shaping, depth })} />
        </div>
        <label className="shape-position">Position on edge <output>{shaping.position}%</output>
          <input type="range" min={0} max={100} value={shaping.position} onChange={event => onEdge(edge.id, { ...shaping, position: Number(event.target.value) })} />
        </label>
        <button className="shape-text-button" onClick={() => onEdge(edge.id, null)}>Remove edge shape</button>
      </>}
    </section>
  </>;
}
