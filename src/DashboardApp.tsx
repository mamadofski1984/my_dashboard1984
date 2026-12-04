import { ChartSignature } from './components/ChartSignature';
import { BrandSignature, ThemePicker } from './components/OlynxBrand';
import EducationAcademy, { articleSlug } from './components/EducationAcademy';
import { AnalystSummary, FinancialTooltip, LocalNote, Materiality, UsdHistoryDialog, guide, lessons } from './components/DashboardAdditions';
import { averageFx, monthEndFx, DEFAULT_USD_IRR, inMillionsUsd, jalaliKey, recentDisclosures, useSupplementalData } from './utils/supplementalMarketData';
import { financialAssumptions, forecastRows, forecastSummary } from './utils/financialAssumptions';
import { resolveSymbolKpis } from './utils/symbolKpis';
import { useBrsQuote } from './utils/useBrsQuote';
import { coreRatios, historicalPe, historicalValuation, statementFact } from './utils/dashboardRatios';
import CompanyFinancialShowcase from './components/CompanyFinancialShowcase';
import BoardGovernance from './components/BoardGovernance';
import { PriorityDataGaps, applyCorrections, type Corrections } from './components/PriorityDataGaps';
import { marketRepository } from './repositories/MarketDataRepository';
import type { ManifestData, MasterIndexData, SymbolDetailData } from './types/marketContract';
import { runIdempotentLegacyMigration, readUserStorage } from './utils/legacyStorageMigration';
import { fiscalScope, type AnnualScope, extractActiveAnnualStatements, formatRatioBadge, instrumentProfile, mapContractDetail, normalizeMarketSearch, parseDecimalSafe } from './utils/contractViewMapper';
import {CompanyHeader,useTerminalTheme,ChartGradients,chartColors,compactNumber} from './components/Terminal';
import { lazy, Suspense, useState, useEffect, useMemo, useRef } from 'react';
import {
  LineChart, Line, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, ComposedChart
} from 'recharts';
import {
  Building2, TrendingUp, Activity, Target,
  BarChart as BarChartIcon, Percent, Layers, Calculator,
  DollarSign, RefreshCw, Download, LayoutDashboard,
  Menu, X, BookOpen, BellRing, Sparkles, Scale, Briefcase, Database,
  Search, Factory
} from 'lucide-react';

import { ErrorBoundary } from './components/ErrorBoundary';
import { formatPersianNumber, normalizeDigits } from './utils/persianFormat';

const ForecastTab = lazy(() => import('./components/ForecastTab').then(module => ({ default: module.ForecastTab })));
const MarketFixtures = lazy(() => import('./components/MarketFixtures').then(module => ({ default: module.MarketFixtures })));

function selectedInstrumentFromUrl() {
  const { hash, search } = window.location;
  if (/^#\/symbols(?:\/|$)/.test(hash)) {
    return /^#\/symbols\/((?:INS|ISS)_[A-Z0-9_-]+)$/.exec(hash.split("?")[0])?.[1] ?? null;
  }
  return new URLSearchParams(search).get('instrument');
}

function instrumentUrl(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.delete('instrument');
  url.hash = '/symbols/' + id + (url.hash.includes('?') ? '?' + url.hash.split('?')[1] : '');
  return url;
}

function auditLabel(isAudited: boolean | null) {
  return isAudited === true ? 'حسابرسی‌شده' : isAudited === false ? 'حسابرسی‌نشده' : 'وضعیت حسابرسی نامشخص';
}

const toPersianDigits = (str: string) => {
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return str.replace(/\d/g, (d) => persianDigits[Number(d)]);
};

const chartNumber = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const formatChartNumber = (value: number) => chartNumber.format(value);

function FinancialPeriodTick({ x = 0, y = 0, payload, fill }: {
  x?: number; y?: number; payload?: { value: string }; fill: string;
}) {
  const [year, interim] = (payload?.value ?? '').split(' (');
  const [duration, audit] = (interim ?? '').replace(/\)$/, '').split('، ');
  return <text x={x} y={y + 12} textAnchor="middle" fill={fill} fontSize={10}>
    <tspan x={x}>{year}</tspan>
    {duration && <tspan x={x} dy="13">{duration}</tspan>}
    {audit && <tspan x={x} dy="13" fontSize={8}>{audit}</tspan>}
  </text>;
}


type DashboardPage = 'overview' | 'fundamental' | 'interpretive' | 'disclosures' | 'valuation' | 'forecast' | 'fixtures' | 'education' | 'guide' | 'governance';

function pageFromUrl(): DashboardPage {
  const tab = new URLSearchParams(location.hash.split('?')[1]).get('tab');
  switch (tab) {
    case 'fundamental': case 'interpretive': case 'disclosures': case 'valuation': case 'forecast': case 'education': case 'guide': case 'governance': return tab;
    default: return 'overview';
  }
}

export default function DashboardApp() {
  const [release, setRelease] = useState<{ manifest: ManifestData; index: MasterIndexData }>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState(selectedInstrumentFromUrl);
  const [page, setPage] = useState<DashboardPage>(pageFromUrl);
  useEffect(runIdempotentLegacyMigration, []);
  useEffect(() => {
    const onRoute = () => {
      setSelected(selectedInstrumentFromUrl());
      setPage(pageFromUrl());
    };
    window.addEventListener('hashchange', onRoute);
    return () => window.removeEventListener('hashchange', onRoute);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    marketRepository.getManifest(signal).then(async manifest => {
      const index = await marketRepository.getMasterIndex(manifest, signal);
      if (!signal.aborted) setRelease({ manifest, index });
    }).catch(() => { if (!signal.aborted) setError('بارگذاری فهرست داده‌ها ناموفق بود.'); });
    return () => controller.abort();
  }, [attempt]);
  const instruments = release?.index.instruments;
  const instrument = instruments?.find(item => item.instrumentId === selected || item.issuerId === selected)
    ?? instruments?.find(item => item.isPrimaryInstrument)
    ?? instruments?.[0];

  useEffect(() => {
    if (!instrument?.instrumentId) return;
    // A hash change can arrive before React commits the matching selection.
    if (selectedInstrumentFromUrl() !== selected) return;
    const id = instrument.instrumentId;
    const url = instrumentUrl(id);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
    if (id !== selected) setSelected(id);
  }, [instrument, selected]);
  const requestKey = release && instrument ? release.manifest.releaseId + ':' + instrument.instrumentId : null;
  const requestIdentity = useRef(requestKey);
  useEffect(() => { requestIdentity.current = requestKey; }, [requestKey]);
  const [result, setResult] = useState<{ key: string; detail: SymbolDetailData | null; failed: boolean }>();
  useEffect(() => {
    if (!release || !instrument || !requestKey) return;
    const controller = new AbortController();
    const commit = (detail: SymbolDetailData | null, failed: boolean) => {
      if (!controller.signal.aborted && requestIdentity.current === requestKey) setResult({ key: requestKey, detail, failed });
    };
    marketRepository.getSymbolDetail(release.manifest, instrument, controller.signal)
      .then(detail => commit(detail, false)).catch(() => commit(null, true));
    return () => controller.abort();
  }, [release, instrument, requestKey, attempt]);
  if (!release || !instrument) return <main dir="rtl" className="p-6" role={error ? 'alert' : 'status'}>
    {error || 'در حال بارگذاری فهرست نمادها…'}
    {error && <button className="mx-4 underline" onClick={() => { setError(''); setAttempt(value => value + 1); }}>تلاش دوباره</button>}
  </main>;
  const active = result?.key === requestKey ? result : undefined;
  return <Dashboard key={requestKey + ':' + new URLSearchParams(location.hash.split('?')[1]).get('view') + (active ? ':ready' : ':loading')}
    release={release} selectedSymbol={instrument.instrumentId} detail={active?.detail ?? null}
    status={active?.failed ? 'بارگذاری پرونده ناشر ناموفق بود' : !active ? 'در حال بارگذاری پرونده ناشر…' : active.detail ? 'پرونده ناشر آماده است' : 'پرونده مالی موجود نیست'}
    mainPage={page} setMainPage={setPage} refresh={() => setAttempt(value => value + 1)}
    selectInstrument={id => {
      const url = instrumentUrl(id);
      if (url.href !== location.href) history.pushState(history.state, '', url);
      requestIdentity.current = release.manifest.releaseId + ':' + id;
      setSelected(id);
    }} />;
}

function Dashboard({ release, selectedSymbol, detail: publishedDetail, status, mainPage, setMainPage, refresh, selectInstrument }: {
  release: { manifest: ManifestData; index: MasterIndexData };
  selectedSymbol: string;
  detail: SymbolDetailData | null;
  status: string;
  mainPage: DashboardPage;
  setMainPage: (page: DashboardPage) => void;
  refresh: () => void;
  selectInstrument: (id: string) => void;
}) {
  const instruments = release.index.instruments;
  const sectors = release.index.sectors;
  const instrument = instruments.find(item => item.instrumentId === selectedSymbol)!;
  const profiles = instruments.map(item => instrumentProfile(item, sectors.find(sector => sector.id === item.sectorId)?.nameFa ?? '—'));
  const activeConfig = profiles.find(item => item.key === selectedSymbol)!;
  const correctionsKey = instrument.issuerId + '_priority_corrections_v1';
  const [corrections, setCorrections] = useState<Corrections>(() => readUserStorage(correctionsKey) ?? {});
  const detail = useMemo(() => applyCorrections(publishedDetail, corrections), [publishedDetail, corrections]);
  const saveCorrection = (key: string, values?: Record<string, string>) => {
    const updated = { ...corrections };
    if (values) updated[key] = values;
    else delete updated[key];
    localStorage.setItem(correctionsKey, JSON.stringify(updated));
    setCorrections(updated);
  };
  const view = useMemo(() => mapContractDetail(detail), [detail]);
  const [annualScope, setAnnualScope] = useState<AnnualScope | 'separate'>('separate');
  const publishedCharts = useMemo(() => view.coveredScopes
    .map(scope => {
      const mapped = mapContractDetail(detail, scope);
      return { scope, data: mapped.fundStore, timeline: mapped.financialTimeline };
    }), [detail, view.coveredScopes]);
  const indexOnly = instrument.coverageState === 'index_only';
  const hasPublishedMonthly = detail?.monthlySales.some(row => row.revenueIrr !== null) ?? false;
  const isHolding = detail?.sectorTemplate === 'holding';
  const scopedCharts = annualScope === 'separate' ? publishedCharts : publishedCharts.filter(chart => chart.scope === annualScope);
  const efficiencyLabel = detail?.sectorTemplate === 'banking'
    ? 'نسبت هزینه عملیاتی بانک به درآمد عملیاتی' : 'نسبت بهای تمام‌شده به درآمد';
  const INTERPRETIVE_NOTES_KEY = instrument.issuerId + '_user_notes_v2';
  const FUNDAMENTAL_DYNAMIC_KEY = instrument.issuerId + '_user_overrides_v2';
  const [symbolSearchQuery, setSymbolSearchQuery] = useState('');
  const [selectedIndustryFilter, setSelectedIndustryFilter] = useState('همه گروه‌های صنعتی');
  const {theme,darkMode} = useTerminalTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const codalList = view.codalAnnouncements;
  const liveDisclosures = view.disclosuresList;

  const [codalSearch, setCodalSearch] = useState<string>('');
  const [codalYearFilter, setCodalYearFilter] = useState<string>('all');
  const [codalPage, setCodalPage] = useState<number>(1);
  const ITEMS_PER_PAGE = 15;

  const [disclosureGroupFilter, setDisclosureGroupFilter] = useState<'all' | 'الف' | 'ب'>('all');
  const [valuationOverrides, setValuationOverrides] = useState<Record<string, number>>({});
  const [marginOverride, setMarginOverride] = useState<number | null>(null);
  const [salesOverrides, setSalesOverrides] = useState<Record<number, number>>({});

  const [localFundStore, setLocalFundStore] = useState<any>(() => readUserStorage(FUNDAMENTAL_DYNAMIC_KEY));
  const fundStore = localFundStore ?? view.fundStore;

  const [interpretiveList, setInterpretiveList] = useState<any[]>(() => {
    const stored = readUserStorage<any[]>(INTERPRETIVE_NOTES_KEY);
    if (!Array.isArray(stored)) return view.interpretiveList;
    const matched = new Set<unknown>();
    const published = view.interpretiveList.map(report => {
      const notes = stored.find(item => item?.id ? item.id === report.id : item?.publishDate && item.publishDate === report.publishDate);
      if (!notes) return report;
      matched.add(notes);
      return { ...report, highlights: [...new Set([...report.highlights, ...(Array.isArray(notes.highlights) ? notes.highlights : [])])] };
    });
    return [...published, ...stored.filter(item => item && !matched.has(item) && Array.isArray(item.highlights))];
  });
  const [selectedPeriodIdx, setSelectedPeriodIdx] = useState<number>(0);
  const [newNoteText, setNewNoteText] = useState<string>('');

  const [fx1405, setFx1405] = useState<number>(DEFAULT_USD_IRR);
  const [showUsdHistory, setShowUsdHistory] = useState(false);
  const ratioFromUrl=()=>new URLSearchParams(location.hash.split('?')[1]).get('ratio') ?? '';
  const [educationTarget, setEducationTarget] = useState(ratioFromUrl);
  useEffect(()=>{
    const sync=()=>setEducationTarget(ratioFromUrl());
    window.addEventListener('hashchange',sync);
    window.addEventListener('popstate',sync);
    return ()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync);};
  },[]);
  const {rates,prices,eps,insights} = useSupplementalData();
  const issuerInsights = insights[instrument.issuerId] ?? {};
  useEffect(() => {
    if(mainPage !== 'education' || !educationTarget)return;
    const frame=requestAnimationFrame(()=>{
      const card=document.getElementById('ratio-'+articleSlug(educationTarget));
      card?.focus({preventScroll:true});
      card?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[mainPage,educationTarget]);
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(location.hash.split('?')[1]).get('view') === 'monthly' ? 'monthly_income' : 'annual_income');
  const [currency,setCurrency] = useState<'IRR'|'USD'>('IRR');

  const normalizedQuery = normalizeMarketSearch(symbolSearchQuery);
  const filteredSymbolsList = profiles.filter(profile =>
    (selectedIndustryFilter === 'همه گروه‌های صنعتی' || profile.tseIndustryGroup === selectedIndustryFilter)
    && (!normalizedQuery || profile.searchKey.includes(normalizedQuery)));

  useEffect(() => { setCodalPage(1); }, [codalSearch, codalYearFilter]);

  const handleResetFundamentalStore = () => {
    setLocalFundStore(undefined);
    localStorage.removeItem(FUNDAMENTAL_DYNAMIC_KEY);
  };

  const handleAddInterpretiveHighlight = () => {
    if (!newNoteText.trim()) return;
    const up = interpretiveList.map((it, idx) => idx === selectedPeriodIdx ? { ...it, highlights: [...it.highlights, newNoteText.trim()] } : it);
    setInterpretiveList(up);
    localStorage.setItem(INTERPRETIVE_NOTES_KEY, JSON.stringify(up));
    setNewNoteText('');
  };

  const [quoteRefresh, setQuoteRefresh] = useState(0);
  const quoteResult = useBrsQuote(instrument.tickerFa, detail !== null || indexOnly, quoteRefresh);
  const quote = quoteResult?.quote;
  const quoteNotice = {
    loading: 'در حال دریافت دادهٔ تابلو…',
    ready: '',
    saved: '',
    quota: 'سهمیهٔ BrsApi تمام شده است.',
    missing_key: 'کلید BrsApi در تنظیمات محلی موجود نیست.',
    invalid_key: 'BrsApi کلید را نپذیرفت.',
    unavailable: 'دریافت دادهٔ تابلو از BrsApi ناموفق بود.',
  }[quoteResult?.status ?? 'ready'];
  const liveData = useMemo(() => resolveSymbolKpis(instrument, detail,
    prices[instrument.instrumentId] ?? [], eps, fx1405, quote), [instrument, detail, prices, eps, fx1405, quote]);
  const earningsBasis = liveData.annualEpsEnd ? 'سالانه ' + liveData.annualEpsEnd : 'TTM';

  const assumptions = useMemo(() => financialAssumptions(detail), [detail]);
  const monthlyRows = useMemo(() => forecastRows(fundStore.incomeData, assumptions.monthlyRevenueBase)
    .map((row, idx) => ({ ...row, projectedSales: salesOverrides[idx] ?? row.baseSales })),
    [fundStore.incomeData, assumptions.monthlyRevenueBase, salesOverrides]);
  const estimatedNetMargin = marginOverride ?? assumptions.margin;
  const forecast = useMemo(() => forecastSummary(monthlyRows, estimatedNetMargin, liveData.z, liveData.eps),
    [monthlyRows, estimatedNetMargin, liveData.z, liveData.eps]);
  const valInputs = useMemo<Record<string, number | null>>(() => {
    const shareCount = valuationOverrides.sharesCountBillion ?? (liveData.z === null ? null : liveData.z / 1e9);
    const forwardEps = valuationOverrides.forwardEps ?? forecast.forwardEps;
    const bookValuePerShare = liveData.equityIrr !== null && shareCount !== null && shareCount > 0
      ? liveData.equityIrr / (shareCount * 1e9) : null;
    const nextDps = assumptions.dividend ?? (forwardEps === null ? null : Math.max(0, forwardEps) * assumptions.historicalPayout);
    return {
      ...activeConfig.defaultValInputs, sharesCountBillion: shareCount, forwardEps, bookValuePerShare, nextDps,
      baseFCFF: assumptions.baseFCFF, baseFCFE: assumptions.baseFCFE, ...valuationOverrides,
    };
  }, [activeConfig.defaultValInputs, assumptions, forecast.forwardEps, liveData.equityIrr, liveData.z, valuationOverrides]);

  function editValuation(key: string, raw: string) {
    setValuationOverrides(previous => {
      const next = { ...previous };
      if (raw === '') delete next[key];
      else if (Number.isFinite(Number(raw))) next[key] = Number(raw);
      return next;
    });
  }

  const valuationResults = useMemo(() => {
    const shares = valInputs.sharesCountBillion;
    const wacc = Math.max((valInputs.wacc ?? 0) / 100, 0.05);
    const ke = Math.max((valInputs.costOfEquity ?? 0) / 100, 0.05);
    const growth = (valInputs.terminalGrowth ?? 0) / 100;
    const g5 = (valInputs.fcfGrowth5Y ?? 0) / 100;

    function discountedPrice(base: number | null, discountRate: number, netCash: number) {
      if (base === null || base <= 0 || shares === null || shares <= 0 || g5 <= -1) return null;
      const terminalGrowth = Math.min(growth, discountRate - 0.02);
      let presentValue = 0;
      let cashFlow = base;
      for (let year = 1; year <= 5; year++) {
        cashFlow *= 1 + g5;
        presentValue += cashFlow / (1 + discountRate) ** year;
      }
      const terminal = cashFlow * (1 + terminalGrowth) / (discountRate - terminalGrowth);
      return (presentValue + terminal / (1 + discountRate) ** 5 + netCash) * 10 / shares;
    }

    function validPrice(price: number | null) {
      return price !== null && Number.isFinite(price) && price > 0 ? price : null;
    }
    const gDiv = Math.min((valInputs.dividendGrowth ?? 0) / 100, ke - 0.02);
    const priceFcff = validPrice(discountedPrice(valInputs.baseFCFF, wacc, valInputs.netCash ?? 0));
    const priceFcfe = validPrice(discountedPrice(valInputs.baseFCFE, ke, 0));
    const priceDdm = validPrice((valInputs.nextDps ?? 0) / (ke - gDiv));
    const priceRelPE = validPrice((valInputs.forwardEps ?? 0) > 0 && (valInputs.targetPE ?? 0) > 0
      ? valInputs.forwardEps! * valInputs.targetPE! : null);
    const priceRelPB = validPrice((valInputs.bookValuePerShare ?? 0) > 0 && (valInputs.targetPB ?? 0) > 0
      ? valInputs.bookValuePerShare! * valInputs.targetPB! : null);
    const models = [priceFcff, priceFcfe, priceDdm, priceRelPE, priceRelPB].filter((price): price is number => price !== null);
    const avgIntrinsicPrice = models.length ? models.reduce((sum, price) => sum + price, 0) / models.length : null;
    const currentPrice = liveData.pc;
    const upsidePercent = avgIntrinsicPrice !== null && currentPrice !== null && currentPrice > 0
      ? (avgIntrinsicPrice - currentPrice) / currentPrice * 100 : null;
    return { priceFcff, priceFcfe, priceDdm, priceRelPE, priceRelPB, avgIntrinsicPrice, upsidePercent };
  }, [valInputs, liveData.pc]);

  const filteredCodalList = useMemo(() => {
    return codalList.filter((item) => {
      const tNorm = normalizeDigits(String(item.title || ''));
      const dTitle = normalizeDigits(String(item.date_title || ''));
      const dPub = normalizeDigits(String(item.date_publish || ''));
      if (codalYearFilter !== 'all') {
        const yEn = normalizeDigits(codalYearFilter);
        if (!dTitle.includes(yEn) && !tNorm.includes(yEn) && !dPub.startsWith(yEn)) return false;
      }
      if (codalSearch.trim()) {
        const q = normalizeDigits(codalSearch.trim()).toLowerCase();
        if (!tNorm.toLowerCase().includes(q) && !normalizeDigits(String(item.code || '')).toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [codalList, codalYearFilter, codalSearch]);

  const totalCodalPages = Math.max(1, Math.ceil(filteredCodalList.length / ITEMS_PER_PAGE));
  const paginatedCodalList = filteredCodalList.slice((codalPage - 1) * ITEMS_PER_PAGE, codalPage * ITEMS_PER_PAGE);

  const filteredDisclosures = useMemo(() => {
    const base = recentDisclosures(liveDisclosures);
    const list = disclosureGroupFilter === 'all' ? base : base.filter((d: any) => d.group === disclosureGroupFilter);
    return list;
  }, [liveDisclosures, disclosureGroupFilter]);

  const annualIncomeForCurrency = (rows: typeof view.financialTimeline) => rows.map(item => {
    const end = jalaliKey(item.statement?.periodEndJalali ?? '');
    const rate = currency === 'USD' && item.statement && end ? averageFx(rates,end,item.statement.periodMonths) : null;
    return {...item, revenueDisplay:currency==='IRR' && item.value!==null ? item.value*10 : inMillionsUsd(item.value,rate),
      profitDisplay:currency==='IRR' && item.netProfit!==null ? item.netProfit*10 : inMillionsUsd(item.netProfit,rate)};
  });
  const monthlyIncomeForCurrency = view.fundStore.incomeData.map((row,index)=>{
    const convert = (year:number,value:number|null) => currency==='IRR' ? value===null?null:value*10 :
      inMillionsUsd(value,monthEndFx(rates,year+'/'+String(index+1).padStart(2,'0')+'/01'));
    return {...row,year1403:convert(1403,row.year1403),year1404:convert(1404,row.year1404),year1405:convert(1405,row.year1405)};
  });
  const activeStatements=extractActiveAnnualStatements(detail?.statements ?? []).activeStatements;
  const latestStatement=view.financialTimeline.findLast(row=>row.statement)?.statement;
  const ratioBasis = latestStatement && (latestStatement.periodMonths === 12
    ? toPersianDigits(String(latestStatement.fiscalYear)) + " (سالانه)"
    : toPersianDigits(String(latestStatement.periodMonths)) + " ماهه " + toPersianDigits(String(latestStatement.fiscalYear)));
  const materialityStatement=(date:string)=>activeStatements.filter(row=>row.consolidationScope==='standalone'
    && row.periodMonths===12 && !!row.periodEndJalali && jalaliKey(row.periodEndJalali)<=jalaliKey(date))
    .sort((a,b)=>String(b.periodEndJalali).localeCompare(String(a.periodEndJalali)))[0];
  const openingStatement=latestStatement && activeStatements.filter(row=>row.consolidationScope===latestStatement.consolidationScope
    && row.periodMonths===12 && row.fiscalYear===latestStatement.fiscalYear-1)
    .sort((a,b)=>Number(b.isAudited===true)-Number(a.isAudited===true))[0];
  const showCogs=detail?.sectorTemplate==='manufacturing' && !!statementFact(latestStatement,'COST_OF_REVENUE');
  const showEfficiency=showCogs || detail?.sectorTemplate==='banking';
  const ratioCards=[
    ...view.fundStore.ratiosDef.filter(r=>r.code!=='COST_TO_REVENUE'||showCogs),
    ...coreRatios(latestStatement,openingStatement,detail?.sectorTemplate).map(r=>({...r,id:r.code,title:lessons[r.code][0],current:parseDecimalSafe(r.value)})),
    ...(['PE','PB'] as const).map(code=>({code,id:code,title:code==='PE'?'P/E':'P/B',current:code==='PE'?liveData.pe:liveData.pb,
      status:null,value:null,unit:null,missingInputs:[]})),
  ];
  const report = [...interpretiveList].sort((a,b)=>jalaliKey(b.publishDate).localeCompare(jalaliKey(a.publishDate)))[0];
  const goToRatio=(code:string)=>{
    const url=instrumentUrl(instrument.instrumentId);
    const slug=articleSlug(code);
    url.hash='/symbols/'+instrument.instrumentId+'?tab=education&ratio='+encodeURIComponent(slug);
    history.pushState(history.state,'',url);
    setEducationTarget(slug);
    setMainPage('education');
  };
  const historicalRatiosTable = (data: typeof view.fundStore) => [
    { name: 'حاشیه سود خالص', data: data.netMarginData, unit: '٪' },
    { name: 'حاشیه سود عملیاتی', data: data.opMarginData, unit: '٪' },
    { name: 'بازده حقوق مالکانه (ROE)', data: data.roeData, unit: '٪' },
    ...(showEfficiency ? [{ name: efficiencyLabel, data: data.efficiencyData, unit: '٪' }] : []),
    { name: 'نسبت P/B', data: data.pbData, unit: ' مرتبه' },
  ];

  const chartTabs = [
    { id: 'annual_income', label: 'فروش و سود خالص', icon: DollarSign },
    { id: 'monthly_income', label: 'درآمد ماهانه', icon: BarChartIcon },
    { id: 'income_breakdown', label: 'ساختار سود و زیان', icon: Layers },
    { id: 'cash_flow', label: 'جریان نقد عملیاتی', icon: Activity },
    { id: 'balance_sheet', label: 'ترازنامه', icon: Building2 },
    { id: 'pe_ratio', label: 'P/E', icon: Activity },
    { id: 'pb_ratio', label: 'P/B', icon: Activity },
    { id: 'net_margin', label: 'حاشیه سود خالص', icon: Percent },
    { id: 'op_margin', label: 'حاشیه سود عملیاتی', icon: Percent },
    { id: 'roe', label: 'ROE', icon: TrendingUp },
    ...(showEfficiency ? [{ id: 'efficiency', label: efficiencyLabel, icon: Target }] : [])
  ];

  const avg1404Monthly = useMemo(() => {
    const valid = view.fundStore.incomeData.filter((d: any) => d.year1404 > 0);
    if (valid.length === 0) return 0;
    return Number((valid.reduce((s: number, d: any) => s + d.year1404, 0) / valid.length).toFixed(1));
  }, [view.fundStore.incomeData]);

  const valUnit = currency === 'IRR' ? 'میلیارد ریال' : 'میلیون دلار';

  const formatNum = (num: any, decimals = 0) => {
    if (num === null || num === undefined || isNaN(num)) return '-';
    return Number(num).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  };

  const bgPage = 'lens-canvas';
  const bgSidebar = 'lens-rail';
  const bgHeader = 'lens-bar';
  const cardStyle = 'lens-card';
  const subCardStyle = 'lens-inset';
  const textMuted = 'lens-muted';
  const textHeading = 'lens-heading';
  const midnightMint = theme === 'obsidian-emerald';
  const amberSeriesColor = midnightMint ? chartColors.lightAmber : chartColors.amber;
  const amberBarFill = midnightMint ? 'url(#amberBarGrad)' : 'url(#series-f59e0b)';
  const unitChartMargin = { top: 5, right: 10, bottom: 8, left: 30 };
  const gridStroke = midnightMint ? 'var(--border-rim)' : darkMode ? '#1e293b' : '#e2e8f0';
  const axisTickColor = midnightMint ? 'var(--text-secondary)' : darkMode ? '#94a3b8' : '#64748b';
  const tableHeaderBg = darkMode ? 'bg-slate-800/80 text-slate-300' : 'bg-slate-100 text-slate-600';
  const tableRowHover = darkMode ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50';
  const borderSubtle = 'lens-border';

  return (
    <div dir="rtl" data-theme={theme} className={`min-h-screen flex transition-colors duration-200 font-sans ${bgPage}`}>
      <svg width="0" height="0" aria-hidden="true" className="absolute"><ChartGradients /></svg>

      {mobileMenuOpen && <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={() => setMobileMenuOpen(false)} />}

      {/* RIGHT SIDEBAR */}
      <aside className={`fixed lg:sticky top-0 right-0 h-dvh w-64 max-w-[calc(100vw-2rem)] shrink-0 border-l z-50 flex flex-col justify-between transition-transform duration-200 ${bgSidebar} ${mobileMenuOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}`}>
        <div className="overflow-y-auto">
          <div className={`min-h-16 px-4 py-3 flex items-center justify-between border-b ${borderSubtle}`}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-amber-500/15 border border-amber-500/30 rounded-lg flex items-center justify-center text-amber-500 shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className={`font-bold text-sm block truncate ${textHeading}`}>
                  {activeConfig.ticker} ({activeConfig.fullName})
                </span>
                <span className="text-[11px] text-amber-500 font-semibold block truncate">
                  {activeConfig.tseIndustryGroup}
                </span>
              </div>
            </div>
            <button type="button" aria-label="بستن منو" onClick={() => setMobileMenuOpen(false)} className="lg:hidden p-1.5 rounded-lg text-slate-400"><X className="w-5 h-5" /></button>
          </div>

          <div className={`p-4 border-b space-y-2.5 ${borderSubtle}`}>
            <div className="flex items-center justify-between">
              <p className={`text-[11px] font-bold ${textMuted}`}>جستجوی نماد / شرکت ({instruments.length} نماد):</p>
              <Factory className="w-3.5 h-3.5 text-amber-500" />
            </div>

            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute right-3 top-2.5 ${textMuted}`} />
              <input
                type="text"
                aria-label="جستجوی نماد یا شرکت"
                value={symbolSearchQuery}
                onChange={(e) => setSymbolSearchQuery(e.target.value)}
                placeholder="جستجوی نماد یا شرکت (مثلاً فولاد)…"
                className={`w-full pr-8 pl-2.5 py-2 rounded-xl border text-xs focus:outline-none focus:ring-1 focus:ring-amber-500 ${subCardStyle}`}
              />
            </div>

            <select
              aria-label="فیلتر صنعت"
              value={selectedIndustryFilter}
              onChange={(e) => setSelectedIndustryFilter(e.target.value)}
              className={`w-full px-2.5 py-1.5 rounded-xl border text-[11px] font-medium outline-none cursor-pointer ${subCardStyle}`}
            >
              {['همه گروه‌های صنعتی', ...sectors.map(sector => sector.nameFa)].map((grp) => (
                <option key={grp} value={grp} className={darkMode ? 'bg-slate-900' : 'bg-white'}>
                  {grp === 'همه گروه‌های صنعتی' ? 'صنعت TSE: همه صنایع' : grp}
                </option>
              ))}
            </select>

            <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
              {filteredSymbolsList.map((sym) => {
                const isSelected = sym.key === selectedSymbol;
                return (
                  <button
                    key={sym.key}
                    aria-pressed={isSelected}
                    onClick={() => selectInstrument(sym.key)}
                    className={`lens-symbol w-full text-right py-2 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer flex flex-col gap-0.5 ${cardStyle}`}
                  >
                    <span className="truncate">
                      {sym.ticker} ({sym.fullName})
                    </span>
                    <span className={`text-[10px] font-normal truncate ${isSelected ? 'lens-symbol-sector' : textMuted}`}>
                      {sym.tseIndustryGroup}
                    </span>
                  </button>
                );
              })}

              {filteredSymbolsList.length === 0 && <p className="text-xs">نمادی پیدا نشد.</p>}
            </div>
          </div>

          <nav aria-label="بخش‌های داشبورد" className="lens-nav p-4 space-y-1.5">
            {[
              { id: 'overview', label: 'معرفی شرکت و اطلاعات پایه', icon: LayoutDashboard },
              { id: 'governance', label: 'اطلاعات اشخاص حقیقی مهم شرکت', icon: Briefcase },
              { id: 'fundamental', label: 'داده‌های بنیادی و مالی', icon: BarChartIcon },
              { id: 'interpretive', label: 'خلاصه گزارشات تفسیری', icon: BookOpen },
              { id: 'disclosures', label: 'اطلاعات افشا شده شرکت', icon: BellRing },
              { id: 'valuation', label: 'ارزش‌گذاری جامع سهم', icon: Scale },
              { id: 'forecast', label: 'پیش‌بینی فروش و EPS', icon: Calculator },
              { id: 'education', label: 'آموزش', icon: BookOpen },
              { id: 'guide', label: 'راهنمای سایت', icon: LayoutDashboard },
              { id: 'fixtures', label: 'پیش‌نمایش داده آزمایشی', icon: Database }
            ].map((navItem) => {
              const Icon = navItem.icon;
              const active = mainPage === navItem.id;
              return (
                <button
                  key={navItem.id}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    setMainPage(navItem.id as DashboardPage);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active ? "lens-active" : textMuted
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{navItem.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="px-4 mt-1">
            <div className={`p-3.5 rounded-2xl border ${subCardStyle} space-y-2`}>
              <div className="flex items-center justify-between">
                <span className={`text-xs ${textMuted}`}>قیمت پایانی:</span>
                <span className={`text-sm font-bold ${textHeading}`} dir="ltr">{formatPersianNumber(liveData.pc)} ریال</span>
              </div>
              <div className="flex items-center justify-between">
                <span className={`text-xs ${textMuted}`}>سرمایه ثبت‌شده:</span>
                <span className="text-xs font-bold text-purple-400">
                  {formatPersianNumber(liveData.registeredCapitalTomanBillion)} میلیارد تومان ({formatPersianNumber(liveData.registeredCapitalHemmat)} همت)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className={`text-xs ${textMuted}`}>P/E ({toPersianDigits(earningsBasis)}):</span>
                <span className="text-xs font-bold text-amber-500" dir="ltr">{formatPersianNumber(liveData.pe)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className={`p-4 border-t space-y-2 ${borderSubtle}`}>
          <label className="flex justify-between items-center p-3">پوسته<ThemePicker/></label>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className={`border-b backdrop-blur sticky top-0 z-20 ${bgHeader}`}>
          <div className="max-w-7xl mx-auto px-4 md:px-6 min-h-16 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button type="button" aria-label="باز کردن منو" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)} className={`lg:hidden p-2 rounded-xl border ${borderSubtle}`}><Menu className="w-5 h-5" /></button>
              <span className="lens-brand-chip lens-inset hidden sm:inline-flex shrink-0 rounded-full border px-3 py-1"><BrandSignature/></span>
              <div className="min-w-0">
                <h1 className={`text-base md:text-xl font-bold truncate ${textHeading}`}>
                  {activeConfig.ticker} ({activeConfig.fullName})
                </h1>
                <p className={`text-xs mt-0.5 hidden sm:block truncate ${textMuted}`}>
                  گروه صنعت TSE: <span className="text-amber-500 font-semibold">{activeConfig.tseIndustryGroup}</span> | {liveData.m_board}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a href="#/creative" className="lens-inset rounded-lg border px-3 py-2 text-xs inline-flex items-center gap-2">
                <LayoutDashboard className="w-4 h-4" /> صفحهٔ خانه
              </a>
              <button onClick={() => { refresh(); setQuoteRefresh(value => value + 1); }} disabled={quoteResult?.status === "loading"} className="lens-active rounded-lg border px-3 py-2 text-xs">
                <RefreshCw className="inline w-4 h-4" /> تازه‌سازی داده و قیمت تابلو
              </button>
            </div>
          </div>
        </header>

        {/* Status Bar */}
        <div className="max-w-7xl w-full mx-auto px-4 md:px-6 mt-4">
          <div className={`px-4 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${cardStyle}`}>
            <div className="flex flex-wrap items-center gap-4">
              <span>• {instrument.coverageState === 'full' ? 'پوشش کامل' : instrument.coverageState === 'partial' ? 'پوشش جزئی' : 'فقط فهرست'}</span>
              <span>• {status}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>دلار مبنا (ریال)</span>
              <button type="button" aria-label="تاریخچه نرخ دلار" title="تاریخچه نرخ دلار" onClick={()=>setShowUsdHistory(true)} className="border rounded p-1"><BarChartIcon size={16}/></button>
              <input aria-label="نرخ مبنای دلار به ریال" type="number" min={1} value={fx1405} onChange={(e) => setFx1405(Number(e.target.value)>0 ? Number(e.target.value) : DEFAULT_USD_IRR)} className={`w-24 px-2 py-0.5 rounded border text-xs font-bold text-amber-500 ${subCardStyle}`} dir="ltr" />
            </div>
          </div>
        </div>

        {publishedDetail && <PriorityDataGaps detail={publishedDetail} corrections={corrections}
          onSave={saveCorrection} cardStyle={cardStyle} />}

        {showUsdHistory && <UsdHistoryDialog rates={rates} onClose={()=>setShowUsdHistory(false)} />}
        <div key={mainPage} className={mainPage === 'education' ? undefined : 'fd-section-enter'}>
        {/* TAB 1: OVERVIEW */}
        {mainPage === 'governance' && <ErrorBoundary sectionName="اطلاعات اشخاص حقیقی مهم شرکت"><BoardGovernance issuerId={instrument.issuerId} /></ErrorBoundary>}
        {mainPage === 'fixtures' && <div className={`p-6 ${cardStyle}`}><Suspense fallback={<p role="status">در حال بارگذاری پیش‌نمایش…</p>}><MarketFixtures key={release.manifest.releaseId} manifest={release.manifest} /></Suspense></div>}
        {mainPage === 'education' && <EducationAcademy activeDetail={detail} instrumentId={instrument.instrumentId} target={educationTarget} onSelect={goToRatio}
          manifest={release.manifest} instruments={instruments} rates={rates} prices={prices} eps={eps}/>}
        {mainPage === 'guide' && <main className="max-w-7xl mx-auto w-full p-5">
          <h2 className="font-bold text-xl mb-4">راهنمای سایت</h2>
          <div className="grid md:grid-cols-2 gap-4">{guide.map(([title,copy])=>
            <article key={title} className={`border rounded-xl p-5 ${cardStyle}`}>
              <h3 className="font-bold mb-2">{title}</h3><p>{copy}</p>
            </article>)}</div>
        </main>}
        {mainPage === 'overview' && (
          <ErrorBoundary sectionName="معرفی شرکت و اطلاعات پایه">
            <main className="max-w-7xl w-full mx-auto px-4 md:px-6 mt-6 space-y-6 pb-12">
              <CompanyHeader key={activeConfig.ticker} ticker={activeConfig.ticker} name={activeConfig.fullName} industry={activeConfig.tseIndustryGroup} latestPeriod={view.financialTimeline.filter(row => row.value !== null || row.netProfit !== null).at(-1)?.label} imageUrl={instrument.image ? marketRepository.resolveAssetUrl(instrument.image) : undefined} />
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className={`rounded-2xl p-5 border relative overflow-hidden ${cardStyle}`}>
                  <div className="absolute top-0 right-0 w-1 h-full bg-emerald-500"></div>
                  <span className={`text-xs ${textMuted}`}>قیمت پایانی سهم (ریال)</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className={`text-2xl font-bold ${textHeading}`} dir="ltr">{formatPersianNumber(liveData.pc)}</span>
                    <span className="text-xs font-bold text-emerald-400" dir="ltr">{liveData.pcp === null ? null : formatPersianNumber(liveData.pcp) + "٪"}</span>
                  </div>
                  <p className={`text-xs mt-2 ${textMuted}`}>بازه سال{liveData.rangeIsArchived ? " (آرشیو پایانی)" : ""}: {formatPersianNumber(liveData.pmin_1y)} - {formatPersianNumber(liveData.pmax_1y)}</p>
                  {liveData.priceSource && <p className={`text-xs mt-1 ${textMuted}`}>{liveData.priceSource === "BrsApi" && quoteResult?.status !== "ready" ? "آخرین پاسخ BrsApi" : liveData.priceSource} {liveData.priceDateIsObservation && "دریافت "} {toPersianDigits(liveData.priceDate ?? "")}</p>}
                  {quoteNotice && <p role="status" className={`text-xs mt-1 ${textMuted}`}>{quoteNotice}</p>}
                </div>

                <div className={`rounded-2xl p-5 border relative overflow-hidden ${cardStyle}`}>
                  <div className="absolute top-0 right-0 w-1 h-full bg-amber-500"></div>
                  <span className={`text-xs ${textMuted}`}>ارزش بازار (Market Cap)</span>
                  <div className="mt-2">
                    <span className={`text-2xl font-bold ${textHeading}`}>{formatPersianNumber(liveData.marketCapToman)}</span>
                    <span className={`text-xs mr-1.5 ${textMuted}`}>میلیارد تومان</span>
                  </div>
                  <p className={`text-xs mt-2 ${textMuted}`}>معادل ${formatPersianNumber(liveData.marketCapUSD)} میلیون دلار</p>
                </div>

                <div className={`rounded-2xl p-5 border relative overflow-hidden ${cardStyle}`}>
                  <div className="absolute top-0 right-0 w-1 h-full bg-blue-500"></div>
                  <span className={`text-xs ${textMuted}`}>نسبت‌های ارزش‌گذاری</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <div><span className={`text-xs ${textMuted}`}>P/E: </span><span className="text-xl font-bold">{formatPersianNumber(liveData.pe)}</span></div>
                    <div><span className={`text-xs ${textMuted}`}>P/B: </span><span className="text-xl font-bold text-blue-400">{formatPersianNumber(liveData.pb)}</span></div>
                  </div>
                  <p className={`text-xs mt-2 ${textMuted}`}>EPS ({toPersianDigits(earningsBasis)}): {formatPersianNumber(liveData.eps)} ریال</p>
                </div>

                <div className={`rounded-2xl p-5 border relative overflow-hidden ${cardStyle}`}>
                  <div className="absolute top-0 right-0 w-1 h-full bg-purple-500"></div>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-medium ${textMuted}`}>سرمایه ثبت‌شده و تعداد سهام</span>
                    <Briefcase className="w-4 h-4 text-purple-500" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                    <div>
                      <span className={`text-2xl font-bold ${textHeading}`}>{formatPersianNumber(liveData.registeredCapitalTomanBillion)}</span>
                      <span className={`text-xs mr-1 ${textMuted}`}>میلیارد تومان</span>
                    </div>
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-purple-500/15 text-purple-400">
                      ({formatPersianNumber(liveData.registeredCapitalHemmat)} همت)
                    </span>
                  </div>
                  <p className={`text-xs mt-2 ${textMuted}`}>
                    تعداد سهام: {formatPersianNumber(liveData.z == null ? null : liveData.z / 1e9)} میلیارد سهم (اسمی ۱۰۰ تومان)
                  </p>
                </div>
              </section>
              <CompanyFinancialShowcase detail={detail} ticker={activeConfig.ticker} cardStyle={cardStyle} />
            </main>
          </ErrorBoundary>
        )}

        {indexOnly && <p role="status" className={`mx-4 mt-4 p-4 rounded-xl border ${cardStyle}`}>
          استخراج گزارش‌های تفصیلی کدال در این نسخه انجام نشده است
        </p>}
        {localFundStore && <div role="status" className={`mx-4 mt-4 p-4 rounded-xl border flex flex-wrap items-center gap-3 ${cardStyle}`}>
          <div>
            <strong>داده بارگذاری‌شده توسط کاربر (محلی)</strong>
            <p className="text-xs">ورودی محلی برای پیش‌بینی است. نمودارها و نسبت‌های بنیادی از داده منتشرشده خوانده می‌شوند.</p>
          </div>
          <button onClick={handleResetFundamentalStore} className="rounded border px-3 py-1.5 text-xs">بازنشانی داده محلی</button>
        </div>}

        {/* TAB 2: FUNDAMENTAL */}
        {mainPage === 'fundamental' && !indexOnly && (
          <ErrorBoundary sectionName="داده‌های بنیادی و مالی">
            <main className="max-w-7xl w-full mx-auto px-4 md:px-6 mt-6 space-y-6 pb-12">
              <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-12">
                <div className="min-w-0 space-y-4 xl:col-span-8">
                {view.latestInterim && <article className={`lens-report rounded-xl border p-4 sm:p-5 ${cardStyle}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold">آخرین گزارش میان‌دوره‌ای {toPersianDigits(String(view.latestInterim.fiscalYear))}</h3>
                      <p className="lens-muted mt-1 text-xs">
                        {toPersianDigits(String(view.latestInterim.periodMonths))} ماهه · {fiscalScope[view.latestInterim.consolidationScope]} · {auditLabel(view.latestInterim.isAudited)}
                        {view.latestInterim.periodEndJalali && ` · ${toPersianDigits(view.latestInterim.periodEndJalali)}`}
                      </p>
                    </div>
                    {view.latestInterim.sourceUrl && <a href={view.latestInterim.sourceUrl} target="_blank" rel="noreferrer" className="lens-report-link inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs">
                      <span aria-hidden="true" className="lens-dot size-1.5 rounded-full" /> گزارش کدال
                    </a>}
                  </div>
                  <dl className="lens-border mt-3 flex flex-wrap gap-x-6 gap-y-2 border-t pt-3 text-xs">
                    {([["درآمد عملیاتی", view.latestInterim.revenue], ["سود خالص", view.latestInterim.netProfit]] as const).map(([label, value]) => (
                      <div key={label} className="flex flex-wrap items-baseline gap-2">
                        <dt className="lens-muted">{label}</dt>
                        <dd><strong className="lens-figure text-lg" dir="ltr">{value == null ? "—" : formatChartNumber(value)}</strong> میلیارد تومان</dd>
                      </div>
                    ))}
                  </dl>
                </article>}
                <section className={`min-w-0 rounded-xl border p-4 sm:p-5 ${cardStyle}`}>
                  <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                    <h2 className={`text-lg font-bold ${textHeading}`}>نمودارهای بنیادی ({activeConfig.ticker})</h2>
                    {view.statementScopes.length > 1 ? (
                      <label className="text-xs">
                        دامنه صورت مالی
                        <select className={`mx-2 p-1 rounded border ${subCardStyle}`} value={annualScope}
                          onChange={event => setAnnualScope(event.target.value as AnnualScope | 'separate')}>
                          <option value="separate">نمایش تفکیکی دامنه‌ها</option>
                          {view.statementScopes.map(scope => <option key={scope} value={scope}>{fiscalScope[scope]}</option>)}
                        </select>
                      </label>
                    ) : view.statementScopes[0] && (
                      <span className={`text-xs px-2 py-1 rounded border ${subCardStyle}`}>
                        مبنای گزارش: {view.statementScopes[0] === 'standalone' ? 'شرکت اصلی (Standalone)' : fiscalScope[view.statementScopes[0]]}
                      </span>
                    )}
                    {view.revisionHistory.length > 0 && <details className="text-xs border rounded p-2">
                      <summary className="cursor-pointer">تاریخچه اصلاحیه‌ها</summary>
                      {view.revisionHistory.map(row => <p key={row.revisionId} dir="auto">
                        {row.isFixture && 'داده آزمایشی (Test Fixture) · '}{row.periodEndJalali ?? row.fiscalYear}
                        {' · '}{row.revisionId}{row.restatedFromRevisionId && ' ← ' + row.restatedFromRevisionId}
                      </p>)}
                    </details>}
                    <div className="lens-chart-tabs flex w-full min-w-0 gap-1.5 overflow-x-auto pb-1">
                      {chartTabs.map((t) => (
                        <button key={t.id} aria-pressed={activeTab === t.id} onClick={() => setActiveTab(t.id)} className={`border px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${activeTab === t.id ? 'lens-active' : subCardStyle}`}>
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {['annual_income','monthly_income'].includes(activeTab) && <div className="flex flex-wrap gap-2 items-center mb-3" role="group" aria-label="واحد نمودار">
                    {(['IRR','USD'] as const).map(unit=><button type="button" key={unit} aria-pressed={currency===unit}
                      onClick={()=>setCurrency(unit)} className={`border rounded px-3 py-1 ${currency===unit?'lens-active':subCardStyle}`}>{unit==='IRR'?'ریال':'دلار'}</button>)}
                    <button type="button" onClick={()=>goToRatio('usd-adjustment')} className="border rounded px-3 py-1">آموزش دلاری‌سازی</button>
                    {currency==='USD'&&<span className="text-sm">{activeTab==='monthly_income'?'مبنای تبدیل، آخرین نرخ ثبت‌شده در ماه است.':'مبنای تبدیل، میانگین نرخ ابتدا و انتهای دوره است.'}</span>}
                  </div>}
                  {activeTab === 'monthly_income' && <h3 className="text-sm mb-2 font-bold">{isHolding
                    ? 'گزارش فعالیت ماهانه (صورت وضعیت پرتفوی — فاقد فروش عملیاتی)' : 'درآمد ماهانه'}</h3>}
                  {activeTab === 'monthly_income' && !hasPublishedMonthly && !isHolding &&
                    <p className="text-sm">مبلغ درآمد ماهانه در این نسخه منتشر نشده است.</p>}
                  {activeTab !== 'monthly_income' && scopedCharts.length === 0 &&
                    <p className="text-sm">صورت مالی برای دامنه انتخاب‌شده ثبت نشده است.</p>}
                  {(() => {
                    const code = {pe_ratio:'PE',pb_ratio:'PB',net_margin:'NET_MARGIN',op_margin:'OPERATING_MARGIN',roe:'ROE',
                      efficiency: detail?.sectorTemplate==='banking'?'BANK_COST_TO_INCOME':'COST_TO_REVENUE'}[activeTab as 'pe_ratio'|'pb_ratio'|'net_margin'|'op_margin'|'roe'|'efficiency'];
                    return code && <button type="button" className="underline mt-2" onClick={()=>goToRatio(code)}>آموزش این نسبت</button>;
                  })()}
                  {['annual_income','monthly_income'].includes(activeTab) && <p className="text-sm">واحد نمودار {valUnit}</p>}
                  {activeTab === 'pe_ratio' && !scopedCharts.some(chart=>chart.timeline.some(row=>historicalPe(row.statement,prices[instrument.instrumentId]??[],eps)!==null)) &&
                    <p className="text-sm">قیمت پایانی تاریخی یا سود هر سهم معتبر برای این دوره‌ها موجود نیست.</p>}
                  {(activeTab === 'monthly_income' ? hasPublishedMonthly ? [{ scope: null, data: view.fundStore, timeline: view.financialTimeline }] : [] : scopedCharts).map(chart =>
                    <div key={chart.scope ?? 'monthly'}>
                      {chart.scope && <h3 className="text-xs font-bold pt-4">{fiscalScope[chart.scope]}</h3>}
                  <div className="overflow-x-auto" dir="ltr">
                  <div className={activeTab === 'monthly_income' ? 'h-[320px] min-w-[640px]' : 'h-[320px] w-full'}>
                    <ResponsiveContainer width="100%" height="100%">
                      {activeTab === 'annual_income' ? (
                        <ComposedChart data={annualIncomeForCurrency(chart.timeline)} margin={unitChartMargin}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="label" interval={0} height={54} tick={<FinancialPeriodTick fill={axisTickColor} />} />
                          <YAxis width={92} tickMargin={8} tickFormatter={formatChartNumber} tick={{ fill: axisTickColor }} label={{ value: valUnit, angle: -90, position: 'left', offset: 8, fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ revenueDisplay: amberSeriesColor, profitDisplay: chartColors.mint }} unit={valUnit} format={formatChartNumber} />} />
                          <Bar dataKey="revenueDisplay" name="درآمد عملیاتی" fill={amberBarFill} radius={[4, 4, 0, 0]} maxBarSize={45} />
                          {midnightMint ? (
                            <Area type="monotone" dataKey="profitDisplay" name="سود خالص" stroke={chartColors.mint} strokeWidth={3} fill="url(#mintAreaGrad)" fillOpacity={1} baseValue="dataMin" />
                          ) : (
                            <Line type="monotone" dataKey="profitDisplay" name="سود خالص" stroke={chartColors.mint} strokeWidth={3} />
                          )}
                        </ComposedChart>
                      ) : activeTab === 'monthly_income' ? (
                        <BarChart data={monthlyIncomeForCurrency} margin={{ ...unitChartMargin, right: currency === "IRR" && avg1404Monthly > 0 ? 100 : unitChartMargin.right }}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="month" interval={0} height={44} tickMargin={10} tick={{ fill: axisTickColor, fontSize: 12 }} />
                          <YAxis width={92} tickMargin={8} tickFormatter={formatChartNumber} tick={{ fill: axisTickColor }} label={{ value: valUnit, angle: -90, position: 'left', offset: 8, fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ year1403: chartColors.indigo, year1404: chartColors.mint, year1405: amberSeriesColor }} unit={valUnit} format={formatChartNumber} />} />
                          {currency==='IRR' && avg1404Monthly > 0 && <ReferenceLine y={avg1404Monthly * 10} stroke="var(--brand-primary)" strokeDasharray="5 5" ifOverflow="extendDomain"
                              label={{ value: "میانگین ۱۴۰۴", position: "right", offset: 8, fill: "var(--brand-primary)", fontSize: 11 }} />}
                          <Bar dataKey="year1403" name="۱۴۰۳" fill="url(#series-6366f1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                          <Bar dataKey="year1404" name="۱۴۰۴" fill="url(#series-10b981)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                          <Bar dataKey="year1405" name="۱۴۰۵" fill={amberBarFill} radius={[4, 4, 0, 0]} maxBarSize={28} />
                        </BarChart>
                      ) : activeTab === 'income_breakdown' ? (
                        <BarChart data={chart.timeline} margin={unitChartMargin}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="label" interval={0} height={54} tick={<FinancialPeriodTick fill={axisTickColor} />} />
                          <YAxis width={92} tickMargin={8} tickFormatter={formatChartNumber} tick={{ fill: axisTickColor }} label={{ value: 'میلیارد تومان', angle: -90, position: 'left', offset: 8, fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ value: amberSeriesColor, cost: chartColors.risk, opProfit: chartColors.blue, netProfit: chartColors.mint }} unit="میلیارد تومان" format={formatChartNumber} />} />
                          <Bar dataKey="value" name="درآمد عملیاتی" fill={amberBarFill} radius={[4, 4, 0, 0]} maxBarSize={26} />
                          <Bar dataKey="cost" name="بهای تمام‌شده / هزینه" fill="url(#series-ef4444)" radius={[4, 4, 0, 0]} maxBarSize={26} />
                          <Bar dataKey="opProfit" name="سود عملیاتی" fill="url(#series-3b82f6)" radius={[4, 4, 0, 0]} maxBarSize={26} />
                          <Bar dataKey="netProfit" name="سود خالص" fill="url(#series-10b981)" radius={[4, 4, 0, 0]} maxBarSize={26} />
                        </BarChart>
                      ) : activeTab === 'cash_flow' ? (
                        <BarChart data={chart.timeline} margin={unitChartMargin}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="label" interval={0} height={54} tick={<FinancialPeriodTick fill={axisTickColor} />} />
                          <YAxis width={92} tickMargin={8} tickFormatter={formatChartNumber} tick={{ fill: axisTickColor }} label={{ value: 'میلیارد تومان', angle: -90, position: 'left', offset: 8, fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ cashFlow: chartColors.cyan }} unit="میلیارد تومان" format={formatChartNumber} />} />
                          <ReferenceLine y={0} stroke={axisTickColor} />
                          <Bar dataKey="cashFlow" name="جریان نقد عملیاتی (OCF)" fill="url(#series-06b6d4)" radius={[4, 4, 0, 0]} maxBarSize={45} />
                        </BarChart>
                      ) : activeTab === 'balance_sheet' ? (
                        <BarChart data={chart.timeline} margin={unitChartMargin}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="label" interval={0} height={54} tick={<FinancialPeriodTick fill={axisTickColor} />} />
                          <YAxis width={92} tickMargin={8} tickFormatter={formatChartNumber} tick={{ fill: axisTickColor }} label={{ value: 'میلیارد تومان', angle: -90, position: 'left', offset: 8, fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ equity: chartColors.mint, liabilities: chartColors.risk }} unit="میلیارد تومان" format={formatChartNumber} />} />
                          <Bar dataKey="equity" name="حقوق مالکانه" fill="url(#series-10b981)" radius={[4, 4, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="liabilities" name="کل بدهی‌ها" fill="url(#series-f43f5e)" radius={[4, 4, 0, 0]} maxBarSize={38} />
                        </BarChart>
                      ) : activeTab === 'pe_ratio' ? (
                        <LineChart data={chart.timeline.map(row=>({...row,pe:historicalPe(row.statement,prices[instrument.instrumentId]??[],eps)}))}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" stroke={gridStroke}/>
                          <XAxis dataKey="label" tick={{fill:axisTickColor}}/>
                          <YAxis tick={{fill:axisTickColor}}/>
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ pe: chartColors.mint }} unit="مرتبه" format={formatChartNumber}/>}/>
                          <Line dataKey="pe" name="P/E پایان دوره" stroke={chartColors.mint} strokeWidth={3}/>
                        </LineChart>
                      ) : activeTab === 'pb_ratio' ? (
                        <LineChart data={chart.data.pbData}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="year" tick={{ fill: axisTickColor }} />
                          <YAxis tickFormatter={compactNumber} tick={{ fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ value: chartColors.violet }} unit=" مرتبه" format={formatChartNumber} />} />
                          <Line type="monotone" dataKey="value" name="نسبت P/B" stroke={chartColors.violet} strokeWidth={3} dot={{ r: 4 }} />
                        </LineChart>
                      ) : activeTab === 'op_margin' ? (
                        <LineChart data={chart.data.opMarginData}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="year" tick={{ fill: axisTickColor }} />
                          <YAxis tickFormatter={compactNumber} tick={{ fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ value: chartColors.muted }} unit="٪" format={formatChartNumber} />} />
                          <Line type="monotone" dataKey="value" name="حاشیه سود عملیاتی" stroke={chartColors.muted} strokeWidth={3} dot={{ r: 4 }} />
                        </LineChart>
                      ) : activeTab === 'roe' ? (
                        <LineChart data={chart.data.roeData}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="year" tick={{ fill: axisTickColor }} />
                          <YAxis tickFormatter={compactNumber} tick={{ fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ value: chartColors.amber }} unit="٪" format={formatChartNumber} />} />
                          <Line type="monotone" dataKey="value" name="بازده حقوق مالکانه (ROE)" stroke={chartColors.amber} strokeWidth={3} dot={{ r: 4 }} />
                        </LineChart>
                      ) : activeTab === 'efficiency' ? (
                        <LineChart data={chart.data.efficiencyData}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="year" tick={{ fill: axisTickColor }} />
                          <YAxis tickFormatter={compactNumber} tick={{ fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ value: chartColors.risk }} unit="٪" format={formatChartNumber} />} />
                          <Line type="monotone" dataKey="value" name={efficiencyLabel} stroke={chartColors.risk} strokeWidth={3} dot={{ r: 4 }} />
                        </LineChart>
                      ) : (
                        <LineChart data={chart.data.netMarginData}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" vertical={false} stroke={gridStroke} />
                          <XAxis dataKey="year" tick={{ fill: axisTickColor }} />
                          <YAxis tickFormatter={compactNumber} tick={{ fill: axisTickColor }} />
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ value: chartColors.mint }} unit="٪" format={formatChartNumber} />} />
                          <Line type="monotone" dataKey="value" name="حاشیه سود خالص" stroke={chartColors.mint} strokeWidth={3} dot={{ r: 4 }} />
                        </LineChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                  </div>
                    </div>
                  )}
                </section>
                </div>

                <section className="min-w-0 xl:col-span-4">
                  <h2 className="lens-heading mb-2 text-base font-bold">نسبت‌های مالی کلیدی</h2>
                  <p className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {view.scopeLabel && <span>{view.scopeLabel}</span>}
                    <span>دوره مبنا: {ratioBasis ?? "صورت مالی موجود نیست"}</span>
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {ratioCards.map(r => {
                      const badge = r.status === 'not_applicable' ? {label:'غیرمرتبط با صنعت',style:'opacity-70'} : r.status === 'missing_input' && ['QUICK_RATIO','CURRENT_RATIO','CASH_RATIO','DSO','ROA'].includes(r.code) ? {label:'داده ترازنامه ناقص',style:'text-amber-500'} : r.status && r.unit ? formatRatioBadge(r.status, r.value, r.unit, r.missingInputs) : null;
                      return (
                      <button type="button" onClick={()=>goToRatio(r.code)} key={r.id} className={`lens-ratio-card min-w-0 rounded-xl border p-3 text-start sm:p-4 ${cardStyle}`}>
                        <span className={`mb-2 flex items-start justify-between gap-2 text-xs ${textMuted}`}>{r.title}<span aria-hidden="true" className="lens-dot mt-1 size-2 shrink-0 rounded-full" /></span>
                        <span className="lens-figure block text-lg font-bold" dir="auto">{badge ? <span className={badge.style}>{badge.label}</span> : r.current == null ? (r.code==='PE' ? 'N/A' : '—') : formatPersianNumber(r.current)}</span>
                      </button>
                    ); })}
                  </div>
                </section>
              </div>

              {(scopedCharts.length ? scopedCharts : [{ scope: null, data: view.fundStore }]).map(chart => (
              <section key={chart.scope ?? 'coverage'} className={`rounded-2xl border overflow-hidden ${cardStyle}`}>
                <div className={`p-4 border-b font-bold text-sm ${borderSubtle}`}>تاریخچه نسبت‌های مالی {chart.scope && ' · ' + fiscalScope[chart.scope]}</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right">
                    <thead className={tableHeaderBg}>
                      <tr>
                        <th className="p-3">نسبت</th>
                        {view.annualYears.map(year => <th className="p-3 text-center" key={year.year}>{year.label}</th>)}
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                      <tr>
                        <td className="p-3">پوشش صورت سالانه</td>
                        {view.annualYears.map(year => {
                          const statement = chart.data.annualIncomeData.find(item => item.year === year.label);
                          return <td key={year.year} className="p-3 text-center">
                            {statement ? auditLabel(statement.isAudited)
                              : year.note?.status === 'published_unextracted' ? 'منتشرشده؛ استخراج در انتظار'
                                : year.note?.status === 'no_eligible_filing_found' ? 'گزارش واجد شرایط پیدا نشد' : '—'}
                          </td>;
                        })}
                      </tr>
                      {historicalRatiosTable(chart.data).map((row, idx) => (
                        <tr key={idx} className={tableRowHover}>
                          <td className="p-3 font-medium">{row.name}</td>
                          {view.annualYears.map(year => {
                            const data = row.data.find(item => item.year === year.label);
                            return <td key={year.year} className="p-3 text-center" dir="ltr">
                              {data?.status === 'not_applicable' ? 'نامرتبط' : data?.value == null ? '—' : String(data.value) + row.unit}
                            </td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              ))}
            </main>
          </ErrorBoundary>
        )}

        {/* TAB 3: INTERPRETIVE & CODAL ARCHIVE */}
        {mainPage === 'interpretive' && (
          <ErrorBoundary sectionName="گزارشات تفسیری و آرشیو کدال">
            <main className="max-w-7xl w-full mx-auto px-4 md:px-6 mt-6 space-y-6 pb-12">
              <section className={`rounded-2xl border p-5 ${cardStyle}`}>
                <h2 className={`text-base font-bold mb-4 ${textHeading}`}>تحلیل جامع گزارشات تفسیری مدیریت و چشم‌انداز آینده ({activeConfig.ticker})</h2>
                <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
                  {interpretiveList.map((item, idx) => (
                    <button key={idx} onClick={() => setSelectedPeriodIdx(idx)} className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${selectedPeriodIdx === idx ? 'bg-amber-500 text-white' : subCardStyle}`}>
                      {item.period}
                    </button>
                  ))}
                </div>
                <AnalystSummary insight={(report && issuerInsights[report.id]) ?? issuerInsights.__latest__} />
                {report && <p className="text-sm">مبنای تحلیل آخرین گزارش · {report.period}</p>}
                <LocalNote key={instrument.issuerId} storageKey={instrument.issuerId+'_analytical_note_v1'} label="یادداشت تحلیلی کاربر"/>
                {!interpretiveList.length && <p className="text-xs">گزارش تفسیری در این نسخه ثبت نشده است.</p>}
                {interpretiveList[selectedPeriodIdx] && (
                  <div className={`p-5 rounded-xl border space-y-3.5 ${subCardStyle}`}>
                    {interpretiveList[selectedPeriodIdx].pdfUrl ? (
                      <div className="flex justify-end">
                        <a
                          href={interpretiveList[selectedPeriodIdx].pdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-2"
                        >
                          <Download className="w-4 h-4" />
                          <span>باز کردن فایل PDF گزارش تفسیری مدیریت ({interpretiveList[selectedPeriodIdx].period})</span>
                        </a>
                      </div>
                    ) : <span className="text-xs">لینک منبع ثبت نشده</span>}
                    <ul className="space-y-3 text-xs md:text-sm leading-relaxed">
                      {interpretiveList[selectedPeriodIdx].highlights.map((h: string, i: number) => (
                        <li key={i} className={i === interpretiveList[selectedPeriodIdx].highlights.length - 1 ? 'p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 font-medium' : ''}>
                          {h}
                        </li>
                      ))}
                    </ul>
                    <div className="flex gap-2 pt-2">
                      <input value={newNoteText} onChange={(e) => setNewNoteText(e.target.value)} placeholder="افزودن یادداشت تحلیلی جدید..." className={`flex-1 px-3 py-2 rounded-xl border text-xs ${cardStyle}`} />
                      <button onClick={handleAddInterpretiveHighlight} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">ثبت</button>
                    </div>
                  </div>
                )}
              </section>

              <section className={`rounded-2xl border overflow-hidden ${cardStyle}`}>
                <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-3 ${borderSubtle}`}>
                  <span className="text-sm font-bold">آرشیو پالایش‌شده کدال ({toPersianDigits(String(filteredCodalList.length))} گزارش)</span>
                  <div className="flex gap-2 flex-wrap">
                    <input value={codalSearch} onChange={(e) => setCodalSearch(e.target.value)} placeholder="جستجو..." className={`px-3 py-1.5 rounded-lg border text-xs ${subCardStyle}`} />
                    {['all', '1405', '1404', '1403', '1402', '1401', '1400'].map((y) => (
                      <button key={y} onClick={() => setCodalYearFilter(y)} className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${codalYearFilter === y ? 'bg-amber-500 text-white' : subCardStyle}`}>
                        {y === 'all' ? 'همه' : toPersianDigits(y)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right">
                    <thead className={tableHeaderBg}>
                      <tr>
                        <th className="p-3">عنوان گزارش</th>
                        <th className="p-3 text-center">کد</th>
                        <th className="p-3 text-center">انتشار</th>
                        <th className="p-3 text-center">لینک‌ها</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                      {paginatedCodalList.map((item: any, idx: number) => (
                        <tr key={idx} className={tableRowHover}>
                          <td className="p-3">{item.title}</td>
                          <td className="p-3 text-center">{item.code}</td>
                          <td className="p-3 text-center">{item.date_publish}</td>
                          <td className="p-3 flex justify-center gap-2">
                            {item.link_excel && <a href={item.link_excel} target="_blank" rel="noreferrer" className="px-2 py-1 rounded bg-emerald-600/20 text-emerald-400 font-bold">اکسل</a>}
                            {item.link_pdf && <a href={item.link_pdf} target="_blank" rel="noreferrer" className="px-2 py-1 rounded bg-rose-600/20 text-rose-400 font-bold">PDF</a>}
                            {item.link ? <a href={item.link} target="_blank" rel="noreferrer" className="px-2 py-1 rounded bg-blue-600/20 text-blue-400 font-bold">مشاهده</a> : <span>لینک منبع ثبت نشده</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className={`p-3 border-t flex justify-between items-center text-xs ${borderSubtle}`}>
                  <span>صفحه {toPersianDigits(String(codalPage))} از {toPersianDigits(String(totalCodalPages))}</span>
                  <div className="flex gap-2">
                    <button disabled={codalPage === 1} onClick={() => setCodalPage((p) => p - 1)} className={`px-3 py-1 rounded border cursor-pointer disabled:opacity-40 ${borderSubtle}`}>قبلی</button>
                    <button disabled={codalPage >= totalCodalPages} onClick={() => setCodalPage((p) => p + 1)} className={`px-3 py-1 rounded border cursor-pointer disabled:opacity-40 ${borderSubtle}`}>بعدی</button>
                  </div>
                </div>
              </section>
            </main>
          </ErrorBoundary>
        )}

        {/* TAB 4: MATERIAL DISCLOSURES */}
        {mainPage === 'disclosures' && (
          <ErrorBoundary sectionName="اطلاعات افشا شده شرکت">
            <main className="max-w-7xl w-full mx-auto px-4 md:px-6 mt-6 space-y-6 pb-12">
              <section className={`rounded-2xl border p-6 ${cardStyle}`}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className={`text-lg font-bold flex items-center gap-2 ${textHeading}`}>
                      <Sparkles className="w-5 h-5 text-amber-500" />
                      تفسیرگر هوشمند افشای اطلاعات بااهمیت {activeConfig.ticker} ({activeConfig.fullName}) (گروه الف و ب)
                    </h2>
                    <p className={`text-xs mt-1 ${textMuted}`}>۲۰ اطلاعیهٔ اخیر از ۱۲ ماه گذشته، همراه با تحلیل اثر و یادداشت کاربر</p>
                  </div>
                  <div className={`flex items-center p-1.5 rounded-xl border gap-1 ${subCardStyle}`}>
                    {(['all', 'الف', 'ب'] as const).map((g) => (
                      <button
                        key={g}
                        onClick={() => setDisclosureGroupFilter(g)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                          disclosureGroupFilter === g ? 'bg-amber-500 text-white' : textMuted
                        }`}
                      >
                        {g === 'all' ? 'همه افشاها' : `گروه ${g}`}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="space-y-4">
                {filteredDisclosures.length === 0 ? (
                  <div className={`rounded-2xl border p-8 text-center text-xs ${cardStyle} ${textMuted}`}>
                    افشایی برای این انتخاب در نسخه داده ثبت نشده است.
                  </div>
                ) : (
                  filteredDisclosures.map((item: any) => (
                    <div key={item.id} className={`rounded-2xl border p-5 ${cardStyle}`}>
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-2.5">
                          <span className={`px-3 py-1 rounded-lg text-xs font-bold ${item.group === 'الف' ? 'bg-rose-500/15 text-rose-400' : 'bg-blue-500/15 text-blue-400'}`}>
                            {item.group ? 'افشای گروه ' + item.group : 'گروه افشا نامشخص'}
                          </span>
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${subCardStyle}`}>{item.date}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400">
                            {item.impact ?? 'اطلاعات منبع'}
                          </span>
                          {item.link ? (
                            <a href={item.link} target="_blank" rel="noreferrer" className="px-3 py-1 rounded-lg bg-blue-600/20 text-blue-400 text-xs font-bold">
                              مشاهده در کدال
                            </a>
                          ) : <span className="text-xs">لینک منبع ثبت نشده</span>}
                        </div>
                      </div>
                      <div className={`p-3.5 rounded-xl border mb-3 ${subCardStyle}`}>
                        <span className="text-xs font-bold text-amber-500 block mb-1">عنوان و چکیده متن اطلاعیه رسمی:</span>
                        <p className={`text-xs md:text-sm font-semibold leading-relaxed ${textHeading}`}>{item.simpleSummary}</p>
                      </div>
                      <div className={`p-3.5 rounded-xl border ${darkMode ? 'bg-indigo-950/25 border-indigo-800/40' : 'bg-indigo-50/60 border-indigo-100'}`}>
                        <span className="text-xs font-bold text-indigo-400 block mb-1">تفسیر به زبان ساده و اثر بر سهم:</span>
                        <p className={`text-xs md:text-sm leading-relaxed ${textMuted}`}>{item.aiTranslation ?? 'خلاصه تحلیلی ثبت نشده است.'}</p>
                      </div>
                      <Materiality insight={issuerInsights[item.id]} assets={statementFact(materialityStatement(item.date),'TOTAL_ASSETS')} profit={statementFact(materialityStatement(item.date),'NET_PROFIT')}/>
                      <LocalNote key={instrument.issuerId+item.id} storageKey={instrument.issuerId+'_disclosure_note_'+item.id} label="یادداشت کاربر برای این افشا"/>
                    </div>
                  ))
                )}
              </section>
            </main>
          </ErrorBoundary>
        )}

        {/* TAB 5: VALUATION MODELS */}
        {mainPage === 'valuation' && (
          <ErrorBoundary sectionName="ارزش‌گذاری جامع سهم">
            <main className="max-w-7xl w-full mx-auto px-4 md:px-6 mt-6 space-y-6 pb-12">
              {publishedCharts.map(chart=>{
                const rows=chart.timeline.map(row=>({...row,...historicalValuation(row.statement,prices[instrument.instrumentId]??[],eps)}));
                const multiples=[['pe','نسبت قیمت به سود (P/E)','#10b981'],['pb','نسبت قیمت به ارزش دفتری (P/B)','#8b5cf6'],['ps','نسبت قیمت به فروش (P/S)','#3b82f6']] as const;
                return <section key={chart.scope} className={`border rounded-2xl p-4 ${cardStyle}`}>
                  <h2 className="font-bold text-lg">تاریخچه نسبت‌های ارزش‌گذاری · {fiscalScope[chart.scope]}</h2>
                  <p className="text-sm mb-4">مبنای قیمت، آخرین روز معاملاتی دوره است. ارقام میاندوره‌ای به کل سال تعمیم داده نشده‌اند. وقتی سود پایه گزارش نشده، سود خالص بر تعداد سهام پایان دوره تقسیم شده است.</p>
                  <div className="grid xl:grid-cols-3 gap-5">{multiples.map(([key,title,color])=>
                    <div key={key} className={`p-3 rounded-xl border ${subCardStyle}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{title}</h3><button type="button" className="underline text-sm" onClick={()=>goToRatio(key)}>آموزش این نسبت</button></div>
                      {rows.some(row=>row[key]!==null)?<div className="h-56" dir="ltr"><ResponsiveContainer>
                        <LineChart data={rows}><ChartSignature/>
                          <CartesianGrid strokeDasharray="2 5" stroke={gridStroke}/>
                          <XAxis dataKey="label" tick={<FinancialPeriodTick fill={axisTickColor}/>} height={52}/>
                          <YAxis tickFormatter={formatChartNumber} tick={{fill:axisTickColor}} width={55}/>
                          <Tooltip filterNull={false} content={<FinancialTooltip seriesColors={{ [key]: color }} unit="مرتبه" format={formatChartNumber}/>}/>
                          <Line dataKey={key} name={title} stroke={color} strokeWidth={2} dot={{r:3}}/>
                        </LineChart>
                      </ResponsiveContainer></div>:<p className="text-sm my-8">قیمت پایانی یا دادهٔ مالی لازم برای محاسبهٔ این نسبت موجود نیست.</p>}
                    </div>)}</div>
                </section>;
              })}
              <section className={`rounded-2xl border p-6 border-t-4 border-t-emerald-500 ${cardStyle}`}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                  <div>
                    <span className={`text-xs font-semibold block mb-1 ${textMuted}`}>میانگین ارزش ذاتی برآوردی {activeConfig.ticker} ({activeConfig.fullName})</span>
                    <span className="text-3xl font-black text-emerald-400" dir="ltr">{formatNum(valuationResults.avgIntrinsicPrice, 0)} ریال</span>
                  </div>
                  <div>
                    <span className={`text-xs font-semibold block mb-1 ${textMuted}`}>قیمت فعلی تابلو</span>
                    <span className={`text-2xl font-bold ${textHeading}`} dir="ltr">{formatNum(liveData.pc, 0)} ریال</span>
                  </div>
                  <div className={`p-4 rounded-xl border ${subCardStyle}`}>
                    <span className={`text-xs font-semibold block mb-1 ${textMuted}`}>پتانسیل رشد / حاشیه امنیت</span>
                    <span className={`text-2xl font-black ${valuationResults.upsidePercent === null || valuationResults.upsidePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} dir="ltr">
                      {valuationResults.upsidePercent === null ? '—' : formatNum(valuationResults.upsidePercent, 1) + '٪'}
                    </span>
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { title: 'روش FCFF', price: valuationResults.priceFcff, accent: 'border-t-amber-500' },
                  { title: 'روش FCFE', price: valuationResults.priceFcfe, accent: 'border-t-emerald-500' },
                  { title: 'روش DDM (گوردون)', price: valuationResults.priceDdm, accent: 'border-t-blue-500' },
                  { title: 'نسبی P/E', price: valuationResults.priceRelPE, accent: 'border-t-purple-500' },
                  { title: 'نسبی P/B', price: valuationResults.priceRelPB, accent: 'border-t-indigo-500' }
                ].map((m, idx) => (
                  <div key={idx} className={`rounded-2xl border border-t-4 p-5 ${cardStyle} ${m.accent}`}>
                    <h3 className={`text-sm font-bold ${textHeading}`}>{m.title}</h3>
                    <div className={`text-xl font-black mt-3 ${textHeading}`} dir="ltr">{formatNum(m.price, 0)} ریال</div>
                  </div>
                ))}
              </section>

              <section className={`rounded-2xl border p-6 ${cardStyle}`}>
                <h2 className={`text-base font-bold mb-4 ${textHeading}`}>پارامترهای مدل‌های ارزش‌گذاری {activeConfig.ticker} ({activeConfig.fullName})</h2>
                <p className={`text-xs mb-2 ${textMuted}`}>مبنای FCFF: {assumptions.fcffBasis ?? 'داده کافی موجود نیست'}.
                  {assumptions.omittedComponents && ' بعضی اقلام استهلاک یا سرمایه در گردش در آرشیو موجود نیستند.'}
                  {assumptions.missingFinancingExpense && ' هزینه مالی دوره در آرشیو موجود نیست.'}
                  {assumptions.missingBorrowing && ' خالص تغییر تسهیلات در آرشیو موجود نیست.'}
                </p>
                <p className={`text-xs mb-4 ${textMuted}`}>مبنای DPS: {assumptions.dividend === null
                  ? 'EPS پیش‌بینی × نرخ تقسیم سود ' + formatNum(assumptions.historicalPayout * 100, 0) + '٪' : 'سود نقدی ثبت‌شده'}.
                  <button type="button" className="mr-3 underline" onClick={() => setValuationOverrides({})}>بازنشانی مفروضات خودکار</button>
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className={`p-4 rounded-xl border space-y-3 ${subCardStyle}`}>
                    <h3 className="text-xs font-bold text-amber-500">۱. مفروضات DCF (FCFF / FCFE)</h3>
                    {[
                      { key: 'baseFCFF', label: 'FCFF پایه (میلیارد تومان)' },
                      { key: 'baseFCFE', label: 'FCFE پایه (میلیارد تومان)' },
                      { key: 'fcfGrowth5Y', label: 'رشد ۵ ساله (٪)' },
                      { key: 'wacc', label: 'WACC (٪)' },
                      { key: 'costOfEquity', label: 'Ke (٪)' },
                      { key: 'terminalGrowth', label: 'رشد ابدی g (٪)' },
                      { key: 'netCash', label: 'خالص نقدینگی (میلیارد تومان)' },
                    ].map((f) => (
                      <div key={f.key}>
                        <label className={`block text-[11px] mb-1 ${textMuted}`}>{f.label}</label>
                        <input type="number" aria-label={f.label} value={valInputs[f.key] ?? ""} onChange={(e) => editValuation(f.key, e.target.value)} className={`w-full px-3 py-1.5 rounded-lg border text-xs font-bold ${cardStyle}`} dir="ltr" />
                      </div>
                    ))}
                  </div>

                  <div className={`p-4 rounded-xl border space-y-3 ${subCardStyle}`}>
                    <h3 className="text-xs font-bold text-blue-400">۲. مفروضات DDM</h3>
                    {[
                      { key: 'nextDps', label: 'DPS آتی (ریال)' },
                      { key: 'dividendGrowth', label: 'رشد سود تقسیمی (٪)' },
                      { key: 'sharesCountBillion', label: 'تعداد سهام (میلیارد)' },
                    ].map((f) => (
                      <div key={f.key}>
                        <label className={`block text-[11px] mb-1 ${textMuted}`}>{f.label}</label>
                        <input type="number" step="0.1" aria-label={f.label} value={valInputs[f.key] ?? ""} onChange={(e) => editValuation(f.key, e.target.value)} className={`w-full px-3 py-1.5 rounded-lg border text-xs font-bold ${cardStyle}`} dir="ltr" />
                      </div>
                    ))}
                  </div>

                  <div className={`p-4 rounded-xl border space-y-3 ${subCardStyle}`}>
                    <h3 className="text-xs font-bold text-purple-400">۳. مفروضات نسبی (P/E و P/B)</h3>
                    {[
                      { key: 'forwardEps', label: 'Forward EPS (ریال)' },
                      { key: 'targetPE', label: 'P/E هدف' },
                      { key: 'bookValuePerShare', label: 'ارزش دفتری BVPS (ریال)' },
                      { key: 'targetPB', label: 'P/B هدف' },
                    ].map((f) => (
                      <div key={f.key}>
                        <label className={`block text-[11px] mb-1 ${textMuted}`}>{f.label}</label>
                        <input type="number" step="0.1" aria-label={f.label} value={valInputs[f.key] ?? ""} onChange={(e) => editValuation(f.key, e.target.value)} className={`w-full px-3 py-1.5 rounded-lg border text-xs font-bold ${cardStyle}`} dir="ltr" />
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </main>
          </ErrorBoundary>
        )}

        {/* TAB 6: SMART SALES & EPS FORECAST */}
        {mainPage === 'forecast' && (!indexOnly || localFundStore) && (
          <ErrorBoundary sectionName="پیش‌بینی فروش و EPS">
            <Suspense fallback={<p role="status">در حال بارگذاری پیش‌بینی…</p>}>
            <ForecastTab
              activeConfig={activeConfig}
              summary={forecast}
              monthlyRows={monthlyRows}
              estimatedNetMargin={estimatedNetMargin}
              setEstimatedNetMargin={setMarginOverride}
              setSalesOverrides={setSalesOverrides}
              marginBasis={assumptions.marginBasis}
              earningsBasis={earningsBasis}
              annualSalesFallback={monthlyRows.every(row => row.status !== 'actual') && assumptions.monthlyRevenueBase !== null}
              darkMode={darkMode}
              cardStyle={cardStyle}
              subCardStyle={subCardStyle}
              textHeading={textHeading}
              textMuted={textMuted}
              borderSubtle={borderSubtle}
            />
            </Suspense>
          </ErrorBoundary>
        )}
        <footer className="lens-footer"><BrandSignature/></footer>
        </div>
      </div>
    </div>
  );
}

