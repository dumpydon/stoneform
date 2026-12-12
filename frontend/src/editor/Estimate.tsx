import { Check, ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { measure, money, surfacePath, surfaces, type Preview, type Rate } from './types';

interface EstimateProps {
  priceBookLink: ReactNode;
  rates: Rate[];
  material: string;
  preview?: Preview;
  updating: boolean;
  onMaterial: (id: string) => void;
}

export function Estimate({ priceBookLink, rates, material, preview, updating, onMaterial }: EstimateProps) {
  const [showAll, setShowAll] = useState(false);
  const stones = rates.filter(rate => rate.group === 'material');
  const selected = stones.find(stone => stone.id === material);
  const families = ['Quartz', 'Granite', 'Marble', 'Quartzite', 'Soapstone', 'Sintered stone'];
  const short = families.flatMap(family => {
    const surface = selected?.family === family ? selected : stones.find(stone => stone.family === family);
    return surface ? [surface] : [];
  });
  return <aside className="estimate-column" aria-label="Material and price">
    <section className="estimate-hero" aria-live="polite" aria-busy={updating}>
      <div><span>Estimated total</span>{priceBookLink}</div>
      <strong>{preview?.total == null ? '—' : money(preview.total)}</strong>
      <small>{updating ? 'Updating estimate…' : 'USD · Before tax'}</small>
    </section>
    <section className="panel stone-panel">
      <h2>Countertop material</h2>
      <div className="stone-options" aria-label="Stone choices">
        {(showAll ? stones : short).map(stone => <button key={stone.id} aria-pressed={material === stone.id} className="stone-option" onClick={() => onMaterial(stone.id)}>
          <span className="stone-swatch" style={{ backgroundColor: surfaces[stone.id]?.color }}>
            <img src={surfacePath(stone.id)} alt="" />
            {material === stone.id && <span className="stone-check"><Check size={13} strokeWidth={3} /></span>}
          </span>
          <strong>{showAll ? stone.name : stone.family}</strong>
          <small>{showAll ? stone.family : stone.name}</small>
          <span className="stone-price">${measure(stone.rate)}/ft²</span>
        </button>)}
      </div>
      {stones.length > short.length && <button className="more-stones" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
        {showAll ? 'Show fewer materials' : 'See all ' + stones.length + ' finishes'} <ChevronDown size={14} className={showAll ? 'rotated' : ''} />
      </button>}
    </section>
    <section className="panel estimate-panel">
      <h2>Price breakdown</h2>
      <div className="quote-lines">
        {preview?.lines.map(line => <div className="quote-line" key={line.label}>
          <div><strong>{line.label}</strong><small>{measure(line.quantity)} {line.unit} {line.rate === 0 ? '· included' : '× ' + money(line.rate)}</small></div>
          <span>{line.amount === 0 ? 'Incl.' : money(line.amount)}</span>
        </div>)}
        {!preview?.lines.length && <p className="quote-tip">{preview?.findings.length ? 'Resolve the layout messages to see a total.' : 'Your price breakdown will appear here.'}</p>}
      </div>
    </section>
  </aside>;
}
