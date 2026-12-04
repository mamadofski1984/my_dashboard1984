import { useEffect, useRef, useState, type CSSProperties } from 'react';
import './OlynxIntro.css';

const assets = import.meta.env.BASE_URL + 'images/entrance/';
const core = assets + '00-center-olynx-glass-logo.webp';
export const SITE_SLOGAN = 'دیدِ عمیق، تصمیمِ دقیق';
const sections = [
  ['01-company-intro','معرفی شرکت و اطلاعات پایه','overview',78,25],
  ['02-key-individuals','اطلاعات اشخاص حقیقی مهم شرکت','governance',85,50],
  ['03-fundamentals-financials','داده‌های بنیادی و مالی','fundamental',78,75],
  ['04-interpretive-reports','خلاصه گزارشات تفسیری','interpretive',50,83],
  ['05-company-disclosures','اطلاعات افشا شده شرکت','disclosures',22,75],
  ['06-stock-valuation','ارزشگذاری جامع سهم','valuation',15,50],
  ['07-sales-eps-forecast','پیش‌بینی فروش و EPS','forecast',22,25],
  ['08-education','آموزش','education',50,17],
] as const;

function useNavigation() {
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (hash: string, delay: number) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { location.hash = hash; },
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : delay);
  };
}

export function OlynxEntrance({ onDive }: { onDive: () => void }) {
  const [moving,setMoving] = useState(false);
  const frame = useRef<HTMLElement>(null);
  const navigate = useNavigation();
  useEffect(() => {
    function warmHubImages() {
      for (const [id] of sections) {
        const image = new Image();
        image.fetchPriority = 'low';
        image.src = assets + id + '.webp';
      }
    }
    if (document.readyState === 'complete') warmHubImages();
    else window.addEventListener('load', warmHubImages, { once: true });
    return () => window.removeEventListener('load', warmHubImages);
  }, []);

  function enter() {
    if (!frame.current || moving) return;
    const {clientWidth:w,clientHeight:h} = frame.current;
    const s = Math.max(w/1672,h/941);
    const x = (w-1672*s)*.18 + 350*s;
    const y = (h-941*s)*.5 + 625*s;
    const style = frame.current.style;
    style.setProperty('--x',x+'px');
    style.setProperty('--y',y+'px');
    style.setProperty('--dx',(w/2-x)+'px');
    style.setProperty('--dy',(h/2-y)+'px');

    style.setProperty('--zoom',String(Math.max(w/(138*s),h/(86*s))));
    const nativeWidth = Math.max(1440, w, h * 1.6);
    style.setProperty('--native-width', nativeWidth + 'px');
    style.setProperty('--landing-scale', String(Math.max(w, h * 1.6) / nativeWidth));
    style.setProperty('--rest-scale', String(160 * s / nativeWidth));
    setMoving(true);
    onDive();
    navigate('/explore',2000);
  }
  return <main ref={frame} dir="rtl" className={'entry '+(moving?'dive':'')}>
    <div className="flight"><div className="desk"/></div>
    {moving && <div className="screen-track">
      <svg aria-hidden="true" className="tablet-display" viewBox="-80 -50 160 100">
        <defs><linearGradient id="tablet-glass" x2=".8" y2="1">
          <stop stopColor="#10252d"/><stop offset=".58" stopColor="#071821"/><stop offset="1" stopColor="#03121c"/>
        </linearGradient></defs>
        <path d="M-80 -50H80V50H-80Z" fill="url(#tablet-glass)"/>
        <g transform="translate(0,-3)" fill="none" stroke="#20d7c3" strokeWidth="3" strokeLinejoin="round">
          <path d="M-23 -17 L-22 -36 L-7 -23 M10 -23 L26 -36 L22 -15 M-28 0 Q0 -31 30 0 Q0 31 -28 0 Z"/>
          <ellipse rx="11" ry="12"/><path d="M-4 -6 Q-7 0 -3 6 M3 -7 Q8 0 4 7"/>
          <text y="37" textAnchor="middle" direction="ltr" fill="#20d7c3" stroke="none" fontFamily="Arial,sans-serif" fontWeight="600" fontSize="23">Olynx</text>
        </g>
      </svg></div>}

    <div className="welcome"><div className="wordmark"><img src={core} alt=""/>Olynx</div>
      <div className="persian-wordmark" lang="fa">اُلینکس</div>
      <h1>{SITE_SLOGAN}</h1><button disabled={moving} onClick={enter}>ورود به داشبورد</button></div>
  </main>;
}

export function OlynxExplore() {
  const [active,setActive] = useState(-1);
  const [leaving,setLeaving] = useState(-1);
  const navigate = useNavigation();
  const pointerFrame = useRef<number>(0);
  useEffect(() => () => cancelAnimationFrame(pointerFrame.current), []);
  return <main className={'orbit '+(leaving>=0?'depart':'')} dir="rtl" aria-label="بخش‌های داشبورد">
    <nav onPointerMove={e=>{
      if(e.pointerType!=='mouse') return;
      const nav = e.currentTarget;
      const { clientX, clientY } = e;
      cancelAnimationFrame(pointerFrame.current);
      pointerFrame.current = requestAnimationFrame(() => {
        const r = nav.getBoundingClientRect();
        nav.style.setProperty('--px', ((clientX-r.left)/r.width-.5)*9+'px');
        nav.style.setProperty('--py', ((clientY-r.top)/r.height-.5)*9+'px');
      });
    }}>
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">{sections.map(([id,,,x,y],i)=><g key={id} className={active===i?'lit':''}><line className="orbit-ray-glow" x1="50" y1="50" x2={x} y2={y} pathLength="1"/><line x1="50" y1="50" x2={x} y2={y} pathLength="1"/></g>)}<g className="orbit-points">{sections.map(([id,,,x,y])=><circle key={id} cx={(50+x)/2} cy={(50+y)/2} r=".24"/>)}</g></svg>
      <img className="core" src={core} alt="Olynx"/>
      {sections.map(([id,title,tab,x,y],i)=><a key={id} href={'#/symbols/INS_AKHABER?tab='+tab}
        aria-label={title} className={'sat '+(leaving===i?'chosen':'')} style={{'--sx':x+'%','--sy':y+'%','--i':i,'--fan-x':(50-x)+'cqw','--fan-y':(50-y)+'cqh'} as CSSProperties}
        onMouseEnter={()=>setActive(i)} onMouseLeave={()=>setActive(-1)} onFocus={()=>setActive(i)} onBlur={()=>setActive(-1)}
        onClick={e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();if(leaving>=0)return;setLeaving(i);navigate('/symbols/INS_AKHABER?tab='+tab,480);}}>
        <span className="bob"><img src={assets + id + '.webp'} alt=""/></span><span className={'pill '+(y<50?'above':'')}>{title}</span>
      </a>)}
    </nav></main>;
}







