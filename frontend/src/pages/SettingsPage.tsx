import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Check, Save } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getRates, saveRates } from '../api';
import { type Rate, surfacePath } from '../editor/types';

const sections = [
  { key: 'material', title: 'Stone surfaces' },
  { key: 'edge', title: 'Edge profiles' },
  { key: 'corner', title: 'Corner work' },
  { key: 'detail', title: 'Curves and bump-outs' },
  { key: 'cutout', title: 'Cutouts' },
] as const;

export function SettingsPage() {
  const { data, isPending, error } = useQuery({ queryKey: ['price-book'], queryFn: getRates });
  const location = useLocation();
  const navigation = location.state as { from?: string; quoteView?: string } | null;
  const requested = navigation?.from;
  const back = requested?.startsWith('/jobs') ? requested : '/';
  return <main className="page-width subpage settings-page">
    <Link className="subtle-link" to={back} state={{ quoteView: navigation?.quoteView }}>{back === '/' ? 'Studio' : 'Back to quote'}</Link>
    <div className="subpage-heading">
      <div><h1>Price book</h1><p>Set the USD rates used by this studio’s estimates.{import.meta.env.MODE === 'hosted' && ' Rate changes apply to this browser.'}</p></div>
      <BookOpen className="settings-heading-icon" size={30} />
    </div>
    {isPending && <p role="status" className="muted">Loading rates…</p>}
    {error && <p className="notice error" role="alert">{error.message}</p>}
    {data && <PriceForm rates={data} />}
  </main>;
}

function PriceForm({ rates }: { rates: Rate[] }) {
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: saveRates,
    onSuccess: book => {
      client.setQueryData(['price-book'], book);
      void client.invalidateQueries({ queryKey: ['quote-preview'] });
      setChanges({});
      setSaved(true);
    },
  });
  const canSave = Object.values(changes).every(value => value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 10000);
  return <form className="settings-grid" onSubmit={event => {
    event.preventDefault();
    if (canSave) mutation.mutate(Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, Number(value)])));
  }}>
    <div className="rate-sections">
      {sections.map(section => <section className="rate-section panel" key={section.key}>
        <h2>{section.title}</h2>
        {rates.filter(rate => rate.group === section.key).map(rate => <label className="rate-row" key={rate.id}>
          {rate.family && <img alt="" src={surfacePath(rate.id)} className="rate-swath" loading="lazy" />}
          <span className="rate-name"><strong>{rate.name}</strong>{rate.family && <small>{rate.family}</small>}</span>
          <span className="price-input"><span>$</span><input aria-label={rate.name + ' rate'} type="number" min="0" max="10000" step="0.01" required disabled={mutation.isPending} value={changes[rate.id] ?? rate.rate} onChange={event => {
            setChanges(current => ({ ...current, [rate.id]: event.target.value }));
            setSaved(false);
          }} /></span>
          <span className="rate-unit">/ {rate.unit}</span>
        </label>)}
      </section>)}
    </div>
    <aside className="panel settings-summary">
      <h2>Rate changes</h2>
      <p>Saved estimates are recalculated using the current price book. Base material rates include standard fabrication.</p>
      <button className="button primary full" type="submit" disabled={!canSave || !Object.keys(changes).length || mutation.isPending}>
        <Save size={16} /> {mutation.isPending ? 'Saving…' : 'Save price book'}
      </button>
      {saved && <p role="status" className="success-line"><Check size={16} /> Rates saved</p>}
      {mutation.error && <p role="alert" className="notice error">{mutation.error.message}</p>}
      <a href="https://www.homedepot.com/services/c/cost-install-countertops/6228e49a9/" target="_blank" rel="noreferrer">U.S. countertop cost guide</a>
      <a href="https://www.topmastersllc.com/pricing" target="_blank" rel="noreferrer">Fabrication pricing example</a>
    </aside>
  </form>;
}
