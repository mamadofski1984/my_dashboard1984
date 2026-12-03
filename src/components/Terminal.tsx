import { useEffect, useRef, useState } from 'react';


const compact = new Intl.NumberFormat('fa-IR', { notation: 'compact', maximumFractionDigits: 1 });
export const compactNumber = (value: number) => compact.format(value);

export { useTerminalTheme } from './OlynxBrand';
import { LensMark } from './OlynxBrand';
function CompanyCover({ src, alt, onError }: { src: string; alt: string; onError: (src: string) => void }) {
  const image = useRef<HTMLImageElement>(null);
  const [decoded, setDecoded] = useState(false);

  useEffect(() => {
    const element = image.current;
    if (!element) return;
    let current = true;
    element.decode().then(
      () => { if (current) setDecoded(true); },
      () => { if (current) onError(src); },
    );
    return () => { current = false; };
  }, [src, onError]);

  return <div className="company-cover" data-decoded={decoded} aria-busy={!decoded}>
    {!decoded && <span className="company-cover-placeholder" aria-hidden="true" />}
    <img ref={image} className="company-profile-image" src={src} alt={alt} decoding="async" />
  </div>;
}

export function CompanyHeader({ ticker, name, industry, imageUrl, latestPeriod }: {
  ticker: string; name: string; industry: string; imageUrl?: string; latestPeriod?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return <header className="company-profile">
    {imageUrl && failedUrl !== imageUrl ? (
      <CompanyCover key={imageUrl} src={imageUrl} alt={`تصویر معرفی ${name}`} onError={setFailedUrl} />
    ) : (
      <div className="company-profile-fallback">
        <small>{industry}</small>
        <h1>{ticker}</h1>
        <p>{name}</p>
      </div>
    )}
    {latestPeriod && <span className="company-profile-report"><LensMark/>آخرین گزارش: {latestPeriod}</span>}
  </header>;
}

export const chartColors = {
  indigo: '#6366F1',
  mint: '#3CDDC7',
  amber: '#F59E0B',
  lightAmber: '#FFB95F',
  risk: '#FF897D',
  blue: '#60A5FA',
  cyan: '#06B6D4',
  violet: '#8B5CF6',
  muted: '#94A8B3',
} as const;

const chartSeriesColors = {
  '6366f1': chartColors.indigo,
  '10b981': chartColors.mint,
  'f59e0b': chartColors.amber,
  'ef4444': chartColors.risk,
  'f43f5e': chartColors.risk,
  '3b82f6': chartColors.blue,
  '06b6d4': chartColors.cyan,
};

export function ChartGradients() {
  return <defs>
  <linearGradient id="amberBarGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stopColor={chartColors.lightAmber} stopOpacity={0.95} />
    <stop offset="55%" stopColor={chartColors.amber} stopOpacity={0.72} />
    <stop offset="100%" stopColor={chartColors.amber} stopOpacity={0.14} />
  </linearGradient>

  <linearGradient id="mintAreaGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stopColor={chartColors.mint} stopOpacity={0.32} />
    <stop offset="100%" stopColor={chartColors.mint} stopOpacity={0} />
  </linearGradient>
    {Object.entries(chartSeriesColors).map(([id, color]) =>
    <linearGradient key={id} id={'series-' + id} x2="0" y2="1">
      <stop stopColor={color}/><stop offset="1" stopColor={color} stopOpacity=".55"/>
    </linearGradient>)}</defs>;
}
