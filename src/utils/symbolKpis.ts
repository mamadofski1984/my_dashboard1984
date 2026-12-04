import type { FinancialStatement, MasterInstrument, SymbolDetailData } from '../types/marketContract';
import { extractActiveAnnualStatements, parseDecimalSafe } from './contractViewMapper';
import { statementFact } from './dashboardRatios';
import { inMillionsUsd, jalaliKey, monthOffset, type Close } from './supplementalMarketData';

import type { BrsQuote } from '../types/brsQuote';

const PAR_VALUE_IRR = 1_000;
const BILLION_TOMAN_IRR = 10_000_000_000;
const positive = (value: number | null | undefined) => value != null && value > 0 ? value : null;

function localEarnings(statements: FinancialStatement[], epsByRevision: Record<string, number>, shares: number | null) {
  const latest = statements[0];
  const end = jalaliKey(latest?.periodEndJalali ?? '');
  const annuals = statements.filter(row => row.periodMonths === 12);
  const monthOf = (row: FinancialStatement) => jalaliKey(row.periodEndJalali ?? '').slice(0, 7);
  const fiscalMonth = latest ? monthOffset(end, 12 - latest.periodMonths).slice(5, 7) : '';
  const annual = annuals.find(row => monthOf(row).slice(5) === fiscalMonth);
  if (latest && latest.periodMonths < 12 && annual && shares !== null) {
    const priorInterim = statements.find(row => row.periodMonths === latest.periodMonths
      && monthOf(row) === monthOffset(end, -12).slice(0, 7));
    const previousYear = monthOf(annual) === monthOffset(end, -latest.periodMonths).slice(0, 7);
    const current = statementFact(latest, 'NET_PROFIT');
    const fullYear = statementFact(annual, 'NET_PROFIT');
    const prior = statementFact(priorInterim, 'NET_PROFIT');
    if (previousYear && current !== null && fullYear !== null && prior !== null) {
      return { eps: (fullYear + current - prior) / shares, annualEnd: null };
    }
  }
  if (!annual) return { eps: null, annualEnd: null };
  const profit = statementFact(annual, 'NET_PROFIT');
  const annualShares = positive(statementFact(annual, 'WEIGHTED_AVERAGE_SHARES'))
    ?? positive((statementFact(annual, 'CAPITAL', 'SHARE_CAPITAL') ?? 0) / PAR_VALUE_IRR);
  return {
    eps: epsByRevision[annual.revisionId] ?? statementFact(annual, 'EPS', 'BASIC_EPS', 'EARNINGS_PER_SHARE')
      ?? (profit !== null && annualShares !== null ? profit / annualShares : null),
    annualEnd: jalaliKey(annual.periodEndJalali ?? ''),
  };
}

export function currentFinancialStatements(detail: SymbolDetailData | null) {
  const { activeStatements } = extractActiveAnnualStatements(detail?.statements ?? []);
  const dated = activeStatements.filter(row => jalaliKey(row.periodEndJalali ?? ''))
    .sort((a, b) => jalaliKey(b.periodEndJalali ?? '').localeCompare(jalaliKey(a.periodEndJalali ?? '')));
  const standalone = dated.filter(row => row.consolidationScope === 'standalone');
  return standalone.length ? standalone : dated.filter(row => row.consolidationScope === dated[0]?.consolidationScope);
}

export function resolveSymbolKpis(instrument: MasterInstrument, detail: SymbolDetailData | null,
  history: Close[], epsByRevision: Record<string, number>, usdRate: number, quote?: BrsQuote) {
  const statements = currentFinancialStatements(detail);
  const capitalStatement = statements.find(row => positive(statementFact(row, 'SHARE_CAPITAL', 'CAPITAL')) !== null);
  const equityStatement = statements.find(row => statementFact(row, 'TOTAL_EQUITY') !== null);
  const localCapital = positive(statementFact(capitalStatement, 'SHARE_CAPITAL', 'CAPITAL'));
  const latestClose = history.at(-1);
  const snapshotClose = positive(parseDecimalSafe(instrument.snapshot?.closePrice));
  const snapshotDate = jalaliKey(instrument.snapshot?.asOfUtc ?? '');
  const archivedClose = snapshotClose !== null && (!latestClose || snapshotDate >= latestClose.dateJalali)
    ? { closeIrr: snapshotClose, dateJalali: snapshotDate } : latestClose;
  const quoteDate = jalaliKey(quote?.date ?? '');
  const currentQuote = quoteDate && archivedClose && quoteDate < archivedClose.dateJalali ? undefined : quote;
  const liveShares = positive(currentQuote?.z);
  const capital = localCapital ?? (liveShares === null ? null : liveShares * PAR_VALUE_IRR);
  const shares = liveShares ?? (localCapital === null ? null : localCapital / PAR_VALUE_IRR);
  const equity = statementFact(equityStatement, 'TOTAL_EQUITY');
  const pc = positive(currentQuote?.pc) ?? archivedClose?.closeIrr ?? null;
  const rangeStart = latestClose && monthOffset(latestClose.dateJalali, -12, latestClose.dateJalali.slice(8));
  const yearCloses = rangeStart ? history.filter(row => row.dateJalali >= rangeStart).map(row => row.closeIrr) : [];
  const providerMin = positive(currentQuote?.pmin_1y);
  const providerMax = positive(currentQuote?.pmax_1y);
  const providerRange = providerMin !== null && providerMax !== null && providerMin <= providerMax;
  const { eps: localEps, annualEnd } = localEarnings(statements, epsByRevision, shares);
  const eps = currentQuote?.eps ?? localEps;
  const annualEpsEnd = currentQuote?.eps == null ? annualEnd : null;
  const pe = eps !== null && eps <= 0 ? null
    : positive(currentQuote?.pe) ?? (pc !== null && eps !== null ? pc / eps : positive(parseDecimalSafe(instrument.snapshot?.peTtm)));
  const pb = pc !== null && shares !== null && equity !== null && equity > 0 ? pc / (equity / shares) : null;
  const mv = positive(currentQuote?.mv) ?? (pc !== null && shares !== null ? pc * shares
    : positive(parseDecimalSafe(instrument.snapshot?.marketCapIrr)));
  const marketCapToman = mv === null ? null : mv / BILLION_TOMAN_IRR;
  const registeredCapitalTomanBillion = capital === null ? null : capital / BILLION_TOMAN_IRR;
  return {
    pc, pe, pb, eps, annualEpsEnd, z: shares,
    equityIrr: equity,
    pcp: currentQuote?.pcp ?? null,
    priceSource: positive(currentQuote?.pc) !== null ? 'BrsApi' : archivedClose ? 'آرشیو' : null,
    priceDate: positive(currentQuote?.pc) !== null ? quoteDate || jalaliKey(currentQuote?.observedOn ?? '') : archivedClose?.dateJalali,
    priceDateIsObservation: positive(currentQuote?.pc) !== null && !quoteDate && !!currentQuote?.observedOn,
    rangeIsArchived: !providerRange && yearCloses.length > 0,
    pmin_1y: providerRange ? providerMin : yearCloses.length ? Math.min(...yearCloses) : null,
    pmax_1y: providerRange ? providerMax : yearCloses.length ? Math.max(...yearCloses) : null,
    m_board: currentQuote?.m_board ?? instrument.venue ?? '—',
    marketCapToman,
    marketCapUSD: inMillionsUsd(marketCapToman, positive(usdRate)),
    registeredCapitalTomanBillion,
    registeredCapitalHemmat: registeredCapitalTomanBillion === null ? null : registeredCapitalTomanBillion / 1000,
  };
}
