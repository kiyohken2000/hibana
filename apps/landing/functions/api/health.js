// GET /api/health: D1 につながるかを確かめる。
// hibana_meta の schema_version を読んで返す。
export async function onRequestGet({ env }) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  if (!env.DB) {
    return new Response(JSON.stringify({ ok: false, error: 'D1 binding "DB" is missing' }), { status: 500, headers })
  }
  try {
    const row = await env.DB.prepare("SELECT value FROM hibana_meta WHERE key = 'schema_version'").first()
    return new Response(JSON.stringify({ ok: true, db: 'connected', schemaVersion: row?.value ?? null }), { headers })
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e?.message ?? e) }), { status: 500, headers })
  }
}
