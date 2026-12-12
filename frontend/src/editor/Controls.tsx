import { CircleHelp, Droplets, Flame, Ruler, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { LayoutIcon } from './LayoutIcon';
import { DimensionInput } from './DimensionInput';
import { ShapeTools } from './ShapeTools';
import { fixtureSizes, layouts, measure, money, type CornerDetail, type Cutout, type Design, type Edge, type EdgeDetail, type FixtureKind, type Layout, type Preview, type Rate } from './types';

export type DesignPanel = 'design' | 'finish' | 'shape';

export interface ControlsProps {
  design: Design;
  preview?: Preview;
  rates: Rate[];
  panel: DesignPanel;
  activeCorner: number | null;
  updating: boolean;
  activeEdge: string | null;
  selected: string | null;
  hint: string;
  onSection: (panel: DesignPanel) => void;
  onCornerTarget: (index: number) => void;
  onEdgeTarget: (id: string) => void;
  onShapeCorner: (index: number, detail: CornerDetail | null) => void;
  onRoundAll: () => void;
  onShapeEdge: (id: string, detail: EdgeDetail | null) => void;
  onLayout: (layout: Layout) => void;
  onDimension: (key: 'width' | 'depth' | 'leftRun' | 'rightRun', value: number) => void;
  onAdd: (kind: FixtureKind) => void;
  onFixture: (fixture: Cutout) => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onEdge: (edge: string, profile: string) => void;
  onCorner: (index: number) => void;
}

export function Controls(props: ControlsProps) {
  const { design, preview, rates, panel, updating, activeEdge, selected, hint, onSection, onLayout, onDimension, onAdd, onFixture, onSelect, onRemove, onEdge, onCorner } = props;
  return <aside className="panel designer-controls" aria-label="Countertop controls">
    <div className="panel-switch" aria-label="Design controls">
      <button aria-pressed={panel === 'design'} onClick={() => onSection('design')}>Design</button>
      <button aria-pressed={panel === 'shape'} onClick={() => onSection('shape')}>Shape tools</button>
      <button aria-pressed={panel === 'finish'} onClick={() => onSection('finish')}>Finishes</button>
    </div>
    {panel === 'design' ? <>
      <section className="editor-section">
        <h2>Layout</h2>
        <div className="mini-layouts" aria-label="Countertop shape">
          {layouts.map(layout => <button key={layout.id} className="mini-layout" aria-pressed={design.shape === layout.id} onClick={() => onLayout(layout.id)}>
            <LayoutIcon shape={layout.id} />{layout.name}
          </button>)}
        </div>
      </section>
      <section className="editor-section">
        <h2>Dimensions <span title="Enter overall outside measurements in inches"><Ruler size={15} /></span></h2>
        <div className="dimension-grid">
          <DimensionInput dimension="width" title={design.shape === 'rect' ? 'Width' : 'Back run'} value={design.width} onChange={n => onDimension('width', n)} min={18} />
          <DimensionInput dimension="depth" title="Counter depth" value={design.depth} onChange={n => onDimension('depth', n)} min={12} max={48} />
          {(design.shape === 'l' || design.shape === 'u') && <DimensionInput dimension="left" title="Left run" value={design.leftRun} onChange={n => onDimension('leftRun', n)} min={20} max={112} />}
          {(design.shape === 'l-right' || design.shape === 'u') && <DimensionInput dimension="right" title="Right run" value={design.rightRun} onChange={n => onDimension('rightRun', n)} min={20} max={112} />}
        </div>
      </section>
      <section className="editor-section fixtures">
        <h2>Cutouts</h2>
        <div className="add-fixture">
          <button className="button secondary" onClick={() => onAdd('sink')} disabled={updating || !preview?.outline.length || design.cutouts.length >= 4}><Droplets size={16} /> Add sink</button>
          <button className="button secondary" onClick={() => onAdd('cooktop')} disabled={updating || !preview?.outline.length || design.cutouts.length >= 4}><Flame size={16} /> Cooktop</button>
        </div>
        {hint && <p className="notice error" role="status">{hint}</p>}
        {design.cutouts.map(fixture => <div className="fixture-row" key={fixture.id}>
          <div className="fixture-row-top">
            <button className="fixture-select" aria-expanded={selected === fixture.id} onClick={() => onSelect(fixture.id)}>
              {fixture.kind === 'sink' ? <Droplets size={16} /> : <Flame size={16} />}
              {fixtureSizes[fixture.kind].name}
            </button>
            <button className="delete-fixture" onClick={() => onRemove(fixture.id)} aria-label={'Remove ' + fixtureSizes[fixture.kind].name}><Trash2 size={16} /></button>
          </div>
          {selected === fixture.id && <div className="dimension-grid fixture-inputs">
            <DimensionInput title="Cutout width" value={fixture.width} min={8} max={40} onChange={width => onFixture({ ...fixture, width })} />
            <DimensionInput title="Cutout depth" value={fixture.depth} min={8} max={30} onChange={depth => onFixture({ ...fixture, depth })} />
            <DimensionInput title="Center from left" min={-18} max={210} value={fixture.x} onChange={x => onFixture({ ...fixture, x })} />
            <DimensionInput title="Center from back" value={fixture.y} max={130} onChange={y => onFixture({ ...fixture, y })} />
          </div>}
        </div>)}
      </section>
    </> : panel === 'shape' ? <ShapeTools
      design={design} preview={preview} activeCorner={props.activeCorner} activeEdge={activeEdge}
      onSelectCorner={props.onCornerTarget} onSelectEdge={props.onEdgeTarget} onCorner={props.onShapeCorner}
      onRoundAll={props.onRoundAll} onEdge={props.onShapeEdge}
    /> : <>
      <section className="editor-section edges-control">
        <h2>Edge profiles</h2>
        <p className="field-help">Choose how each side of the countertop is finished.</p>
        {preview?.edges.map(edge => <EdgeControl edge={edge} rates={rates} active={edge.id === activeEdge} onEdge={onEdge} key={edge.id} />)}
      </section>
      <section className="editor-section">
        <h2>Rounded corners</h2>
        <p className="field-help">Choose any outside corner for a 1½″ radius.</p>
        <div className="corner-list">
          {preview?.corners.filter(corner => !corner.inside && !design.cornerDetails[corner.index]).map(corner => <label key={corner.index}>
            <input type="checkbox" checked={design.corners.includes(corner.index)} onChange={() => onCorner(corner.index)} /> {corner.name}
          </label>)}
        </div>
      </section>
    </>}
  </aside>;
}

function EdgeControl({ edge, rates, active, onEdge }: { edge: Edge; rates: Rate[]; active: boolean; onEdge: ControlsProps['onEdge'] }) {
  return <label className={'edge-control' + (active ? ' active' : '')}>
    <span>{edge.name}<small>{measure(edge.inches / 12)} lin ft</small></span>
    <select aria-label={edge.name + ' profile'} value={edge.profile} onChange={event => onEdge(edge.id, event.target.value)}>
      <option value="wall">Wall edge</option>
      {rates.filter(rate => rate.group === 'edge').map(rate => <option value={rate.id} key={rate.id}>{rate.name}{rate.rate > 0 ? ' +' + money(rate.rate) : ''}</option>)}
    </select>
  </label>;
}

export function EditorMessage({ children }: { children: ReactNode }) {
  return <p className="editor-message"><CircleHelp size={15} />{children}</p>;
}
