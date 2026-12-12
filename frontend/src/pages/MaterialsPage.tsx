import { useQuery } from '@tanstack/react-query';
import { Check, Plus, X, ZoomIn } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getRates } from '../api';
import { LayoutIcon } from '../editor/LayoutIcon';
import { layouts, measure, surfacePath, type Layout, type Rate } from '../editor/types';
import { Brand } from '../Brand';
import './materials.css';

const finishes = ['calacatta', 'noir', 'taj', 'sage', 'carrara', 'granite', 'ivory', 'sand', 'fog', 'salt'];
const descriptions: Record<string, string> = {
  calacatta: 'A warm white surface with broad, branching veins in soft gray and gold.',
  noir: 'A black ground crossed by fine white veins and crisp, angled lines.',
  taj: 'Cream and honey tones with translucent bands of pale quartz.',
  sage: 'Muted green with a soft charcoal cast and thin, winding veins.',
  carrara: 'Cool white marble with a delicate network of fine gray veins.',
  granite: 'A deep black surface with a subtle, fine-grained mineral pattern.',
  ivory: 'A creamy, near-solid white with a quiet, fine grain.',
  sand: 'Warm beige with gentle horizontal bands and a sandy texture.',
  fog: 'A soft ash gray with a fine, even pattern across the surface.',
  salt: 'Light granite with small flecks of charcoal, silver, and ivory.',
};

export function useMaterials() {
  const query = useQuery({ queryKey: ['price-book'], queryFn: getRates });
  const stones = query.data?.filter(rate => rate.group === 'material') ?? [];
  stones.sort((a, b) => finishes.indexOf(a.id) - finishes.indexOf(b.id));
  return { ...query, stones };
}

export function StudioFooter() {
  return <footer className="studio-footer">
    <div className="page-width footer-inner">
      <Brand />
      <nav aria-label="Footer navigation">
        <Link to="/materials">Stone library</Link>
        <Link to="/jobs">Saved quotes</Link>
        <Link to="/settings">Price book</Link>
      </nav>
    </div>
  </footer>;
}

export function MaterialGrid({ stones, onPick }: { stones: Rate[]; onPick: (stone: Rate) => void }) {
  return <div className="material-grid">
    {stones.map(stone => <button type="button" key={stone.id} className="material-tile" onClick={() => onPick(stone)}>
      <span className="material-image">
        <img loading="lazy" src={surfacePath(stone.id)} alt="" />
        <span className="material-magnifier"><ZoomIn size={19} /></span>
      </span>
      <span className="material-name">{stone.name}</span>
      <span className="material-spec">{stone.family} <span>${measure(stone.rate)} / sq ft</span></span>
    </button>)}
  </div>;
}

export function MaterialDialog({ stone, onClose }: { stone: Rate; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shape, setShape] = useState<Layout>('l');

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  return <dialog className="material-detail" ref={dialog} aria-labelledby="finish-title" onCancel={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="material-detail-body">
      <button type="button" aria-label="Close finish details" className="icon-button detail-close" onClick={onClose}><X size={19} /></button>
      <img className="detail-photo" src={surfacePath(stone.id)} alt={descriptions[stone.id]} />
      <div className="detail-panel">
        <p className="detail-family">{stone.family}</p>
        <h2 id="finish-title">{stone.name}</h2>
        <div className="detail-price">${measure(stone.rate)} <span>/ sq ft</span></div>
        <p className="detail-description">{descriptions[stone.id]}</p>
        <fieldset>
          <legend>Choose your layout</legend>
          <div className="material-layouts">
            {layouts.map(item => <button type="button" key={item.id} aria-pressed={shape === item.id} onClick={() => setShape(item.id)}>
              <LayoutIcon shape={item.id} />{item.name}
            </button>)}
          </div>
        </fieldset>
        <Link className="button primary full" to={'/jobs/new?shape=' + shape + '&material=' + stone.id}>
          <Plus size={17} /> Start with this stone
        </Link>
      </div>
    </div>
  </dialog>;
}

export function MaterialsPage() {
  const { stones, isPending, error, refetch } = useMaterials();
  const [family, setFamily] = useState('All');
  const [selected, setSelected] = useState<Rate | null>(null);
  const families = [...new Set(stones.map(stone => stone.family).filter((name): name is string => !!name))];
  const results = family === 'All' ? stones : stones.filter(stone => stone.family === family);

  return <>
    <main className="page-width subpage materials-page">
      <div className="subpage-heading">
        <div>
          <h1>Stone library</h1>
          <p>Choose a finish to see the grain up close and start a countertop plan.</p>
        </div>
      </div>
      {isPending && <p role="status">Loading finishes…</p>}
      {error && <p role="alert" className="notice error">The price book is unavailable. <button className="retry" onClick={() => void refetch()}>Try again</button></p>}
      {!isPending && !error && <>
        <div className="material-filters" role="group" aria-label="Filter by material">
          {['All', ...families].map(item => <button key={item} aria-pressed={family === item} onClick={() => setFamily(item)}>
            {family === item && <Check size={14} />} {item}
          </button>)}
        </div>
        <MaterialGrid stones={results} onPick={setSelected} />
        <p className="rate-note">Prices include standard fabrication. Customize rates in the <Link to="/settings">price book</Link>.</p>
      </>}
    </main>
    {selected && <MaterialDialog stone={selected} onClose={() => setSelected(null)} />}
    <StudioFooter />
  </>;
}
