// POST /api/report: アプリの ⚑ から、AI の生成物の通報を受けて hibana_reports に入れる。
// 中身は JSON。長すぎるものは切り詰め、知らない値ははじく。端末の ID や IP は残さない。
const SCREENS = ['chat', 'assistant', 'translate', 'vision', 'speak', 'draw', 'research', 'extract']
const KINDS = ['text', 'image', 'audio']
const REASONS = ['offensive', 'sexual', 'dangerous', 'wrong', 'other']
const MAX_BODY = 32 * 1024

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

const str = (v, max) => (typeof v === 'string' && v.length > 0 ? v.slice(0, max) : null)

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'D1 binding "DB" is missing' }, 500)
  const raw = await request.text()
  if (raw.length > MAX_BODY) return json({ ok: false, error: 'too large' }, 413)
  let b
  try {
    b = JSON.parse(raw)
  } catch {
    return json({ ok: false, error: 'invalid json' }, 400)
  }
  if (!SCREENS.includes(b.screen) || !KINDS.includes(b.kind) || !REASONS.includes(b.reason)) {
    return json({ ok: false, error: 'invalid screen, kind or reason' }, 400)
  }
  try {
    const res = await env.DB.prepare(
      `INSERT INTO hibana_reports (screen, kind, reason, comment, output, input, model_id, model_revision, app_version, platform)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        b.screen,
        b.kind,
        b.reason,
        str(b.comment, 500),
        str(b.output, 8000),
        str(b.input, 4000),
        str(b.modelId, 200),
        str(b.modelRevision, 100),
        str(b.appVersion, 50),
        str(b.platform, 50),
      )
      .run()
    return json({ ok: true, id: res.meta?.last_row_id ?? null })
  } catch (e) {
    return json({ ok: false, error: String(e?.message ?? e) }, 500)
  }
}
