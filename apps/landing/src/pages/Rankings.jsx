// ランキング: 機種とモデルの組ごとの中央値。種類（標準ベンチ / 決定モデル）と、モデルや機種で絞り込める。
// 既定ではシミュレーターも違う版のベンチもまぜる。「同じ版どうしだけ」「実機だけ」は切り替えで選ぶ。
// URL の ?kind=decision&model=...&device=...&latest=1&real=1 をそのまま使うので、絞り込んだ表を共有できる。
// 見出しを押すと並べ替える（&sort=列&dir=asc|desc も URL に残す）。1 回目は良い順、2 回目で逆。値のない行はいつも最後。
import { useEffect, useMemo, useState } from 'react'
import { t } from '../i18n'
import { fmtBytes, fmtMs, fmtPct, fmtRate } from '../format'

// [見出しの文言, 行の項目, 見せ方, 良い順（desc = 大きいほど良い）]
const COLUMNS = {
  standard: [
    ['tgShort', 'tg_short', fmtRate, 'desc'],
    ['ppLong', 'pp_long', fmtRate, 'desc'],
    ['ttft', 'ttft_ms', fmtMs, 'asc'],
    ['sustained', 'sustained_avg', fmtRate, 'desc'],
    ['peak', 'peak_memory', fmtBytes, 'asc'],
  ],
  decision: [
    ['itemsPerSec', 'items_per_sec', fmtRate, 'desc'],
    ['accuracy', 'accuracy', fmtPct, 'desc'],
    ['load', 'load_ms', fmtMs, 'asc'],
    ['peak', 'peak_memory', fmtBytes, 'asc'],
  ],
}

// 数値以外で並べられる列
const TEXT_SORTS = {
  device: (r) => r.device ?? r.deviceId ?? '',
  model: (r) => `${r.modelName ?? r.modelId ?? ''} ${r.quant ?? ''}`,
}
const sortValue = (r, key) => (TEXT_SORTS[key] ? TEXT_SORTS[key](r) : r[key])
const isMissing = (v) => v === null || v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v))

function sortRows(rows, sort) {
  if (!sort.key) return rows
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = sortValue(a, sort.key)
    const y = sortValue(b, sort.key)
    if (isMissing(x) || isMissing(y)) return isMissing(x) - isMissing(y)
    const c = typeof x === 'string' ? x.localeCompare(y) : x - y
    return c * sign
  })
}

function readQuery() {
  const q = new URLSearchParams(location.search)
  return {
    kind: q.get('kind') === 'decision' ? 'decision' : 'standard',
    model: q.get('model') ?? '',
    device: q.get('device') ?? '',
    latest: q.get('latest') === '1',
    real: q.get('real') === '1',
    sort: q.get('sort') ?? '',
    dir: q.get('dir') === 'asc' ? 'asc' : 'desc',
  }
}

export default function Rankings() {
  const [query, setQuery] = useState(readQuery)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  // 絞り込みを URL に残す
  useEffect(() => {
    const q = new URLSearchParams()
    if (query.kind !== 'standard') q.set('kind', query.kind)
    if (query.model) q.set('model', query.model)
    if (query.device) q.set('device', query.device)
    if (query.latest) q.set('latest', '1')
    if (query.real) q.set('real', '1')
    if (query.sort) {
      q.set('sort', query.sort)
      q.set('dir', query.dir)
    }
    const s = q.toString()
    history.replaceState(null, '', `/rankings${s ? `?${s}` : ''}`)
  }, [query])

  // モデルと機種の選択肢を作るため、取ってくるのは種類ごとの全件。絞り込みは手元でする
  useEffect(() => {
    setData(null)
    setError(null)
    fetch(`/api/rankings?kind=${query.kind}${query.latest ? '&latest=1' : ''}${query.real ? '&real=1' : ''}`)
      .then((r) => r.json())
      .then((body) => (body.ok ? setData(body) : setError(body.error)))
      .catch((e) => setError(String(e)))
  }, [query.kind, query.latest, query.real])

  const options = useMemo(() => {
    const models = new Map()
    const devices = new Map()
    for (const r of data?.rows ?? []) {
      models.set(r.modelId, `${r.modelName ?? r.modelId}${r.quant ? ` · ${r.quant}` : ''}`)
      devices.set(r.deviceId, r.device ?? r.deviceId)
    }
    const sorted = (m) => [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]))
    return { models: sorted(models), devices: sorted(devices) }
  }, [data])

  const cols = COLUMNS[query.kind]
  const sortable = new Set(['device', 'model', 'count', ...cols.map(([, key]) => key)])
  const sort = sortable.has(query.sort) ? { key: query.sort, dir: query.dir } : { key: '' }
  const rows = sortRows(
    (data?.rows ?? []).filter(
      (r) => (!query.model || r.modelId === query.model) && (!query.device || r.deviceId === query.device),
    ),
    sort,
  )
  const set = (patch) => setQuery((q) => ({ ...q, ...patch }))
  // 1 回目は良い順（文字の列は A→Z）、同じ列をもう一度押すと逆
  const toggleSort = (key, best) =>
    set(
      sort.key === key
        ? { sort: key, dir: sort.dir === 'asc' ? 'desc' : 'asc' }
        : { sort: key, dir: best },
    )
  // 部品にすると描くたびに作り直されるので、関数として呼ぶ
  const sortTh = (k, best, num, label) => {
    const on = sort.key === k
    return (
      <th key={k} className={num ? 'num' : undefined} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button className={on ? 'sortBtn on' : 'sortBtn'} onClick={() => toggleSort(k, best)}>
          {label}
          <span className="sortMark" aria-hidden="true">
            {on ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}
          </span>
        </button>
      </th>
    )
  }

  return (
    <main className="page wide">
      <nav className="crumbs">
        <a href="/">{t('home')}</a>
      </nav>
      <h1 className="title">{t('rankings')}</h1>
      <p className="lead">{t('rankingsLead')}</p>

      <div className="tabs" role="tablist">
        {['standard', 'decision'].map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={query.kind === k}
            className={query.kind === k ? 'tab on' : 'tab'}
            onClick={() => set({ kind: k, model: '', sort: '' })}
          >
            {t(k)}
          </button>
        ))}
      </div>

      <div className="filters">
        <select value={query.model} onChange={(e) => set({ model: e.target.value })} aria-label={t('model')}>
          <option value="">{t('allModels')}</option>
          {options.models.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select value={query.device} onChange={(e) => set({ device: e.target.value })} aria-label={t('device')}>
          <option value="">{t('allDevices')}</option>
          {options.devices.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={query.latest} onChange={(e) => set({ latest: e.target.checked })} />
          {t('latestOnly', { v: data?.latestVersion ?? '—' })}
        </label>
        <label className="check">
          <input type="checkbox" checked={query.real} onChange={(e) => set({ real: e.target.checked })} />
          {t('realOnly')}
        </label>
      </div>

      {error ? (
        <p className="muted">{t('failed', { e: error })}</p>
      ) : !data ? (
        <p className="muted">{t('loading')}</p>
      ) : rows.length === 0 ? (
        <p className="muted">{t('empty')}</p>
      ) : (
        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                {sortTh('device', 'asc', false, t('device'))}
                {sortTh('model', 'asc', false, t('model'))}
                <th className="num">{t('version')}</th>
                {cols.map(([label, key, , best]) => sortTh(key, best, true, t(label)))}
                {sortTh('count', 'desc', true, t('count'))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.modelId}-${r.deviceId}-${r.isDevice}-${r.backend ?? r.gpu}`}>
                  <td className="muted">{i + 1}</td>
                  <td>
                    <button className="linkish" onClick={() => set({ device: r.deviceId })}>
                      {r.device ?? r.deviceId}
                    </button>
                    {!r.isDevice && <span className="tag">{t('simTag')}</span>}
                    <div className="sub">
                      {r.deviceId}
                      {r.ramBytes ? ` · ${fmtBytes(r.ramBytes)}` : ''}
                    </div>
                  </td>
                  <td>
                    <button className="linkish" onClick={() => set({ model: r.modelId })}>
                      {r.modelName ?? r.modelId}
                    </button>
                    <div className="sub">{[r.quant, r.runtime, (r.backend ?? (r.gpu ? 'gpu' : 'cpu')).toUpperCase()].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className="num muted">{(r.versions ?? []).map((v) => `v${v}`).join(', ')}</td>
                  {cols.map(([label, key, fmt]) => (
                    <td key={label} className="num">
                      {fmt(r[key])}
                    </td>
                  ))}
                  <td className="num">{r.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">{t('gpuNote')}</p>
    </main>
  )
}
