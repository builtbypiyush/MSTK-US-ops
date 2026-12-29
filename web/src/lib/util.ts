// Dates are ISO strings: 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM[...]'. Whole-day arithmetic in UTC.
export function addDays(d: string, n: number) { const t = new Date(d.slice(0, 10) + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) + d.slice(10); }
export function daysBetween(a: string, b: string) { return Math.round((Date.parse(b.slice(0, 10) + 'T00:00:00Z') - Date.parse(a.slice(0, 10) + 'T00:00:00Z')) / 864e5); }
export function fmtDate(d: string) { return new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
export const usd = (n: number, dp = 0) => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
export const pct = (x: number, dp = 1) => `${(x * 100).toFixed(dp)}%`;
