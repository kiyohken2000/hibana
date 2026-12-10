// 数値の見せ方
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
export const fmtRate = (v) => (isNum(v) ? v.toFixed(v >= 100 ? 0 : 1) : '—')
export const fmtMs = (v) => (!isNum(v) ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`)
export const fmtPct = (v) => (isNum(v) ? `${Math.round(v * 100)}%` : '—')
export const fmtBytes = (v) =>
  !isNum(v) ? '—' : v >= 1024 ** 3 ? `${(v / 1024 ** 3).toFixed(1)} GB` : `${Math.round(v / 1024 ** 2)} MB`
export const fmtDate = (s, lang) => {
  // D1 の datetime('now') は UTC で "YYYY-MM-DD HH:MM:SS"
  const d = new Date(`${String(s).replace(' ', 'T')}Z`)
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-US')
}
