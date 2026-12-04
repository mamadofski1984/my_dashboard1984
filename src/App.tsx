import { lazy, Suspense, useLayoutEffect, useEffect, useRef, useState } from 'react';
import { useTerminalTheme } from './components/OlynxBrand';
import HomePage from './components/HomePage';
import HomePageV2 from './components/HomePageV2';
import { OlynxEntrance, OlynxExplore } from './components/OlynxIntro';

const Dashboard = lazy(() => import('./DashboardApp'));
const isDashboard = () => /^#\/symbols(?:\/|$)/.test(location.hash)
  || new URLSearchParams(location.search).has('instrument');

export default function App() {
  const [hash, setHash] = useState(() => location.hash);
  const [showDashboard, setShowDashboard] = useState(isDashboard);
  const view = showDashboard ? 'dashboard' : hash === '#/creative' ? 'creative'
    : hash === '#/explore' ? 'explore'
    : hash === '#/classic' || hash.startsWith('#section-') ? 'classic' : 'entrance';
  const { theme } = useTerminalTheme();
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = showDashboard ? theme : 'obsidian-emerald';
  }, [showDashboard, theme]);
  const [diving, setDiving] = useState(false);
  const previousView = useRef(view);
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' });
  }, [view]);
  useEffect(() => {
    const sync = () => { setDiving(false); setShowDashboard(isDashboard()); setHash(location.hash); };
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);
  return showDashboard ? (
    <Suspense fallback={<main dir="rtl" role="status" className="p-6">در حال بارگذاری داشبورد…</main>}>
      <div key={view === 'entrance' || view === 'explore' ? 'entrance-flow' : view} className="fd-page-enter"><Dashboard /></div>
    </Suspense>
  ) : (
    <div key={view === 'entrance' || view === 'explore' ? 'entrance-flow' : view} className="fd-page-enter">
      {view === 'creative' && <HomePageV2 />}
      {view === 'classic' && <HomePage />}
      {view === 'entrance' && <OlynxEntrance onDive={() => setDiving(true)} />}
      {(view === 'explore' || (view === 'entrance' && diving)) && (
        <div className={diving ? "orbit-handoff" : undefined} inert={diving}><OlynxExplore /></div>
      )}
    </div>
  );
}



