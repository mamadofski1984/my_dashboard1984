import { ChartSignature } from './ChartSignature';
import { FinancialTooltip } from './DashboardAdditions';
import { useState, type Dispatch, type SetStateAction } from 'react';
import type { forecastRows, forecastSummary } from '../utils/financialAssumptions';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import {
  Calculator, TrendingUp, Percent, RotateCcw, Sparkles, Edit3
} from 'lucide-react';

function monthlyChartSeries(status: string | undefined) {
  if (status === 'actual') return { name: 'فروش ثبت‌شده', color: '#10b981' as const };
  if (status === 'forecast') return { name: 'فروش سناریوی انتخابی', color: '#f59e0b' as const };
  return { name: 'داده موجود نیست', color: '#475569' as const };
}

const formatNum = (num: any, decimals = 0) => {
  if (num === null || num === undefined || isNaN(num)) return '-';
  return Number(num).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
};

type ForecastProps = {
  activeConfig: { key: string; ticker: string; fullName: string };
  summary: ReturnType<typeof forecastSummary>;
  monthlyRows: (ReturnType<typeof forecastRows>[number] & { projectedSales: number | null })[];
  estimatedNetMargin: number | null;
  setEstimatedNetMargin: Dispatch<SetStateAction<number | null>>;
  setSalesOverrides: Dispatch<SetStateAction<Record<number, number>>>;
  marginBasis: string | null;
  earningsBasis: string;
  annualSalesFallback: boolean;
  darkMode: boolean;
  cardStyle: string;
  subCardStyle: string;
  textHeading: string;
  textMuted: string;
  borderSubtle: string;
};

export function ForecastTab({
  activeConfig, summary, monthlyRows, estimatedNetMargin, setEstimatedNetMargin, setSalesOverrides, marginBasis,
  earningsBasis, annualSalesFallback, darkMode, cardStyle, subCardStyle, textHeading, textMuted, borderSubtle,
}: ForecastProps) {
  const [priceGrowthRate, setPriceGrowthRate] = useState(activeConfig.ticker === 'نان' ? 18 : 10);
  const [volumeGrowthRate, setVolumeGrowthRate] = useState(5);

  const handleApplySmartGrowth = () => {
    const multiplier = (1 + priceGrowthRate / 100) * (1 + volumeGrowthRate / 100);
    setSalesOverrides(previous => {
      const next = { ...previous };
      monthlyRows.forEach((row, index) => {
        if (row.status === 'forecast' && row.baseSales !== null) {
          next[index] = Number((row.baseSales * multiplier).toFixed(1));
        }
      });
      return next;
    });
  };

  const handleManualMonthChange = (index: number, value: string) => {
    setSalesOverrides(previous => {
      const next = { ...previous };
      if (value === '') delete next[index];
      else if (Number.isFinite(Number(value))) next[index] = Number(value);
      return next;
    });
  };

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const axisTickColor = darkMode ? '#94a3b8' : '#64748b';

  return (
    <main className="max-w-7xl w-full mx-auto px-4 md:px-6 mt-6 space-y-6 pb-12">
      <section className={`rounded-2xl border p-6 border-t-4 border-t-amber-500 ${cardStyle}`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-center">
          <div className={`p-4 rounded-xl border ${subCardStyle}`}>
            <span className={`text-xs font-semibold block mb-1 ${textMuted}`}>
              EPS فعلی ({earningsBasis})
            </span>
            <div className="flex items-baseline gap-2">
              <span className={`text-2xl md:text-3xl font-bold ${textHeading}`} dir="ltr">
                {formatNum(summary.currentTtmEps, 0)}
              </span>
              <span className={`text-xs ${textMuted}`}>ریال</span>
            </div>
            <span className={`text-[11px] mt-1 block ${textMuted}`}>مبنای مقایسهٔ سود هر سهم</span>
          </div>

          <div className={`p-4 rounded-xl border border-emerald-500/40 ${darkMode ? 'bg-emerald-950/20' : 'bg-emerald-50/60'}`}>
            <span className="text-xs font-bold text-emerald-400 block mb-1">
              EPS برآوردی پایان سال (Forward)
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl md:text-4xl font-black text-emerald-400" dir="ltr">
                {formatNum(summary.forwardEps, 0)}
              </span>
              <span className="text-xs text-emerald-300">ریال</span>
            </div>
            <span
              className={`text-xs font-bold mt-1 inline-block ${
                (summary.epsGrowthPercent ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
              dir="ltr"
            >
              {summary.epsGrowthPercent === null ? 'داده کافی برای مقایسه EPS موجود نیست' : summary.epsGrowthPercent >= 0
                ? `+${formatNum(summary.epsGrowthPercent, 1)}% رشد نسبت به EPS فعلی`
                : `${formatNum(summary.epsGrowthPercent, 1)}% تغییر نسبت به EPS فعلی`}
            </span>
          </div>

          <div className={`p-4 rounded-xl border ${subCardStyle}`}>
            <span className={`text-xs font-semibold block mb-1 ${textMuted}`}>
              کل فروش برآوردی سال ({activeConfig.ticker})
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-amber-500" dir="ltr">
                {formatNum(summary.totalAnnualSales, 0)}
              </span>
              <span className={`text-xs ${textMuted}`}>میلیارد تومان</span>
            </div>
            <span className={`text-[11px] mt-1 block ${textMuted}`}>
              محقق‌شده: {formatNum(summary.realizedSales, 0)} | آتی: {formatNum(summary.remainingForecastSales, 0)}
            </span>
          </div>

          <div className={`p-4 rounded-xl border ${subCardStyle}`}>
            <span className={`text-xs font-semibold block mb-1 ${textMuted}`}>
              سود خالص تخمینی کل سال
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-blue-400" dir="ltr">
                {formatNum(summary.estimatedNetProfit, 0)}
              </span>
              <span className={`text-xs ${textMuted}`}>میلیارد تومان</span>
            </div>
            <span className={`text-[11px] mt-1 block ${textMuted}`}>
              {estimatedNetMargin === null ? "حاشیه سود موجود نیست" : "با حاشیه سود خالص " + formatNum(estimatedNetMargin, 1) + "٪"}
            </span>
          </div>
        </div>
      </section>

      <section className={`rounded-2xl border p-6 ${cardStyle}`}>
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className={`text-base md:text-lg font-bold flex items-center gap-2 ${textHeading}`}>
              <Sparkles className="w-5 h-5 text-amber-500" />
              موتور برآورد هوشمند فروش و سود ({activeConfig.ticker} ({activeConfig.fullName}))
            </h2>
            <p className={`text-xs mt-1 ${textMuted}`}>
              درصد افزایش نرخ محصولات و حاشیه سود خالص را تنظیم کنید یا فروش هر ماه را در جدول پایین مستقیماً ویرایش نمایید.
            </p>
          </div>

          <button
            onClick={handleApplySmartGrowth}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-bold shadow-md shadow-amber-500/20 transition cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>اعمال افزایش نرخ روی ماه‌های آینده</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className={`p-4 rounded-xl border ${subCardStyle}`}>
            <label className={`text-xs font-semibold flex items-center gap-1.5 mb-2 ${textMuted}`}>
              <TrendingUp className="w-4 h-4 text-amber-500" />
              درصد افزایش نرخ فروش محصولات (٪)
            </label>
            <input
              type="number"
              value={priceGrowthRate}
              onChange={(e) => setPriceGrowthRate(Number(e.target.value))}
              className={`w-full px-3 py-2 rounded-lg border text-sm font-bold text-amber-500 focus:outline-none ${cardStyle}`}
              dir="ltr"
            />
          </div>

          <div className={`p-4 rounded-xl border ${subCardStyle}`}>
            <label className={`text-xs font-semibold flex items-center gap-1.5 mb-2 ${textMuted}`}>
              <TrendingUp className="w-4 h-4 text-blue-400" />
              درصد رشد مقدار فروش / تولید (٪)
            </label>
            <input
              type="number"
              value={volumeGrowthRate}
              onChange={(e) => setVolumeGrowthRate(Number(e.target.value))}
              className={`w-full px-3 py-2 rounded-lg border text-sm font-bold text-blue-400 focus:outline-none ${cardStyle}`}
              dir="ltr"
            />
          </div>

          <div className={`p-4 rounded-xl border ${subCardStyle}`}>
            <label className={`text-xs font-semibold flex items-center gap-1.5 mb-2 ${textMuted}`}>
              <Percent className="w-4 h-4 text-emerald-400" />
              حاشیه سود خالص تخمینی کل سال (٪)
            </label>
            <input
              type="number"
              step="0.1"
              aria-label="حاشیه سود خالص تخمینی کل سال"
              value={estimatedNetMargin ?? ""}
              onChange={(e) => setEstimatedNetMargin(e.target.value === "" ? null : e.target.valueAsNumber)}
              className={`w-full px-3 py-2 rounded-lg border text-sm font-bold text-emerald-400 focus:outline-none ${cardStyle}`}
              dir="ltr"
            />
            {marginBasis && <p className={`text-xs mt-2 ${textMuted}`}>مبنای پیش‌فرض: {marginBasis}</p>}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className={`rounded-2xl border p-5 lg:col-span-5 ${cardStyle}`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className={`text-sm font-bold flex items-center gap-2 ${textHeading}`}>
              <Edit3 className="w-4 h-4 text-amber-500" />
              جدول فروش ماهانه (محقق‌شده و پیش‌بینی دستی)
            </h3>
            <button
              onClick={() => {
                setSalesOverrides({});
              }}
              className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border cursor-pointer ${borderSubtle} ${textMuted}`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>بازنشانی</span>
            </button>
          </div>

          {annualSalesFallback && <p className={`text-xs mb-3 ${textMuted}`}>در نبود گزارش ماهانه، برآورد از میانگین ماهانهٔ درآمد مبنای صورت مالی استفاده می‌کند.</p>}
          <div className="overflow-x-auto max-h-[430px] overflow-y-auto">
            <table className="w-full text-xs text-right">
              <thead className={darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}>
                <tr>
                  <th className="p-2.5">ماه</th>
                  <th className="p-2.5 text-center">وضعیت</th>
                  <th className="p-2.5 text-center">فروش (میلیارد تومان)</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                {monthlyRows.map((row, idx) => (
                  <tr key={row.month} className={row.status === 'forecast' ? (darkMode ? 'bg-amber-500/5' : 'bg-amber-50/50') : ''}>
                    <td className="p-2.5 font-semibold">{row.month}</td>
                    <td className="p-2.5 text-center">
                      {row.status === 'actual' && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                          محقق‌شده
                        </span>
                      )}
                      {row.status === 'forecast' && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-bold">
                          برآوردی
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        step="0.1"
                        value={row.projectedSales ?? ""}
                        onChange={(e) => handleManualMonthChange(idx, e.target.value)}
                        className={`w-28 px-2 py-1 rounded border text-center font-bold focus:outline-none focus:ring-1 focus:ring-amber-500 ${
                          row.status === 'actual'
                            ? `${subCardStyle} text-emerald-400`
                            : row.status === 'forecast'
                            ? `${cardStyle} text-amber-500`
                            : `${subCardStyle} text-slate-400`
                        }`}
                        dir="ltr"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={`rounded-2xl border p-6 lg:col-span-7 flex flex-col justify-between ${cardStyle}`}>
          <div>
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <h3 className={`text-base font-bold ${textHeading}`}>
                نمودار ترکیب فروش محقق‌شده و پیش‌بینی تا پایان سال
              </h3>
            </div>

            <div className="overflow-x-auto" dir="ltr">
            <div className="h-[360px] min-w-[640px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyRows} margin={{ top: 15, right: 20, left: 10, bottom: 10 }}><ChartSignature/>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis dataKey="month" interval={0} height={44} tickMargin={10} tick={{ fill: axisTickColor, fontSize: 12 }} />
                  <YAxis width={72} tickMargin={8} tick={{ fill: axisTickColor, fontSize: 12 }} />
                  <Tooltip filterNull={false} content={({ active, payload, label }) => {
                    const row = payload?.[0];
                    const status = row?.payload?.status;
                    const series = monthlyChartSeries(status);
                    return <FinancialTooltip active={active} label={label} unit="میلیارد تومان"
                      format={(value) => formatNum(value, 1)} seriesColors={{ projectedSales: series.color }}
                      payload={row ? [{ dataKey: "projectedSales", value: row.value, name: series.name }] : []} />;
                  }} />
                  <Bar dataKey="projectedSales" radius={[5, 5, 0, 0]} maxBarSize={38}>
                    {monthlyRows.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={monthlyChartSeries(entry.status).color}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            </div>
          </div>

          <div className={`mt-4 p-3.5 rounded-xl border text-xs ${subCardStyle}`}>
            <span className="font-bold text-amber-500">نحوه محاسبه مدل: </span>
            <span className={textMuted}>
              فروش ثبت‌شده تا اینجا ({formatNum(summary.realizedSales, 0)} میلیارد تومان) + فروش پیش‌بینی‌شده ماه‌های آتی ({formatNum(summary.remainingForecastSales, 0)} میلیارد تومان) ={' '}
              <strong className={textHeading}>{formatNum(summary.totalAnnualSales, 0)} میلیارد تومان</strong> کل فروش سال، که با حاشیه سود {estimatedNetMargin}٪ به{' '}
              <strong className="text-emerald-400">EPS {formatNum(summary.forwardEps, 0)} ریالی</strong> منجر می‌شود.
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}