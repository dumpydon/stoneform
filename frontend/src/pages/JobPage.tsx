import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Box, Check, DraftingCompass, PencilLine, Scan, Save, SlidersHorizontal } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { createJob, getJob, getPreview, getRates, updateJob } from '../api';
import { Controls, EditorMessage, type DesignPanel } from '../editor/Controls';
import { Estimate } from '../editor/Estimate';
import { suggestFixture } from '../editor/geometry';
import { Plan, PlanMetrics } from '../editor/Plan';
import { legacyMaterial, newDesign, normalizeDesign, previewKey, surfaces, type CornerDetail, type Cutout, type Design, type EdgeDetail, type FixtureKind, type Layout, type SlabSettings } from '../editor/types';
import { PrintQuoteButton } from '../print/PrintQuoteButton';
import './editor.css';

const Showroom = lazy(() => import('../showroom/Showroom'));
const SlabPlanner = lazy(() => import('../slab/SlabPlanner'));
type Draft = { name: string; design: Design };
type View = 'plan' | 'slab' | 'showroom';

function writeDraft(key: string, draft: Draft | null) {
  try {
    if (draft) window.sessionStorage.setItem(key, JSON.stringify(draft));
    else window.sessionStorage.removeItem(key);
  } catch { /* The editor still works if browser storage is disabled. */ }
}

function readDraft(key: string, fallback: Draft): Draft {
  try {
    const value = window.sessionStorage.getItem(key) ?? window.sessionStorage.getItem(key.replace(/^stoneform:/, "counterform:"));
    if (value) {
      const draft = JSON.parse(value) as Draft;
      return { ...draft, design: normalizeDesign(draft.design) };
    }
  } catch { /* Use the initial design if the stored draft cannot be loaded. */ }
  return fallback;
}

const jobKey = (id: number) => 'stoneform:job:' + id;

export default function JobPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const jobId = Number(id);
  const valid = Number.isSafeInteger(jobId) && jobId > 0;
  const job = useQuery({ queryKey: ['job', jobId], queryFn: () => getJob(jobId), enabled: valid });
  const requested = params.get('shape');
  const sample = params.get('sample') === '1';
  const shape: Layout = !sample && (requested === 'rect' || requested === 'l-right' || requested === 'u') ? requested : 'l';
  if (!id) {
    const chosen = params.get('material');
    const material = chosen && Object.hasOwn(surfaces, chosen) ? chosen : undefined;
    const key = 'stoneform:new:' + (sample ? 'sample' : shape) + (material ? ':' + material : '');
    return <QuoteEditor key={key} draftKey={key} initial={{ name: sample ? 'Sample kitchen' : 'Kitchen countertop', design: newDesign(shape, material, sample) }} />;
  }
  if (!valid || job.error) return <main className="page-width subpage">
    <p className="notice error" role="alert">{!valid ? 'This quote could not be found.' : job.error?.message}</p>
    <Link to="/jobs" className="subtle-link" style={{ marginTop: 12 }}>Back to saved quotes</Link>
  </main>;
  if (!job.data) return <main className="page-width subpage" role="status">Opening quote…</main>;
  const key = jobKey(jobId);
  return <QuoteEditor key={key} draftKey={key} id={jobId} createdDate={job.data.createdDate} initial={{
    name: job.data.customerName, design: job.data.design ? normalizeDesign(job.data.design) : newDesign('l', legacyMaterial(job.data.material)),
  }} saved={Boolean(job.data.design)} />;
}

function QuoteEditor({ draftKey, initial, id, createdDate, saved }: { draftKey: string; initial: Draft; id?: number; createdDate?: string; saved?: boolean }) {
  const [draft, setDraft] = useState(() => readDraft(draftKey, initial));
  const [requestDesign, setRequestDesign] = useState(draft.design);
  const location = useLocation();
  const initialView = (location.state as { quoteView?: View } | null)?.quoteView;
  const [view, setView] = useState<View>(initialView === 'showroom' || initialView === 'slab' ? initialView : 'plan');
  const [panel, setPanel] = useState<DesignPanel>('design');
  const [activeCorner, setActiveCorner] = useState<number | null>(null);
  const [activeEdge, setActiveEdge] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hint, setHint] = useState('');
  const [savedSignature, setSavedSignature] = useState(saved ? JSON.stringify(initial) : '');
  const design = draft.design;
  // Staging the kitchen changes the saved view, while the measured design drives pricing.
  const hasPricingChanges = JSON.stringify({ ...requestDesign, placement: undefined, slab: undefined }) !==
    JSON.stringify({ ...design, placement: undefined, slab: undefined });
  const draftRef = useRef(draft);
  const client = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    draftRef.current = draft;
    writeDraft(draftKey, draft);
  }, [draft, draftKey]);
  useEffect(() => {
    if (!hasPricingChanges) return;
    const timer = window.setTimeout(() => setRequestDesign(design), 100);
    return () => window.clearTimeout(timer);
  }, [hasPricingChanges, design]);
  const rates = useQuery({ queryKey: ['price-book'], queryFn: getRates });
  const quote = useQuery({
    queryKey: previewKey(requestDesign), queryFn: ({ signal }) => getPreview(requestDesign, signal),
    placeholderData: keepPreviousData,
  });
  const preview = quote.data;
  const updating = hasPricingChanges || quote.isPending || quote.isPlaceholderData || quote.isFetching;
  const dirty = savedSignature !== JSON.stringify(draft);
  const errors = updating ? [] : (preview?.findings ?? []);
  const rateItems = rates.data ?? [];
  const save = useMutation({
    mutationFn: (submitted: Draft) => {
      const payload = {
        customerName: submitted.name.trim(),
        material: rateItems.find(rate => rate.id === submitted.design.material)?.name ?? submitted.design.material,
        design: submitted.design,
      };
      return id ? updateJob(id, payload) : createJob(payload);
    },
    onSuccess: (job, submitted) => {
      const savedDraft = { name: job.customerName, design: job.design ?? submitted.design };
      const currentDraft = JSON.stringify(draftRef.current) === JSON.stringify(submitted) ? savedDraft : draftRef.current;
      setDraft(currentDraft);
      setSavedSignature(JSON.stringify(savedDraft));
      client.setQueryData(['job', job.id], job);
      void client.invalidateQueries({ queryKey: ['jobs'] });
      if (!id) {
        writeDraft(draftKey, null);
        writeDraft(jobKey(job.id), currentDraft);
        navigate('/jobs/' + job.id, { replace: true });
      }
    },
  });

  function changeDesign(update: Partial<Design>) {
    setDraft(current => ({ ...current, design: { ...current.design, ...update } }));
    setHint('');
  }

  function changeLayout(layout: Layout) {
    if (design.shape === layout) return;
    const defaults = newDesign(layout);
    const depth = design.depth >= 12 && design.depth <= 48 ? design.depth : defaults.depth;
    const minimum = layout === 'u' ? depth * 2 + 24 : depth + 8;
    const leftRun = design.shape === 'l-right' && layout === 'l' ? design.rightRun : design.leftRun;
    const rightRun = design.shape === 'l' && layout === 'l-right' ? design.leftRun : design.rightRun;
    changeDesign({
      shape: layout, depth,
      width: Math.max(layout === 'rect' ? 18 : minimum, design.width <= 192 ? design.width : defaults.width),
      leftRun: Math.max(depth + 8, leftRun <= 112 ? leftRun : defaults.leftRun),
      rightRun: Math.max(depth + 8, rightRun <= 112 ? rightRun : defaults.rightRun),
      edges: {}, corners: [], cornerDetails: {}, edgeDetails: {}, slab: { ...design.slab, placements: [] },
    });
    setActiveEdge(null);
    setActiveCorner(null);
  }

  function updateFixture(fixture: Cutout) {
    changeDesign({ cutouts: design.cutouts.map(item => item.id === fixture.id ? fixture : item) });
  }

  function addFixture(kind: FixtureKind) {
    if (!preview || updating) return;
    const fixture = suggestFixture(kind, preview.runs, preview.outline, design.cutouts);
    if (!fixture) {
      setHint('This layout has no room for the standard cutout. Adjust the dimensions or move an existing cutout.');
      return;
    }
    changeDesign({ cutouts: [...design.cutouts, fixture] });
    setSelected(fixture.id);
  }

  function toggleCorner(index: number) {
    changeDesign({ corners: design.corners.includes(index) ? design.corners.filter(value => value !== index) : [...design.corners, index] });
  }

  function setCorner(index: number, detail: CornerDetail | null) {
    const cornerDetails = { ...design.cornerDetails };
    if (detail) cornerDetails[index] = detail;
    else delete cornerDetails[index];
    setActiveCorner(index);
    changeDesign({ cornerDetails, corners: design.corners.filter(value => value !== index) });
  }

  function setEdgeShape(id: string, detail: EdgeDetail | null) {
    const edgeDetails = { ...design.edgeDetails };
    if (detail) edgeDetails[id] = detail;
    else delete edgeDetails[id];
    setActiveEdge(id);
    changeDesign({ edgeDetails });
  }

  function updateSlab(change: Partial<SlabSettings>) {
    setDraft(current => ({ ...current, design: { ...current.design, slab: { ...current.design.slab, ...change } } }));
  }

  function roundOutsideCorners() {
    if (!preview) return;
    const cornerDetails: Record<number, CornerDetail> = { ...design.cornerDetails };
    for (const corner of preview.corners.filter(corner => !corner.inside)) cornerDetails[corner.index] = { kind: 'round', size: 3 };
    changeDesign({ corners: [], cornerDetails });
  }

  const stageTitle = view === 'slab' ? 'Slab cutting layout' : view === 'showroom' ? 'Kitchen showroom' : 'Countertop plan';

  return <main className="editor page-width">
    <div className="editor-header">
      <div className="editor-title">
        <label>
          <span className="quote-status">{!dirty && id ? <><Check size={13} /> Saved quote</> : 'Quote draft'}</span>
          <span className="name-entry">
            <input aria-label="Quote name" value={draft.name} maxLength={80} placeholder="Quote name" onChange={event => setDraft({ ...draft, name: event.target.value })} />
            <PencilLine size={16} />
          </span>
        </label>
      </div>
      <div className="view-switch" aria-label="Drawing view">
        <button aria-pressed={view === 'plan'} onClick={() => setView('plan')}><DraftingCompass size={17} /> 2D plan</button>
        <button aria-pressed={view === 'slab'} onClick={() => setView('slab')}><Scan size={17} /> Slab layout</button>
        <button aria-pressed={view === 'showroom'} onClick={() => setView('showroom')}><Box size={17} /> <span>3D showroom</span></button>
      </div>
      <div className="editor-actions">
        <PrintQuoteButton
          disabled={updating || preview?.total == null || !draft.name.trim()}
          disabledReason="Complete the measured plan and quote name to print."
          load={async () => {
            if (!preview) throw new Error('Wait for the estimate before printing.');
            return { name: draft.name.trim(), id: dirty ? undefined : id, createdDate, design, preview };
          }}
        />
        <button className="button primary" disabled={!dirty || !draft.name.trim() || updating || preview?.total == null || save.isPending} onClick={() => save.mutate(draft)}>
          {save.isSuccess && !dirty ? <Check size={17} /> : <Save size={17} />}
          {save.isPending ? 'Saving…' : !dirty && id ? 'Saved' : 'Save quote'}
        </button>
      </div>
    </div>
    {save.error && <p className="notice error editor-alert" role="alert">{save.error.message}</p>}
    {(rates.error || quote.error) && <p className="notice error editor-alert" role="alert">
      {rates.error?.message ?? quote.error?.message} <button className="retry" onClick={() => { void rates.refetch(); void quote.refetch(); }}>Try again</button>
    </p>}
    <div className="editor-grid">
      <Controls
        design={design} preview={preview} rates={rateItems} panel={panel} activeCorner={activeCorner ?? preview?.corners[0]?.index ?? null} updating={updating} selected={selected} hint={hint} activeEdge={activeEdge}
        onSection={next => { setPanel(next); if (next === 'shape') setView('plan'); }}
        onCornerTarget={setActiveCorner} onEdgeTarget={setActiveEdge} onShapeCorner={setCorner} onShapeEdge={setEdgeShape} onRoundAll={roundOutsideCorners} onLayout={changeLayout} onDimension={(key, n) => changeDesign({ [key]: n })}
        onAdd={addFixture} onFixture={updateFixture} onSelect={value => setSelected(current => value === current ? null : value)}
        onRemove={value => {
          changeDesign({ cutouts: design.cutouts.filter(item => item.id !== value) });
          if (selected === value) setSelected(null);
        }}
        onEdge={(key, profile) => { setActiveEdge(key); changeDesign({ edges: { ...design.edges, [key]: profile } }); }}
        onCorner={toggleCorner}
      />
      <section className="panel stage" aria-label={stageTitle}>
        <div className="stage-header">
          <h1>{stageTitle}</h1>
          {view === 'plan' && <span className="stage-legend"><i /> Finished edge <i /> Wall edge</span>}
        </div>
        {view === 'slab' && preview ? <Suspense fallback={<div className="plan-empty" role="status">Opening slab layout…</div>}>
          <SlabPlanner design={design} preview={preview} onChange={updateSlab} />
        </Suspense> : view === 'showroom' && preview?.outline.length ? <Suspense fallback={<div className="plan-empty" role="status"><Box size={30} /> Opening showroom…</div>}>
          <Showroom design={design} preview={preview} onPlacement={placement => changeDesign({ placement })} />
        </Suspense> : <Plan
          design={design} preview={preview} selected={selected} activeEdge={activeEdge ?? (panel === 'shape' ? 'front' : null)} finishing={panel === 'finish'} shaping={panel === 'shape'}
          activeCorner={activeCorner ?? preview?.corners[0]?.index ?? null}
          onSelect={id => { setSelected(id); setPanel('design'); }}
          onEdge={setActiveEdge} onCorner={panel === 'shape' ? setActiveCorner : toggleCorner} onMove={updateFixture}
        />}
        <PlanMetrics preview={preview} />
        {!!errors.length && <div className="validation" role="alert">
          {errors.map((error, index) => <EditorMessage key={error.message + index}>{error.message}</EditorMessage>)}
        </div>}
      </section>
      <Estimate
        priceBookLink={
          <Link className="edit-price-book" to="/settings" aria-label="Price book settings"
            state={{ from: location.pathname + location.search, quoteView: view }}>
            <SlidersHorizontal size={15} /> Price book
          </Link>
        }
        rates={rateItems} material={design.material} preview={preview} updating={updating}
        onMaterial={material => changeDesign({ material })}
      />
    </div>
  </main>;
}
