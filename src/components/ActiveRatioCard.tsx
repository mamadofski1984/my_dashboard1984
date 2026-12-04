import type { SymbolDetailData } from '../types/marketContract';
import { coreRatios, historicalValuation, statementFact } from '../utils/dashboardRatios';
import { extractActiveAnnualStatements, mapContractDetail } from '../utils/contractViewMapper';
import { averageFx, jalaliKey, type Rate, type Close } from '../utils/supplementalMarketData';

const number = new Intl.NumberFormat('fa-IR', {maximumFractionDigits: 3});
const fmt = (value: number | null) => value === null ? '—' : number.format(value);
const description: Record<string,string> = {
  CURRENT_RATIO:'دارایی جاری ÷ بدهی جاری پایان دوره',
  QUICK_RATIO:'(دارایی جاری − موجودی کالا − پیش‌پرداخت) ÷ بدهی جاری پایان دوره',
  CASH_RATIO:'وجه نقد و معادل نقد ÷ بدهی جاری پایان دوره',
  DSO:'میانگین مطالبات تجاری ÷ فروش اعتباری (یا فروش گزارش‌شده) × روزهای دوره',
  ROA:'سود خالص ÷ میانگین دارایی‌ها × ۱۰۰',
  PE:'قیمت پایانی ÷ سود هر سهم دوره',
  PB:'قیمت پایانی ÷ ارزش دفتری هر سهم',
  PS:'قیمت پایانی ÷ فروش سالانه هر سهم',
  USD:'درآمد عملیاتی ریالی ÷ میانگین نرخ دلار دوره ÷ یک میلیون',
};

export function ActiveRatioCard({code, detail, ticker, prices, rates, eps}: {
  code: string; detail: SymbolDetailData|null; ticker: string; prices: Close[]; rates: Rate[]; eps: Record<string,number>;
}) {
  const annual = ['PE','PS'].includes(code);
  const period = mapContractDetail(detail).financialTimeline.findLast(p=>p.statement && (!annual || p.statement.periodMonths===12));
  const row = period?.statement;
  let value: number|null = null;
  let unit = 'مرتبه';
  let calculation = '';
  let interpretation = 'اقلام لازم برای محاسبه در این دوره کامل نیست.';
  if(row && ['PE','PB','PS'].includes(code)) {
    const result = historicalValuation(row, prices, eps);
    const key = code.toLowerCase() as 'pe'|'pb'|'ps';
    value = result[key];
    calculation = fmt(result.close?.closeIrr ?? null)+' ÷ '+fmt(result.perShare[key]);
    interpretation = value===null ? 'قیمت پایان دوره یا مخرج مثبت و معتبر در دسترس نیست.' :
      'سرمایه‌گذاران در آخرین روز معاملاتی ثبت‌شدهٔ دوره ('+result.close?.dateJalali+') به ازای هر ریال '+({pe:'سود',pb:'ارزش دفتری',ps:'فروش سالانه'}[key])+' این شرکت، '+fmt(value)+' ریال پرداخته‌اند.';
  } else if(row && code==='USD') {
    const revenue=statementFact(row,'REVENUE');
    const rate=averageFx(rates,jalaliKey(row.periodEndJalali??''),row.periodMonths);
    unit='میلیون دلار';
    value=revenue!==null && rate!==null && rate>0 ? revenue/rate/1e6 : null;
    calculation=fmt(revenue)+' ÷ '+fmt(rate)+' ÷ ۱٬۰۰۰٬۰۰۰';
    if(value!==null) interpretation='این مبلغ معادل دلاری فروش همین دوره است. برای سنجش رشد، دورهٔ هم‌طول سال قبل را مقایسه کنید.';
  } else if(row) {
    const opening=extractActiveAnnualStatements(detail?.statements??[]).activeAnnualStatements.findLast(item=>item.fiscalYear===row.fiscalYear-1 && item.consolidationScope===row.consolidationScope);
    const ratio=coreRatios(row,opening,detail?.sectorTemplate).find(item=>item.code===code);
    if(ratio?.status==='not_applicable') interpretation='در الگوی صنعتی این داشبورد، این نسبت برای ساختار '+(detail?.sectorTemplate==='banking'?'بانک':'این شرکت')+' گزارش نمی‌شود. '+(detail?.sectorTemplate==='banking'?'هزینه به درآمد بانکی و P/B را بررسی کنید.':'ساختار دارایی‌ها و P/B را بررسی کنید.');
    else if(ratio) {
      unit=ratio.unit==='DAYS'?'روز':ratio.unit==='PCT'?'درصد':'مرتبه';
      calculation=fmt(ratio.numerator)+' ÷ '+fmt(ratio.denominator)+(ratio.scale===1?'':' × '+fmt(ratio.scale));
      value=ratio.value===null?null:Number(ratio.value);
      if(ratio.status==='invalid_denominator') interpretation='مخرج صفر یا منفی است و مقایسهٔ نسبت معنا ندارد.';
      if(value!==null) interpretation=code==='DSO'?'وصول مطالبات به‌طور تقریبی '+fmt(value)+' روز از فروش دوره را درگیر کرده است.':code==='ROA'?'هر ۱۰۰ ریال دارایی متوسط در این دوره '+fmt(value)+' ریال سود خالص ایجاد کرده است.':'به ازای هر ریال بدهی جاری در پایان دوره، '+fmt(value)+' ریال '+({CURRENT_RATIO:'دارایی جاری',QUICK_RATIO:'دارایی سریع',CASH_RATIO:'وجه نقد'}[code]??'منبع')+' ثبت شده است.';
    }
  }
  return <section className="edu-card edu-live"><h3>وضعیت نماد فعلی در این نسبت</h3>
    <p>{ticker} · {row ? (row.periodEndJalali ?? fmt(row.fiscalYear))+' · '+fmt(row.periodMonths)+' ماهه' : 'صورت مالی در دسترس نیست'}</p>
    <strong>{value===null?'N/A':fmt(value)+' '+unit}</strong>
    <p>{description[code]}</p>{calculation && <bdi dir="ltr">{calculation}</bdi>}
    <p>{interpretation}</p></section>;
}
