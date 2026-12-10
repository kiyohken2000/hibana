// 計測結果の受け口で共通に使うもの
export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// 外に見せてよい列（owner_hash は出さない）
export const PUBLIC_COLUMNS = `id, created_at, kind, bench_version, fixture_version, model_id, model_name, model_quant,
  model_sha256, model_revision, device, device_id, os, ram_bytes, is_device, runtime, runtime_version, app_version, gpu,
  thermal_start, charging_start, load_ms, ttft_ms, tg_short, pp_long, tg_long, sustained_avg, retention, items_per_sec,
  accuracy, peak_memory, attested, verified, json`
