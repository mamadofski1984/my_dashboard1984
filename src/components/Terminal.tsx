import { useState } from 'react';


const compact = new Intl.NumberFormat('fa-IR', { notation: 'compact', maximumFractionDigits: 1 });
export const compactNumber = (value: number) => compact.format(value);

export { useTerminalTheme } from './OlynxBrand';
import { LensMark } from './OlynxBrand';
export function CompanyHeader({ ticker, name, industry, imageUrl, latestPeriod }: {
  ticker: string; name: string; industry: string; imageUrl?: string; latestPeriod?: string;
}) {
  const [failed, setFailed] = useState(false);
  const hasImage = Boolean(imageUrl && !failed);
  return <header className="company-profile">
    {hasImage ? (
      <img className="company-profile-image" src={imageUrl} alt={`تصویر معرفی ${name}`} onError={() => setFailed(true)} />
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

export function ChartGradients() {
  return <defs>{Object.entries({"6366f1":"--brand-secondary","10b981":"--brand-primary","f59e0b":"--accent-warm","ef4444":"--accent-risk","f43f5e":"--accent-risk","3b82f6":"--text-secondary","06b6d4":"--brand-secondary","047857":"--brand-primary"}).map(([color, token]) =>
    <linearGradient key={color} id={'series-' + color} x2="0" y2="1">
      <stop stopColor={'var(' + token + ')'}/><stop offset="1" stopColor={'var(' + token + ')'} stopOpacity=".55"/>
    </linearGradient>)}</defs>;
}
