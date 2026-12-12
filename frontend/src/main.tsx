import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Menu, Plus, SlidersHorizontal, X } from 'lucide-react';
import { StrictMode, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { Brand } from './Brand';
import { JobsPage } from './pages/JobsPage';
import { LandingPage } from './pages/LandingPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { SettingsPage } from './pages/SettingsPage';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import './index.css';

const QuoteEditor = lazy(() => import('./pages/JobPage'));
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10000, refetchOnWindowFocus: false } } });

function Header() {
  const location = useLocation();
  const editing = /^\/jobs\/.+/.test(location.pathname);
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const navigationType = useNavigationType();

  useEffect(() => {
    setExpanded(false);
    if (navigationType === 'PUSH') window.scrollTo(0, 0);
  }, [location.key, navigationType]);

  return <header className={'site-header' + (editing ? ' in-editor' : '')} onKeyDown={event => {
    if (expanded && event.key === 'Escape') {
      setExpanded(false);
      menu.current?.focus();
    }
  }}>
    <div className="header-inner page-width">
      <Brand />
      <nav id="studio-nav" aria-label="Main navigation" className={expanded ? 'nav-open' : ''}>
        <NavLink end to="/">Studio</NavLink>
        <NavLink end to="/materials">Stone library</NavLink>
        <NavLink end to="/jobs">Saved quotes</NavLink>
        <NavLink end to="/settings" className="mobile-price-nav" state={editing ? { from: location.pathname + location.search } : undefined}>Price book</NavLink>
      </nav>
      <div className="header-actions">
        {!editing && <NavLink className="price-nav" to="/settings" aria-label="Price book settings">
          <SlidersHorizontal size={17} /><span>Price book</span>
        </NavLink>}
        {!editing && location.pathname !== '/jobs' && <Link className="button primary header-new" to="/jobs/new"><Plus size={17} /> New quote</Link>}
        <button ref={menu} className="nav-toggle" aria-controls="studio-nav" aria-expanded={expanded}
          aria-label={expanded ? 'Close navigation' : 'Open navigation'} onClick={() => setExpanded(!expanded)}>
          {expanded ? <X size={23} /> : <Menu size={23} />}
        </button>
      </div>
    </div>
    {expanded && <button className="nav-dismiss" aria-label="Dismiss menu" tabIndex={-1} onClick={() => setExpanded(false)} />}
  </header>;
}

function App() {
  return <>
    <Header />
    <Suspense fallback={<main className="page-width subpage" role="status">Opening studio…</main>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/materials" element={<MaterialsPage />} />
        <Route path="/jobs" element={<JobsPage />} />
        <Route path="/jobs/new" element={<QuoteEditor />} />
        <Route path="/jobs/:id" element={<QuoteEditor />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<main className="page-width subpage"><h1>Page unavailable</h1><Link to="/" className="button secondary">Back to studio</Link></main>} />
      </Routes>
    </Suspense>
  </>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider></StrictMode>,
);
