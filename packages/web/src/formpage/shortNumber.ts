/** A number in few signs, such as 10K or 1.5M, from 10,000 on. A number that would lose something stays as it is while it fits. */
export function shortNumber(n: number, locale: string): string {
  if (Math.abs(n) < 10_000) return String(n);
  const short = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 }).format(n);
  const unit = Math.abs(n) >= 1e9 ? 1e9 : Math.abs(n) >= 1e6 ? 1e6 : 1e3;
  const exact = Math.abs(Math.round((n / unit) * 100) * (unit / 100) - n) < 1e-9;
  return exact || String(n).length > 6 ? short : String(n);
}
