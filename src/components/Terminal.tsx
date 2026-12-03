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

const chartSeriesColors: Record<string, string> = {
  '6366f1': '#6366F1',
  '10b981': '--brand-primary',
  'f59e0b': '--accent-warm',
  'ef4444': '--accent-risk',
  'f43f5e': '--accent-risk',
  '3b82f6': '--text-secondary',
  '06b6d4': '--brand-secondary',
  '047857': '--brand-primary',
};

const seriesPaint = (color: string) => color.startsWith("--") ? "var(" + color + ")" : color;

export function chartSwatch(color?: string) {
  if (color === 'url(#amberBarGrad)') return '#FFB95F';
  if (color === 'url(#mintAreaGrad)') return '#3CDDC7';
  const id = color?.match(/^url(#series-([a-f0-9]+))$/)?.[1];
  if (id && chartSeriesColors[id]) return seriesPaint(chartSeriesColors[id]);
  return color || 'var(--brand-primary)';
}

export function ChartGradients() {
  return <defs>
  <linearGradient id="amberBarGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stopColor="#FFB95F" stopOpacity={0.95} />
    <stop offset="55%" stopColor="#F59E0B" stopOpacity={0.72} />
    <stop offset="100%" stopColor="#F59E0B" stopOpacity={0.14} />
  </linearGradient>

  <linearGradient id="mintAreaGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stopColor="#3CDDC7" stopOpacity={0.32} />
    <stop offset="100%" stopColor="#3CDDC7" stopOpacity={0} />
  </linearGradient>
    {Object.entries(chartSeriesColors).map(([color, token]) =>
    <linearGradient key={color} id={'series-' + color} x2="0" y2="1">
      <stop stopColor={seriesPaint(token)}/><stop offset="1" stopColor={seriesPaint(token)} stopOpacity=".55"/>
    </linearGradient>)}</defs>;
}
