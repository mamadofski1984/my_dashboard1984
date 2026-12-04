import type { FinancialStatement, SymbolDetailData } from '../types/marketContract';
import { statementFact } from './dashboardRatios';
import { currentFinancialStatements } from './symbolKpis';
import { jalaliKey, monthOffset } from './supplementalMarketData';

const IRR_PER_BILLION_TOMAN = 1e10;
const TAX_RATE = 0.225;
const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
type ReadFact = (row: FinancialStatement | undefined) => number | null;
const periodEnd = (row: FinancialStatement) => jalaliKey(row.periodEndJalali ?? '');
const monthOf = (row: FinancialStatement) => periodEnd(row).slice(0, 7);
const fact = (...codes: string[]): ReadFact => row => statementFact(row, ...codes);
const revenue = fact('REVENUE', 'OPERATING_REVENUE');
const profit = fact('NET_PROFIT');
const cfo = fact('OPERATING_CASH_FLOW');
const capex = fact('CAPEX', 'CAPITAL_EXPENDITURE');
const depreciation = fact('DEPRECIATION_AMORTIZATION', 'DEPRECIATION_AND_AMORTIZATION', 'DEPRECIATION');
const financeExpense = fact('FINANCIAL_EXPENSE', 'FINANCE_COST', 'INTEREST_EXPENSE');
const netBorrowing = fact('NET_BORROWING', 'NET_CHANGE_IN_BORROWINGS', 'NET_LOANS_RECEIVED');
const dps = fact('AGM_DPS', 'DPS', 'DIVIDEND_PER_SHARE');
const eps = fact('EPS', 'BASIC_EPS', 'EARNINGS_PER_SHARE');

function workingCapital(row: FinancialStatement | undefined) {
  const assets = statementFact(row, 'CURRENT_ASSETS');
  const liabilities = statementFact(row, 'CURRENT_LIABILITIES');
  if (assets === null || liabilities === null) return null;
  return assets - (statementFact(row, 'CASH_AND_CASH_EQUIVALENTS', 'CASH') ?? 0)
    - liabilities + (statementFact(row, 'SHORT_TERM_BORROWINGS', 'CURRENT_FINANCIAL_DEBT') ?? 0);
}

export function financialAssumptions(detail: SymbolDetailData | null) {
  const rows = currentFinancialStatements(detail);
  const latest = rows[0];
  const end = latest ? periodEnd(latest) : '';
  const fiscalMonth = latest ? monthOffset(end, 12 - latest.periodMonths).slice(5, 7) : '';
  const annuals = rows.filter(row => row.periodMonths === 12 && monthOf(row).slice(5) === fiscalMonth);
  const annual = annuals[0];
  const previousInterim = latest && latest.periodMonths < 12 ? rows.find(row =>
    row.periodMonths === latest.periodMonths && monthOf(row) === monthOffset(end, -12).slice(0, 7)) : undefined;
  const trailing = latest && previousInterim && annual
    && monthOf(annual) === monthOffset(end, -latest.periodMonths).slice(0, 7);

  const amount = (read: ReadFact) => {
    if (!trailing) return read(annual);
    const full = read(annual), current = read(latest), previous = read(previousInterim);
    return full === null || current === null || previous === null ? null : full + current - previous;
  };

  const trailingRevenue = amount(revenue), trailingProfit = amount(profit);
  const annualWithMargin = annuals.find(row => (revenue(row) ?? 0) > 0 && profit(row) !== null);
  const hasTrailingMargin = !!(trailing && trailingRevenue !== null && trailingRevenue > 0 && trailingProfit !== null);
  const marginRevenue = hasTrailingMargin ? trailingRevenue : revenue(annualWithMargin);
  const marginProfit = hasTrailingMargin ? trailingProfit : profit(annualWithMargin);
  const margin = marginRevenue !== null && marginRevenue > 0 && marginProfit !== null
    ? Number((100 * marginProfit / marginRevenue).toFixed(1)) : null;

  const cfoAnnual = amount(cfo);
  const capexAnnual = amount(row => { const value = capex(row); return value === null ? null : Math.abs(value); });
  const cashRow = rows.find(row => cfo(row) !== null && capex(row) !== null);
  let fcff: number | null;
  let fcffBasis: string;
  let adjustments: (read: ReadFact) => number | null;
  let omittedComponents = false;
  if (cfoAnnual !== null && capexAnnual !== null) {
    fcff = cfoAnnual - capexAnnual;
    fcffBasis = trailing ? 'CFO منهای CAPEX دوازده‌ماهه' : 'CFO منهای CAPEX سالانه ' + (annual ? periodEnd(annual) : '');
    adjustments = amount;
  } else if (cashRow) {
    const scale = 12 / cashRow.periodMonths;
    fcff = (cfo(cashRow)! - Math.abs(capex(cashRow)!)) * scale;
    fcffBasis = (scale === 1 ? 'CFO منهای CAPEX سالانه ' : 'CFO منهای CAPEX میان‌دورهٔ سالانه‌شده ') + periodEnd(cashRow);
    adjustments = read => { const value = read(cashRow); return value === null ? null : value * scale; };
  } else {
    const operatingProfit = fact('OPERATING_PROFIT');
    const operating = amount(operatingProfit) ?? operatingProfit(annual);
    const depreciationIrr = amount(depreciation) ?? depreciation(annual);
    const from = trailing ? previousInterim : annuals[1];
    const start = workingCapital(from), finish = workingCapital(trailing ? latest : annual);
    const change = start !== null && finish !== null ? finish - start : null;
    omittedComponents = depreciationIrr === null || change === null;
    fcff = operating === null ? null : operating * (1 - TAX_RATE) + (depreciationIrr ?? 0) - (change ?? 0);
    fcffBasis = 'برآورد NOPAT و اقلام موجود استهلاک و تغییر سرمایه در گردش';
    adjustments = read => amount(read) ?? read(annual);
  }

  const expense = adjustments(financeExpense);
  const debt = adjustments(netBorrowing);
  const fcfe = fcff === null ? null : fcff - Math.abs(expense ?? 0) * (1 - TAX_RATE) + (debt ?? 0);
  const dividendRow = rows.find(row => dps(row) !== null && dps(row)! >= 0);
  const historicalPayout = annuals.map(row => {
    const dividend = dps(row), earnings = eps(row);
    return dividend !== null && dividend >= 0 && earnings !== null && earnings > 0 ? dividend / earnings : null;
  }).find(ratio => ratio !== null) ?? 0.6;

  return {
    margin,
    marginBasis: hasTrailingMargin ? 'دوازده‌ماهه' : annualWithMargin ? 'سالانه ' + periodEnd(annualWithMargin) : null,
    monthlyRevenueBase: marginRevenue === null ? null : marginRevenue / IRR_PER_BILLION_TOMAN / 12,
    baseFCFF: fcff === null ? null : fcff / IRR_PER_BILLION_TOMAN,
    baseFCFE: fcfe === null ? null : fcfe / IRR_PER_BILLION_TOMAN,
    dividend: dps(dividendRow),
    historicalPayout,
    fcffBasis: fcff === null ? null : fcffBasis,
    omittedComponents,
    missingFinancingExpense: expense === null,
    missingBorrowing: debt === null,
  };
}

export function forecastRows(monthly: { year1405?: number | null }[] | undefined, monthlyRevenueBase: number | null) {
  const actual = MONTHS.map((_, index) => {
    const value = monthly?.[index]?.year1405;
    return value != null && Number.isFinite(value) && value >= 0 ? value : null;
  });
  const reported = actual.filter((value): value is number => value !== null);
  const average = reported.length ? reported.reduce((sum, value) => sum + value, 0) / reported.length : monthlyRevenueBase;
  return MONTHS.map((month, index) => {
    const baseSales = actual[index] ?? (average === null ? null : Number(average.toFixed(1)));
    return { month, status: actual[index] === null ? 'forecast' as const : 'actual' as const, baseSales };
  });
}

export function forecastSummary(rows: { status: string; projectedSales: number | null }[],
  margin: number | null, shares: number | null, currentEps: number | null) {
  const total = (status: string) => rows.filter(row => row.status === status)
    .reduce((sum, row) => sum + (row.projectedSales ?? 0), 0);
  const realizedSales = total('actual'), remainingForecastSales = total('forecast');
  const totalAnnualSales = rows.some(row => row.projectedSales === null) ? null : realizedSales + remainingForecastSales;
  const estimatedNetProfit = margin === null || totalAnnualSales === null ? null : totalAnnualSales * margin / 100;
  const forwardEps = shares !== null && shares > 0 && estimatedNetProfit !== null
    ? estimatedNetProfit * IRR_PER_BILLION_TOMAN / shares : null;
  const epsGrowthPercent = currentEps !== null && currentEps > 0 && forwardEps !== null
    ? (forwardEps - currentEps) / currentEps * 100 : null;
  return { realizedSales, remainingForecastSales, totalAnnualSales, estimatedNetProfit, forwardEps, currentTtmEps: currentEps, epsGrowthPercent };
}
