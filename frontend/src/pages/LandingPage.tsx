import { Box, ChevronLeft, ChevronRight, Pause, Play, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { layouts, measure, surfacePath, type Rate } from '../editor/types';
import { MaterialDialog, MaterialGrid, StudioFooter, useMaterials } from './MaterialsPage';
import { SlabModel } from './SlabModel';
import './landing.css';

const rotationMs = 5000;

const kitchens = [
  { material: 'calacatta', image: 'calacatta', alt: 'A sunlit Calacatta Gold waterfall island with olive branches, walnut cabinetry and a brass faucet' },
  { material: 'noir', image: 'noir', alt: 'Nero Marquina marble island with fine white veining and a vase of flowering branches' },
  { material: 'taj', image: 'taj', alt: 'A rounded Taj Mahal quartzite countertop above fluted oak in a city apartment' },
  { material: 'sage', image: 'sage', alt: 'A deep green soapstone countertop in a warm walnut kitchen' },
  { material: 'carrara', image: 'carrara', alt: 'Carrara White marble with soft gray veining in a daylight-filled loft kitchen' },
] as const;

export function LandingPage() {
  const { stones, error, isPending, refetch } = useMaterials();
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [selected, setSelected] = useState<Rate | null>(null);
  const startX = useRef<number | null>(null);
  useEffect(() => {
    if (paused || selected) return;
    const timer = window.setTimeout(() => setSlide((slide + 1) % kitchens.length), rotationMs);
    return () => window.clearTimeout(timer);
  }, [paused, selected, slide]);

  const image = kitchens[slide];
  const featured = stones.find(stone => stone.id === image.material);
  const material = image.material;
  const advance = (amount: number) => setSlide(index => (index + amount + kitchens.length) % kitchens.length);

  return <>
    <main className="landing">
      <section className="hero" aria-label="Countertop design studio" aria-roledescription="carousel"
        onTouchStart={event => { startX.current = event.touches[0].clientX; }}
        onTouchEnd={event => {
          if (startX.current === null) return;
          const distance = event.changedTouches[0].clientX - startX.current;
          if (Math.abs(distance) > 62) advance(distance > 0 ? -1 : 1);
          startX.current = null;
        }}>
        <div className="hero-gallery">
          {kitchens.map((scene, index) => <picture key={scene.image}>
            {scene.image === 'calacatta' && <source media="(max-width: 600px)" srcSet="/art/studio-calacatta-mobile.webp" />}
            <img className={slide === index ? 'visible' : ''} src={'/art/studio-' + scene.image + '.webp'}
              alt={scene.alt} width="1942" height="809" aria-hidden={slide !== index}
              decoding={index === 0 ? 'sync' : 'async'} />
          </picture>)}
        </div>
        <div className="hero-content page-width">
          <div className="hero-copy">
            <h1>Design your<br /><em>countertop.</em></h1>
            <p>Draw your layout, explore stone finishes, and get a live estimate as you design.</p>
            <div className="hero-actions">
              <Link to={'/jobs/new?material=' + material} className="button start-quote">Start a quote</Link>
              <Link to={'/jobs/new?sample=1&material=' + material} state={{ quoteView: 'showroom' }} className="button sample-quote">
                <Box size={19} /> View sample in 3D
              </Link>
            </div>
          </div>
          <div className="hero-tools">
            <div className="gallery-controls" role="group" aria-label="Kitchen photographs">
              <button type="button" className="gallery-control" aria-label="Previous kitchen" onClick={() => advance(-1)}><ChevronLeft size={20} /></button>
              <button type="button" className="gallery-control" aria-label="Next kitchen" onClick={() => advance(1)}><ChevronRight size={20} /></button>
              <button type="button" className="gallery-control rotation-control"
                aria-label={paused ? 'Play slideshow' : 'Pause slideshow'} onClick={() => setPaused(!paused)}>
                {paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}
              </button>
              <div className="gallery-indicators">
                {kitchens.map((scene, index) => <button type="button" key={scene.image}
                  aria-label={'View kitchen ' + (index + 1)} aria-current={index === slide ? 'true' : undefined}
                  onClick={() => setSlide(index)} />)}
              </div>
            </div>
            <div className="featured-wrap" aria-live={paused ? 'polite' : 'off'} aria-atomic="true">
              {featured && <button type="button" className="featured-stone" onClick={() => setSelected(featured)}>
                <img src={surfacePath(featured.id)} alt="" />
                <span className="featured-description">
                  <strong>{featured.name}</strong><span>{featured.family} · ${measure(featured.rate)} / sq ft</span>
                </span>
                <Plus size={17} />
              </button>}
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section page-width" aria-labelledby="layouts-title">
        <div className="section-heading">
          <h2 id="layouts-title">Start with a layout</h2>
          {featured && <div className="preview-swatches" role="group" aria-label="Layout preview finish">
            <span>{featured.name}</span>
            {kitchens.map((scene, index) => {
              const finish = stones.find(stone => stone.id === scene.material);
              return finish && <button key={scene.material} onClick={() => setSlide(index)}
                title={finish.name} aria-label={'Preview layouts in ' + finish.name} aria-pressed={index === slide}>
                <img src={surfacePath(finish.id)} alt="" />
              </button>;
            })}
          </div>}
        </div>
        <div className="layout-cards">
          {layouts.map(layout => <Link key={layout.id} to={'/jobs/new?shape=' + layout.id + '&material=' + material} className="layout-card">
            <div className="layout-stage"><SlabModel shape={layout.id} material={material} /></div>
            <div className="layout-card-label">
              <span><strong>{layout.name}</strong><small>{layout.description}</small></span>
              <span className="layout-plus"><Plus size={18} /></span>
            </div>
          </Link>)}
        </div>
      </section>

      <section className="landing-section page-width stone-selection" aria-labelledby="featured-title">
        <div className="section-heading">
          <h2 id="featured-title">Explore the stones</h2>
          <Link className="underlined" to="/materials">View stone library</Link>
        </div>
        {isPending && <p role="status">Loading finishes…</p>}
        {error && <p role="alert" className="notice error">The price book is unavailable. <button className="retry" onClick={() => void refetch()}>Try again</button></p>}
        <MaterialGrid stones={stones.slice(0, 4)} onPick={setSelected} />
      </section>
    </main>
    {selected && <MaterialDialog stone={selected} onClose={() => setSelected(null)} />}
    <StudioFooter />
  </>;
}
