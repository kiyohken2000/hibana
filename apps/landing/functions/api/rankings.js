// GET /api/rankings?kind=standard|decision[&model=<id>][&device=<deviceId>][&latest=1][&real=1]
// 機種とモデルの組ごとに（GPU・CPU・NPU のどれで動いたかでも分けて）、中央値を返す（最大値ではなく中央値。企画書の「不正と外れ値」）。
// 既定では、シミュレーターの結果も、違う版のベンチの結果もまぜる（シミュレーターは別の行になる）。
// latest=1: その種類のいちばん新しい bench_version だけ。real=1: 実機の結果だけ。
import { json } from './results/_shared'

const MAX_ROWS = 20000

const median = (xs) => {
  const v = xs.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return null
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

const METRICS = {
  standard: ['tg_short', 'pp_long', 'tg_long', 'ttft_ms', 'load_ms', 'sustained_avg', 'retention', 'peak_memory'],
  decision: ['items_per_sec', 'accuracy', 'load_ms', 'peak_memory'],
}

// gpu の欄の値（0 = CPU、1 = GPU、2 = NPU）
const BACKENDS = ['cpu', 'gpu', 'npu']

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'D1 binding "DB" is missing' }, 500)
  const q = new URL(request.url).searchParams
  const kind = q.get('kind') === 'decision' ? 'decision' : 'standard'
  const latestOnly = q.get('latest') === '1'
  const realOnly = q.get('real') === '1'
  const ver = await env.DB.prepare('SELECT MAX(bench_version) AS v FROM hibana_bench_results WHERE kind = ?')
    .bind(kind)
    .first()
  if (!ver?.v) return json({ ok: true, kind, latestVersion: null, rows: [] })

  const where = ['kind = ?']
  const args = [kind]
  if (latestOnly) {
    where.push('bench_version = ?')
    args.push(ver.v)
  }
  if (realOnly) where.push('is_device = 1')
  if (q.get('model')) {
    where.push('model_id = ?')
    args.push(q.get('model'))
  }
  if (q.get('device')) {
    where.push('device_id = ?')
    args.push(q.get('device'))
  }
  const { results } = await env.DB.prepare(
    `SELECT bench_version, model_id, model_name, model_quant, device, device_id, ram_bytes, is_device, runtime, gpu, attested, verified,
       ${METRICS[kind].join(', ')}
     FROM hibana_bench_results WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ${MAX_ROWS}`,
  )
    .bind(...args)
    .all()

  const groups = new Map()
  for (const r of results) {
    const key = `${r.model_id}\u0000${r.device_id}\u0000${r.is_device}\u0000${r.gpu ?? 0}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r)
  }
  const rows = [...groups.values()].map((rs) => {
    const first = rs[0]
    const out = {
      modelId: first.model_id,
      modelName: first.model_name,
      quant: first.model_quant,
      device: first.device,
      deviceId: first.device_id,
      ramBytes: first.ram_bytes,
      isDevice: !!first.is_device,
      runtime: first.runtime,
      gpu: !!first.gpu,
      backend: BACKENDS[first.gpu] ?? 'cpu',
      count: rs.length,
      verified: rs.filter((r) => r.verified).length,
      versions: [...new Set(rs.map((r) => r.bench_version))].sort((a, b) => a - b),
    }
    for (const m of METRICS[kind]) out[m] = median(rs.map((r) => r[m]))
    return out
  })
  const sortKey = kind === 'decision' ? 'items_per_sec' : 'tg_short'
  rows.sort((a, b) => (b[sortKey] ?? -1) - (a[sortKey] ?? -1))
  return json({ ok: true, kind, latestVersion: ver.v, rows })
}
