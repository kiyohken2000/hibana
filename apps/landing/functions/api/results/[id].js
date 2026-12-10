// GET /api/results/:id: 登録した結果 1 件（結果ページと共有カードから見る）
// DELETE /api/results/:id: 本人が消す。ヘッダー x-owner-token に、登録したときの秘密を入れる
import { PUBLIC_COLUMNS, json, sha256Hex } from './_shared'

const validId = (id) => typeof id === 'string' && /^[0-9a-f]{16}$/.test(id)

export async function onRequestGet({ params, env }) {
  if (!validId(params.id)) return json({ ok: false, error: 'not found' }, 404)
  const row = await env.DB.prepare(`SELECT ${PUBLIC_COLUMNS} FROM hibana_bench_results WHERE id = ?`).bind(params.id).first()
  if (!row) return json({ ok: false, error: 'not found' }, 404)
  return json({ ok: true, result: { ...row, json: JSON.parse(row.json) } })
}

export async function onRequestDelete({ params, request, env }) {
  if (!validId(params.id)) return json({ ok: false, error: 'not found' }, 404)
  const token = request.headers.get('x-owner-token')
  if (!token) return json({ ok: false, error: 'missing owner token' }, 401)
  const res = await env.DB.prepare('DELETE FROM hibana_bench_results WHERE id = ? AND owner_hash = ?')
    .bind(params.id, await sha256Hex(token))
    .run()
  if (!res.meta?.changes) return json({ ok: false, error: 'not found or not yours' }, 404)
  return json({ ok: true })
}
