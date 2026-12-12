// 結果ページ: 登録された 1 件。共有カードや X から来た人が、条件と数値を確かめられるようにする。
// 下に、同じモデルをほかの機種で測った中央値を並べる。
import { useEffect, useState } from 'react'
import { lang, t } from '../i18n'
import { fmtBytes, fmtDate, fmtMs, fmtPct, fmtRate } from '../format'

function Stat({ label, value, big }) {
  return (
    <div className={big ? 'stat big' : 'stat'}>
      <div className="statValue">{value}</div>
      <div className="statLabel">{label}</div>
    </div>
  )
}

function StandardNumbers({ r, j }) {
  return (
    <div className="stats">
      <Stat big label={t('tgShort')} value={fmtRate(r.tg_short)} />
      <Stat big label={t('ppLong')} value={fmtRate(r.pp_long)} />
      <Stat label={t('ttft')} value={fmtMs(r.ttft_ms)} />
      <Stat label={t('tgLong')} value={fmtRate(r.tg_long)} />
      <Stat label={t('load')} value={fmtMs(r.load_ms)} />
      <Stat label={t('sustained')} value={fmtRate(r.sustained_avg)} />
      <Stat label={t('retention')} value={fmtPct(r.retention)} />
      <Stat label={t('peak')} value={fmtBytes(r.peak_memory ?? j.peakMemoryBytes)} />
    </div>
  )
}

function DecisionNumbers({ r, j }) {
  return (
    <div className="stats">
      <Stat big label={t('itemsPerSec')} value={fmtRate(r.items_per_sec)} />
      <Stat big label={t('accuracy')} value={fmtPct(r.accuracy)} />
      {['yesno', 'choice'].map((k) =>
        j[k] ? (
          <Stat
            key={k}
            label={`${t(k)} · ${t('perItem', { ms: Math.round(j[k].avgMs ?? 0) })}`}
            value={fmtPct(j[k].accuracy)}
          />
        ) : null,
      )}
      <Stat label={t('load')} value={fmtMs(r.load_ms)} />
      <Stat label={t('peak')} value={fmtBytes(r.peak_memory)} />
    </div>
  )
}

function SameModel({ r }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    fetch(`/api/rankings?kind=${r.kind}&model=${encodeURIComponent(r.model_id)}`)
      .then((res) => res.json())
      .then((body) => setRows(body.ok ? body.rows : []))
      .catch(() => setRows([]))
  }, [r.kind, r.model_id])
  if (!rows?.length) return null
  const key = r.kind === 'decision' ? 'items_per_sec' : 'tg_short'
  return (
    <section className="card">
      <h2>{t('sameModel')}</h2>
      <p className="muted small">{t('sameModelLead')}</p>
      <table className="table">
        <thead>
          <tr>
            <th>{t('device')}</th>
            <th className="num">{t(r.kind === 'decision' ? 'itemsPerSec' : 'tgShort')}</th>
            <th className="num">{t('count')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr
              key={`${x.deviceId}-${x.isDevice}`}
              className={x.deviceId === r.device_id && x.isDevice === !!r.is_device ? 'mine' : undefined}
            >
              <td>
                {x.device ?? x.deviceId}
                {!x.isDevice && <span className="tag">{t('simTag')}</span>}
                {x.deviceId === r.device_id && x.isDevice === !!r.is_device && (
                  <span className="tag">{t('thisPhone')}</span>
                )}
              </td>
              <td className="num">{fmtRate(x[key])}</td>
              <td className="num">{x.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export default function Result({ id }) {
  const [state, setState] = useState({ loading: true })

  useEffect(() => {
    fetch(`/api/results/${encodeURIComponent(id)}`)
      .then((res) => res.json().then((body) => ({ res, body })))
      .then(({ res, body }) =>
        setState(
          body.ok ? { result: body.result } : { error: res.status === 404 ? t('notFound') : t('failed', { e: body.error }) },
        ),
      )
      .catch((e) => setState({ error: t('failed', { e: String(e) }) }))
  }, [id])

  useEffect(() => {
    const r = state.result
    if (r) document.title = `${r.model_name ?? r.model_id} · ${r.device ?? r.device_id} · Hibana`
  }, [state.result])

  const r = state.result
  const j = r?.json ?? {}
  return (
    <main className="page wide">
      <nav className="crumbs">
        <a href="/">{t('home')}</a> / <a href={`/rankings${r?.kind === 'decision' ? '?kind=decision' : ''}`}>{t('rankings')}</a>
      </nav>
      {state.loading ? (
        <p className="muted">{t('loading')}</p>
      ) : state.error ? (
        <p className="muted">{state.error}</p>
      ) : (
        <>
          <p className="muted small">{t(r.kind === 'decision' ? 'decision' : 'standard')}</p>
          <h1 className="title">
            {r.model_name ?? r.model_id}
            {r.model_quant && <span className="quant"> · {r.model_quant}</span>}
          </h1>
          <p className="deviceLine">
            {r.device ?? r.device_id} <span className="muted">({r.device_id})</span> · {r.os} · RAM {fmtBytes(r.ram_bytes)}
          </p>
          <div className="badges">
            <span className={r.is_device ? 'badge ok' : 'badge'}>{t(r.is_device ? 'realDevice' : 'simulator')}</span>
            <span className={r.attested ? 'badge ok' : 'badge'}>{t(r.attested ? 'attested' : 'notAttested')}</span>
            {!!r.verified && <span className="badge ok">{t('verified')}</span>}
            <span className="muted small">{t('submittedAt', { d: fmtDate(r.created_at, lang) })}</span>
          </div>

          <section className="card">
            <h2>{t('numbers')}</h2>
            {r.kind === 'decision' ? <DecisionNumbers r={r} j={j} /> : <StandardNumbers r={r} j={j} />}
          </section>

          <section className="card">
            <h2>{t('conditions')}</h2>
            <dl className="conds">
              <dt>{t('runtime')}</dt>
              <dd>
                {r.runtime} {r.runtime_version}
              </dd>
              <dt>{t('app')}</dt>
              <dd>{r.app_version ?? t('unknown')}</dd>
              <dt>{t('gpu')}</dt>
              <dd>{['CPU', 'GPU', 'NPU'][Number(r.gpu) || 0]}</dd>
              <dt>{t('thermal')}</dt>
              <dd>{r.thermal_start ?? t('unknown')}</dd>
              <dt>{t('charging')}</dt>
              <dd>{r.charging_start == null ? t('unknown') : t(r.charging_start ? 'yes' : 'no')}</dd>
              <dt>{t('model')}</dt>
              <dd className="mono">
                {r.model_id}
                {r.model_revision ? ` @ ${String(r.model_revision).slice(0, 12)}` : ''}
                {r.model_sha256 ? <div className="sub">sha256 {String(r.model_sha256).slice(0, 16)}…</div> : null}
              </dd>
            </dl>
          </section>

          <SameModel r={r} />
          <p>
            <a href={`/rankings${r.kind === 'decision' ? '?kind=decision' : ''}`}>{t('seeRankings')} →</a>
          </p>
        </>
      )}
    </main>
  )
}
